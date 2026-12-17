<?php

namespace App\Services;

use App\Models\SupplierInvoice;
use App\Services\Integration\SalesAccountsClient;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Strict verification of an SCM supplier invoice to the SCM Accounts
 * (sales) transactions table as a balanced purchase-invoice voucher.
 *
 * Returns a sales_sync result for the strict approval controller.
 * No independent retries; approval must roll back on failure.
 *
 * Result shape: {ok: bool, skipped: bool, message: string,
 *                transaction_id: int|null, debit_ledger_id: int|null,
 *                credit_ledger_id: int|null}
 */
class SalesPurchaseInvoiceSyncService
{
    private ?int $purchaseLedgerId = null;

    public function __construct(
        private readonly SalesAccountsClient $client,
        private readonly SalesVendorLedgerSyncService $vendorSync,
    ) {
    }

    /**
     * Main entry point — called from the supplier-invoice approve controller.
     */
    public function syncOnApprove(SupplierInvoice $invoice): array
    {
        try {
            return DB::transaction(function () use ($invoice) {
                $fresh = SupplierInvoice::query()->lockForUpdate()->findOrFail($invoice->id);
                if (!in_array($fresh->status, ['approved', 'scheduled_for_payment', 'partially_paid', 'fully_paid'], true)) {
                    return $this->failed('Invoice is not in an approved status: ' . $fresh->status);
                }
                return $this->sync($fresh);
            });
        } catch (Throwable $exception) {
            Log::warning('Sales purchase-invoice sync threw an exception', [
                'invoice_id' => $invoice->id,
                'invoice_no' => $invoice->invoiceNo,
                'error' => $exception->getMessage(),
            ]);


            return $this->failed("Sales purchase-invoice sync failed: {$exception->getMessage()}");
        }
    }

    /**
     * Alias used by the backfill command and retry job.
     */
    public function synced(SupplierInvoice $invoice): array
    {
        return $this->failed('Independent invoice sync disabled. Use the strict approval workflow.');
    }

    public function isEnabled(): bool
    {
        return $this->client->isConfigured();
    }

    /**
     * Build the payload that would be posted to /api/sales/transactions
     * without actually calling the sales API. Ledger IDs are left null;
     * their expected codes are included for review.
     */
    public function dryRunPayload(SupplierInvoice $invoice): array
    {
        $invoice->loadMissing([
            'items.product',
            'items.unit',
            'vendor',
            'purchaseOrder',
            'grn',
            'grns',
        ]);

        $amount = round((float) $invoice->grandTotal, 2);
        $voucherDate = $invoice->invoiceDate
            ? Carbon::parse($invoice->invoiceDate)->format('Y-m-d')
            : now()->format('Y-m-d');

        $purchaseConfig = $this->client->purchaseHeadConfig();
        $vendorCode = $invoice->vendor?->vendor_code ?? null;

        $payload = [
            // 'companyId' => $this->client->salesCompanyId((int) $invoice->companyId),
            'companyId' => (int) $invoice->companyId,
            'debitLedgerId' => null,
            'debit_ledger_code' => $purchaseConfig['code'] ?? null,
            'creditLedgerId' => null,
            'credit_ledger_code' => $vendorCode,
            'amount' => $amount,
            'voucherNo' => $invoice->invoiceNo,
            'voucherType' => $this->client->voucherType(),
            'voucherDate' => $voucherDate,
            'note' => $this->buildNote($invoice),
            'status' => 1,
            'createdBy' => null,
            'modifiedBy' => null,
        ];

        $trCategory = $this->client->trCategory();
        if ($trCategory !== null) {
            $payload['trCategory'] = $trCategory;
        }

        return $payload;
    }

    private function sync(SupplierInvoice $invoice): array
    {
        if (!$this->client->isConfigured()) {
            return $this->failed('Sales purchase-invoice sync is disabled (SALES_SYNC_ENABLED=false).');
        }

        $invoice->loadMissing([
            'items.product',
            'items.unit',
            'vendor',
            'purchaseOrder',
            'grn',
            'grns',
        ]);

        $amount = round((float) $invoice->grandTotal, 2);

        if ($amount < 0) {
            return $this->failed('Negative invoice grandTotal: ' . $amount);
        }
        if ($amount == 0) {
            return $this->failed('Zero-value invoice cannot be approved under mandatory ledger posting policy.');
        }

        $voucherNo = (string) $invoice->invoiceNo;
        $voucherDate = $invoice->invoiceDate
            ? Carbon::parse($invoice->invoiceDate)->format('Y-m-d')
            : now()->format('Y-m-d');

        // Search all companies/types first so mapping conflicts are visible.
        $existing = $this->findVoucherRows($voucherNo);
        if (!$existing && $invoice->sales_transaction_id) {
            return $this->failed('Stale reference: SCM transaction #' . $invoice->sales_transaction_id
                . ' but Sales returned no rows for voucher ' . $voucherNo
                . '. Confirm absence in the Sales database before clearing the reference. No POST sent.');
        }

        $debitLedgerId = $this->resolveDebitLedger($invoice);
        if (!$debitLedgerId) {

            return $this->failed('Could not resolve or create a debit purchase ledger in sales.');
        }

        $creditLedgerId = $this->resolveCreditLedger($invoice);
        if (!$creditLedgerId) {

            return $this->failed('Could not resolve the vendor payable ledger in sales.');
        }

        if ($existing) {
            $id = $this->verifyVoucherRows($existing, $invoice, $debitLedgerId, $creditLedgerId, $amount, $voucherDate);
            return $this->markSynced($invoice, $id, [
                'message' => 'Existing debit and credit verified. No duplicate POST sent.',
                'debit_ledger_id' => $debitLedgerId,
                'credit_ledger_id' => $creditLedgerId,
            ]);
        }

        $payload = $this->buildPayload(
            invoice: $invoice,
            debitLedgerId: $debitLedgerId,
            creditLedgerId: $creditLedgerId,
            amount: $amount,
            voucherNo: $voucherNo,
            voucherDate: $voucherDate,
        );

        $result = $this->client->createTransaction($payload);

        if (!($result['ok'] ?? false)) {

            return $this->failed(
                $result['message'] ?? 'Sales transaction API rejected the purchase invoice.',
                [
                    'status' => $result['status'] ?? null,
                    'debit_ledger_id' => $debitLedgerId,
                    'credit_ledger_id' => $creditLedgerId,
                ]
            );
        }

        $debitTransaction = data_get($result, 'data.debit_transaction');
        $transactionId = is_array($debitTransaction) ? ($debitTransaction['id'] ?? null) : (is_object($debitTransaction) ? $debitTransaction->id : null);

        if (!is_numeric($transactionId) || (int) $transactionId <= 0) {

            return $this->failed('Sales transaction created but returned no debit transaction id.', [
                'debit_ledger_id' => $debitLedgerId,
                'credit_ledger_id' => $creditLedgerId,
            ]);
        }

        $rows = $this->findVoucherRows($voucherNo);
        $verifiedId = $this->verifyVoucherRows($rows, $invoice, $debitLedgerId, $creditLedgerId, $amount, $voucherDate);
        if ($verifiedId !== (int) $transactionId) {
            throw new \RuntimeException('Sales POST debit ID ' . $transactionId . ' differs from verified debit ID ' . $verifiedId . '.');
        }
        return $this->markSynced($invoice, $verifiedId, [
            'message' => 'Sales debit and credit entries posted and verified.',
            'debit_ledger_id' => $debitLedgerId,
            'credit_ledger_id' => $creditLedgerId,
        ]);
    }

    private function findVoucherRows(string $voucherNo): array
    {
        $result = $this->client->listTransactions(['voucherNo' => $voucherNo, 'limit' => 50]);
        if (!($result['ok'] ?? false) || !is_array($result['data'] ?? null) || !array_is_list($result['data'])) {
            throw new \RuntimeException('Sales lookup failed: HTTP ' . ($result['status'] ?? 'no response') . ' — ' . ($result['message'] ?? 'Invalid response'));
        }
        if (count($result['data']) >= 50) {
            throw new \RuntimeException('Sales lookup may be truncated; no posting allowed.');
        }
        foreach ($result['data'] as $row) {
            if (!is_array($row) || !isset($row['voucherNo'])) {
                throw new \RuntimeException('Sales lookup response lacks voucherNo.');
            }
        }
        return array_values(array_filter($result['data'], fn ($row) => strcasecmp((string) $row['voucherNo'], $voucherNo) === 0));
    }

    private function verifyVoucherRows(array $rows, SupplierInvoice $invoice, int $debitLedgerId, int $creditLedgerId, float $amount, string $date): int
    {
        if (count($rows) !== 2) {
            throw new \RuntimeException('Expected exactly 2 Sales entries for ' . $invoice->invoiceNo . '; found ' . count($rows) . '. Posting unconfirmed or conflicting.');
        }
        // $companyId = $this->client->salesCompanyId((int) $invoice->companyId);
        $companyId = (int) $invoice->companyId;

        if ($companyId <= 0) {
            throw new \RuntimeException(
                "Invalid company ID for invoice {$invoice->invoiceNo}."
            );
        }
        $expected = (int) round($amount * 100);
        $debitId = null;
        $creditId = null;
        foreach ($rows as $row) {
            foreach (['id', 'companyId', 'voucherType', 'voucherDate', 'chartOfHeadId', 'debit', 'credit', 'status', 'deleted_at'] as $field) {
                if (!array_key_exists($field, $row)) {
                    throw new \RuntimeException('Sales response missing field: ' . $field);
                }
            }
           if ((int) $row['companyId'] !== $companyId) {
                throw new \RuntimeException(
                    "Company mismatch for invoice {$invoice->invoiceNo}. "
                    . "Expected company ID: {$companyId}, "
                    . "Sales company ID: {$row['companyId']}, "
                    . "Transaction ID: {$row['id']}. "
                    . "Approval blocked."
                );
            }

            if (
                strcasecmp(
                    (string) $row['voucherType'],
                    $this->client->voucherType()
                ) !== 0
                || substr((string) $row['voucherDate'], 0, 10) !== $date
                || (int) $row['status'] !== 1
                || $row['deleted_at'] !== null
            ) {
                throw new \RuntimeException(
                    'Sales transaction #' . $row['id']
                    . ' type/date/status mismatch: '
                    . json_encode(array_intersect_key(
                        $row,
                        array_flip([
                            'voucherType',
                            'voucherDate',
                            'status',
                            'deleted_at'
                        ])
                    ))
                );
            }
            if (!is_numeric($row['debit']) || !is_numeric($row['credit']) || !is_numeric($row['id']) || (int) $row['id'] <= 0) {
                throw new \RuntimeException('Invalid Sales amount or transaction ID.');
            }
            $dr = (int) round((float) $row['debit'] * 100);
            $cr = (int) round((float) $row['credit'] * 100);
            $head = (int) $row['chartOfHeadId'];
            if ($head === $debitLedgerId && $dr === $expected && $cr === 0 && $debitId === null) {
                $debitId = (int) $row['id'];
            } elseif ($head === $creditLedgerId && $cr === $expected && $dr === 0 && $creditId === null) {
                $creditId = (int) $row['id'];
            } else {
                throw new \RuntimeException('Sales transaction #' . $row['id'] . ' mismatch: ledger ' . $head . ', debit ' . $row['debit'] . ', credit ' . $row['credit'] . '; expected purchase ledger ' . $debitLedgerId . ', vendor ledger ' . $creditLedgerId . ', amount ' . $amount . '.');
            }
        }
        if (!$debitId || !$creditId || $debitId === $creditId || $debitLedgerId === $creditLedgerId) {
            throw new \RuntimeException('Sales debit/credit pair incomplete or invalid.');
        }
        return $debitId;
    }

    private function resolveDebitLedger(SupplierInvoice $invoice): ?int
    {

        $config = $this->client->purchaseHeadConfig();
        // $companyId = $this->client->salesCompanyId((int) $invoice->companyId);
        $companyId = (int) $invoice->companyId;

        if ($companyId <= 0) {
            throw new \RuntimeException(
                "Invalid company ID for invoice {$invoice->invoiceNo}."
            );
        }

        $head = $this->findAccountHeadByCode($config['code'] ?? 'SCM-PURCHASE');

        if ($head) {
            $this->purchaseLedgerId = (int) $head['id'];

            return $this->purchaseLedgerId;
        }

        $create = $this->client->createAccountHead([
            'company_id' => $companyId,
            'name' => $config['name'] ?? 'SCM Purchase',
            'code' => $config['code'] ?? 'SCM-PURCHASE',
            'groupId' => $config['group_id'] ?? 8,
            'subGroupId' => $config['sub_group_id'] ?? 11,
            'classId' => $config['class_id'] ?? 5,
            'nature' => $config['nature'] ?? 'Debit',
            'opening_balance' => 0,
            'current_balance' => 0,
            'is_active' => true,
            'is_posting_allowed' => true,
            'description' => $config['description'] ?? 'SCM purchase posting head',
        ]);

        if ($create['ok'] ?? false) {
            $ledgerId = data_get($create, 'data.id');

            if (is_numeric($ledgerId)) {
                $this->purchaseLedgerId = (int) $ledgerId;

                return $this->purchaseLedgerId;
            }
        }

        Log::warning('Sales purchase-invoice sync could not create debit head', [
            'code' => $config['code'] ?? null,
            'message' => $create['message'] ?? 'unknown',
        ]);

        throw new \RuntimeException('Purchase ledger creation failed: HTTP ' . ($create['status'] ?? 'no response') . ' — ' . ($create['message'] ?? 'Missing ledger ID'));
    }

    private function resolveCreditLedger(SupplierInvoice $invoice): ?int
    {
        $vendor = $invoice->vendor;

        if (!$vendor) {
            return null;
        }

        $head = $this->findAccountHeadByCode($vendor->vendor_code);

        if ($head && (int) ($head['partyId'] ?? 0) === (int) $vendor->id && ($head['partyType'] ?? null) === 'V') {
            if ($vendor->sales_ledger_id && (int) $vendor->sales_ledger_id !== (int) $head['id']) {
                throw new \RuntimeException('Vendor ledger ID mismatch: SCM ' . $vendor->sales_ledger_id . ', Accounts ' . $head['id']);
            }
            $vendor->forceFill([
                'sales_ledger_id' => (int) $head['id'],
                'sales_synced_at' => now(),
            ])->saveQuietly();

            return (int) $head['id'];
        }

        if ($head) {
            throw new \RuntimeException('Vendor ledger mismatch for code ' . $vendor->vendor_code . ': expected partyId ' . $vendor->id . ' and partyType V.');
        }
        if ($vendor->sales_ledger_id) {
            throw new \RuntimeException('Saved vendor ledger #' . $vendor->sales_ledger_id . ' not found by vendor code ' . $vendor->vendor_code . '.');
        }

        // Self-heal: push the vendor to sales and use the returned ledger id.
        $result = $this->vendorSync->syncOnUpdate($vendor);

        if ($result['ok'] ?? false) {
            $ledgerId = $result['ledger_id'] ?? null;

            if (is_numeric($ledgerId)) {
                return (int) $ledgerId;
            }
        }

        Log::warning('Sales purchase-invoice sync could not resolve vendor credit ledger', [
            'invoice_id' => $invoice->id,
            'vendor_id' => $vendor->id,
            'vendor_code' => $vendor->vendor_code,
            'message' => $result['message'] ?? 'unknown',
        ]);

        throw new \RuntimeException('Vendor ledger resolution failed: ' . ($result['message'] ?? 'Missing ledger ID'));
    }

    private function findAccountHeadByCode(string $code): ?array
    {
        if ($code === '') {
            return null;
        }

        $result = $this->client->listAccountHeads([
            'code' => $code,
            'limit' => 100,
        ]);

        if (!($result['ok'] ?? false) || !is_array($result['data']) || !array_is_list($result['data'])) {
            throw new \RuntimeException('Sales lookup failed or response format mismatch: HTTP ' . ($result['status'] ?? 'no response') . ' — ' . ($result['message'] ?? 'Missing data list') . '. No transaction POST sent.');
        }

        foreach ($result['data'] as $row) {
            if (is_array($row) && ($row['code'] ?? null) === $code) {
                return $row;
            }
        }

        return null;
    }

    // private function buildPayload(
    //     SupplierInvoice $invoice,
    //     int $debitLedgerId,
    //     int $creditLedgerId,
    //     float $amount,
    //     string $voucherNo,
    //     string $voucherDate,
    // ): array {
    //     $payload = [
    //         'companyId' => $this->client->salesCompanyId((int) $invoice->companyId),
    //         'debitLedgerId' => $debitLedgerId,
    //         'creditLedgerId' => $creditLedgerId,
    //         'amount' => $amount,
    //         'voucherNo' => $voucherNo,
    //         'voucherType' => $this->client->voucherType(),
    //         'voucherDate' => $voucherDate,
    //         'note' => $this->buildNote($invoice),
    //         'status' => 1,
    //         'createdBy' => null,
    //         'modifiedBy' => null,
    //     ];

    //     $trCategory = $this->client->trCategory();
    //     if ($trCategory !== null) {
    //         $payload['trCategory'] = $trCategory;
    //     }

    //     return $payload;
    // }

    private function buildPayload(
    SupplierInvoice $invoice,
    int $debitLedgerId,
    int $creditLedgerId,
    float $amount,
    string $voucherNo,
    string $voucherDate,
): array {

    $companyId = (int) $invoice->companyId;

    if ($companyId <= 0) {
        throw new \RuntimeException(
            "Invalid company ID for invoice {$invoice->invoiceNo}."
        );
    }

    $payload = [
        'companyId'      => $companyId,
        'debitLedgerId'  => $debitLedgerId,
        'creditLedgerId' => $creditLedgerId,
        'amount'         => $amount,
        'voucherNo'      => $voucherNo,
        'voucherType'    => $this->client->voucherType(),
        'voucherDate'    => $voucherDate,
        'note'           => $this->buildNote($invoice),
        'status'         => 1,
        'createdBy'      => null,
        'modifiedBy'     => null,
    ];

    $trCategory = $this->client->trCategory();

    if ($trCategory !== null) {
        $payload['trCategory'] = $trCategory;
    }

    return $payload;
}

    private function buildNote(SupplierInvoice $invoice): string
    {
        $poNo = $invoice->purchaseOrder?->poNo ?: 'N/A';
        $grnNos = $invoice->grns->isNotEmpty()
            ? $invoice->grns->pluck('grnNo')->filter()->implode(', ')
            : ($invoice->grn?->grnNo ?: 'N/A');

        $lineParts = [];
        foreach ($invoice->items as $item) {
            $productName = $item->product?->productName ?? $item->product?->name ?? ('Product #' . $item->productId);
            $qty = (float) $item->quantity;
            $deduct = (float) ($item->deductQty ?? 0);
            $netQty = max(0, $qty - $deduct);
            $unitPrice = (float) $item->unitPrice;

            $lineParts[] = "- {$productName}({$netQty} Pcs × {$unitPrice})";
        }

        $sections = [
            "SCM supplier PO: {$poNo} GRN: {$grnNos}",
            "Lines: " . ($lineParts ? implode('', $lineParts) : '-'),
        ];

        $fmt = fn ($v) => number_format((float) $v, 2);

        // Every charge line below is included only when it's actually
        // non-zero, so a plain invoice with no discount/tax/freight etc.
        // keeps the note down to just the PO/GRN/Lines header above.
        $charges = [
            'Line discount' => (float) $invoice->discountAmount,
            'PO discount' => (float) $invoice->poDiscountAmount,
            'Tax' => (float) $invoice->taxAmount,
            'VAT' => (float) $invoice->vatAmount,
            'AIT' => (float) $invoice->aitAmount,
            'Round' => (float) $invoice->roundAmount,
            'Freight' => (float) $invoice->freightCharges,
            'Other charges' => (float) $invoice->otherCharges,
            'Delivery' => (float) $invoice->deliveryExpense,
            'Additional' => (float) $invoice->additionalExpense,
            'Unload bill' => (float) $invoice->unloadBill,
        ];

        foreach ($charges as $label => $value) {
            if ($value <= 0) {
                continue;
            }

            $line = "{$label}: {$fmt($value)}";

            if ($label === 'PO discount' && (float) $invoice->poDiscountPercent > 0) {
                $line .= " ({$invoice->poDiscountPercent}%)";
            }

            if ($label === 'Additional' && $invoice->additionalExpenseReason) {
                $line .= " ({$invoice->additionalExpenseReason})";
            }

            $sections[] = $line;
        }

        if ($invoice->note) {
            $sections[] = "Invoice note: {$invoice->note}";
        }

        return implode("\n", $sections);
    }

    private function markSynced(SupplierInvoice $invoice, int $transactionId, array $extra = []): array
    {
        $invoice->forceFill([
            'sales_transaction_id' => $transactionId,
            'sales_synced_at' => now(),
        ])->saveQuietly();

        return [
            'ok' => true,
            'skipped' => false,
            'message' => $extra['message'] ?? 'Purchase invoice posted to sales.',
            'transaction_id' => $transactionId,
            'debit_ledger_id' => $extra['debit_ledger_id'] ?? null,
            'credit_ledger_id' => $extra['credit_ledger_id'] ?? null,
        ];
    }

    private function skipped(string $message, array $extra = []): array
    {
        return [
            'ok' => true,
            'skipped' => true,
            'message' => $message,
            'transaction_id' => $extra['transaction_id'] ?? null,
            'debit_ledger_id' => null,
            'credit_ledger_id' => null,
        ];
    }

    private function failed(string $message, array $extra = []): array
    {
        return [
            'ok' => false,
            'skipped' => false,
            'message' => $message,
            'transaction_id' => $extra['transaction_id'] ?? null,
            'debit_ledger_id' => $extra['debit_ledger_id'] ?? null,
            'credit_ledger_id' => $extra['credit_ledger_id'] ?? null,
            'status' => $extra['status'] ?? null,
        ];
    }

}
