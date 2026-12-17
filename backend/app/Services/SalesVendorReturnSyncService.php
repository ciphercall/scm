<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\SupplierInvoice;
use App\Models\VendorReturn;
use App\Services\Integration\SalesAccountsClient;
use Carbon\Carbon;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Posts a vendor return to the SCM Accounts (sales) ledger as a reversed
 * purchase voucher (Dr Vendor payable, Cr SCM-PURCHASE) — but only when the
 * returned GRN was invoiced and that invoice is approved (i.e. already in the
 * ledger). Never throws; stock deduction is unaffected.
 */
class SalesVendorReturnSyncService
{
    private const VOUCHER_TYPE = 'purchase return';
    private const LEDGER_INVOICE_STATUSES = ['approved', 'scheduled_for_payment', 'partially_paid', 'fully_paid'];

    public function __construct(
        private readonly SalesAccountsClient $client,
        private readonly SalesVendorLedgerSyncService $vendorSync,
    ) {
    }

    public function syncOnApprove(VendorReturn $return): array
    {
        try {
            return $this->sync($return);
        } catch (Throwable $e) {
            Log::warning('Vendor return ledger sync threw', [
                'return_id' => $return->id, 'return_no' => $return->returnNo, 'error' => $e->getMessage(),
            ]);
            return $this->failed("Ledger sync failed: {$e->getMessage()}");
        }
    }

    public function reverseOnCancel(VendorReturn $return): array
    {
        try {
            return $this->reverse($return);
        } catch (Throwable $e) {
            Log::warning('Vendor return ledger reversal threw', [
                'return_id' => $return->id, 'error' => $e->getMessage(),
            ]);
            return $this->failed("Ledger reversal failed: {$e->getMessage()}");
        }
    }

    /** Approved invoice covering this GRN (itself, parent or chunks), else null. */
    public function findPostedInvoice(VendorReturn $return): ?SupplierInvoice
    {
        $grn = $return->grn;
        if (! $grn) return null;

        $ids = collect([$grn->id, $grn->parentGrnId])->filter()
            ->merge(GoodsReceiveNote::where('parentGrnId', $grn->id)->pluck('id'))
            ->unique();

        foreach (GoodsReceiveNote::whereIn('id', $ids)->get() as $g) {
            $invoice = $g->supplierInvoices()->whereIn('status', self::LEDGER_INVOICE_STATUSES)->first()
                ?? $g->supplierInvoicesViaPivot()->whereIn('status', self::LEDGER_INVOICE_STATUSES)->first();
            if ($invoice) return $invoice;
        }
        return null;
    }

    private function sync(VendorReturn $return): array
    {
        if (! $this->client->isConfigured()) {
            return $this->skipped('Sales sync is disabled (SALES_SYNC_ENABLED=false).');
        }

        $return->loadMissing('grn', 'items', 'vendor');

        if ($return->sales_reversal_transaction_id) {
            return $this->skipped('Return was reversed in the ledger.');
        }
        if ($return->sales_transaction_id) {
            return $this->skipped('Already posted to the ledger.', (int) $return->sales_transaction_id);
        }
        if (! $return->grnId) {
            return $this->skipped('No GRN linked; stock only.');
        }

        $invoice = $this->findPostedInvoice($return);
        if (! $invoice) {
            return $this->skipped('GRN not invoiced; stock only.');
        }

        $amount = round((float) $return->items->sum('totalValue'), 2);
        if ($amount <= 0) {
            return $this->skipped('Return value is zero; nothing to post.');
        }

        // Idempotency: already in sales under this voucher no?
        $existing = $this->findExistingTransaction($return->returnNo, (int) $return->companyId);
        if ($existing) {
            return $this->markSynced($return, (int) $existing['id']);
        }

        $purchaseLedgerId = $this->resolvePurchaseLedger();
        if (! $purchaseLedgerId) {
            return $this->failed('Could not find the SCM purchase ledger head in sales.');
        }
        $vendorLedgerId = $this->resolveVendorLedger($return);
        if (! $vendorLedgerId) {
            return $this->failed('Could not resolve the vendor payable ledger in sales.');
        }

        $result = $this->client->createTransaction($this->buildPayload(
            $return, $invoice,
            debitLedgerId: $vendorLedgerId,        // reduces what we owe the vendor
            creditLedgerId: $purchaseLedgerId,
            amount: $amount,
            voucherNo: $return->returnNo,
        ));

        if (! ($result['ok'] ?? false)) {
            return $this->failed($result['message'] ?? 'Sales rejected the vendor return voucher.', $result['status'] ?? null);
        }

        $debit = data_get($result, 'data.debit_transaction');
        $transactionId = is_array($debit) ? ($debit['id'] ?? null) : (is_object($debit) ? $debit->id : null);
        if (! is_numeric($transactionId)) {
            return $this->failed('Sales created the voucher but returned no debit transaction id.');
        }

        return $this->markSynced($return, (int) $transactionId, $result['message'] ?? null);
    }

    private function reverse(VendorReturn $return): array
    {
        if (! $return->sales_transaction_id) {
            return $this->skipped('Nothing was posted to the ledger.');
        }
        if ($return->sales_reversal_transaction_id) {
            return $this->skipped('Already reversed.', (int) $return->sales_reversal_transaction_id);
        }

        $return->loadMissing('grn', 'items', 'vendor');
        $invoice = $this->findPostedInvoice($return);

        $purchaseLedgerId = $this->resolvePurchaseLedger();
        $vendorLedgerId = $this->resolveVendorLedger($return);
        if (! $purchaseLedgerId || ! $vendorLedgerId) {
            return $this->failed('Could not resolve ledgers to reverse the return voucher.');
        }

        $result = $this->client->createTransaction($this->buildPayload(
            $return, $invoice,
            debitLedgerId: $purchaseLedgerId,      // opposite of the original
            creditLedgerId: $vendorLedgerId,
            amount: round((float) $return->items->sum('totalValue'), 2),
            voucherNo: $return->returnNo . '-REV',
            note: "Reversal of vendor return {$return->returnNo} (cancelled)",
        ));

        if (! ($result['ok'] ?? false)) {
            return $this->failed($result['message'] ?? 'Sales rejected the reversal voucher.', $result['status'] ?? null);
        }

        $debit = data_get($result, 'data.debit_transaction');
        $id = is_array($debit) ? ($debit['id'] ?? null) : null;

        $return->forceFill(['sales_reversal_transaction_id' => is_numeric($id) ? (int) $id : null])->saveQuietly();

        return ['ok' => true, 'skipped' => false, 'message' => 'Return voucher reversed in the ledger.', 'transaction_id' => $id];
    }

    private function buildPayload(
        VendorReturn $return, ?SupplierInvoice $invoice,
        int $debitLedgerId, int $creditLedgerId, float $amount, string $voucherNo, ?string $note = null,
    ): array {
        $payload = [
            'companyId'      => $this->client->salesCompanyId((int) $return->companyId),
            'debitLedgerId'  => $debitLedgerId,
            'creditLedgerId' => $creditLedgerId,
            'amount'         => $amount,
            'voucherNo'      => $voucherNo,
            'voucherType'    => self::VOUCHER_TYPE,
            'voucherDate'    => $return->returnDate
                ? Carbon::parse($return->returnDate)->format('Y-m-d')
                : now()->format('Y-m-d'),
            'note'           => $note ?? $this->buildNote($return, $invoice),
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

    private function buildNote(VendorReturn $return, ?SupplierInvoice $invoice): string
    {
        $lines = [];
        foreach ($return->items as $item) {
            $name = $item->product?->productName ?? ('Product #' . $item->productId);
            $lines[] = "- {$name}(" . (float) $item->quantity . " × " . (float) $item->unitPrice . ")";
        }

        return implode("\n", array_filter([
            "SCM vendor return {$return->returnNo} GRN: " . ($return->grn?->grnNo ?: 'N/A')
                . ($invoice ? " Invoice: {$invoice->invoiceNo}" : ''),
            'Lines: ' . ($lines ? implode('', $lines) : '-'),
            $return->returnReason ? "Reason: {$return->returnReason}" : null,
        ]));
    }

    private function findExistingTransaction(string $voucherNo, int $companyId): ?array
    {
        $result = $this->client->listTransactions([
            'voucherNo'   => $voucherNo,
            'companyId'   => $this->client->salesCompanyId($companyId),
            'voucherType' => self::VOUCHER_TYPE,
            'limit'       => 50,
        ]);

        if (! ($result['ok'] ?? false) || ! is_array($result['data'])) return null;

        foreach ($result['data'] as $row) {
            if (is_array($row) && ($row['voucherNo'] ?? null) === $voucherNo && ($row['voucherType'] ?? null) === self::VOUCHER_TYPE) {
                return $row;
            }
        }
        return null;
    }

    private function resolvePurchaseLedger(): ?int
    {
        $code = $this->client->purchaseHeadConfig()['code'] ?? 'SCM-PURCHASE';
        $head = $this->findAccountHeadByCode($code);
        return $head ? (int) $head['id'] : null;
    }

    private function resolveVendorLedger(VendorReturn $return): ?int
    {
        $vendor = $return->vendor;
        if (! $vendor) return null;

        if (is_numeric($vendor->sales_ledger_id)) {
            return (int) $vendor->sales_ledger_id;
        }

        $head = $this->findAccountHeadByCode((string) $vendor->vendor_code);
        if ($head && (int) ($head['partyId'] ?? 0) === (int) $vendor->id && ($head['partyType'] ?? null) === 'V') {
            $vendor->forceFill(['sales_ledger_id' => (int) $head['id'], 'sales_synced_at' => now()])->saveQuietly();
            return (int) $head['id'];
        }

        $result = $this->vendorSync->syncOnUpdate($vendor);
        return ($result['ok'] ?? false) && is_numeric($result['ledger_id'] ?? null) ? (int) $result['ledger_id'] : null;
    }

    private function findAccountHeadByCode(string $code): ?array
    {
        if ($code === '') return null;

        $result = $this->client->listAccountHeads(['code' => $code, 'limit' => 100]);
        if (! ($result['ok'] ?? false) || ! is_array($result['data'])) return null;

        foreach ($result['data'] as $row) {
            if (is_array($row) && ($row['code'] ?? null) === $code) return $row;
        }
        return null;
    }

    private function markSynced(VendorReturn $return, int $transactionId, ?string $message = null): array
    {
        $return->forceFill(['sales_transaction_id' => $transactionId, 'sales_synced_at' => now()])->saveQuietly();

        return ['ok' => true, 'skipped' => false, 'message' => $message ?? 'Vendor return posted to the vendor ledger.', 'transaction_id' => $transactionId];
    }

    private function skipped(string $message, ?int $transactionId = null): array
    {
        return ['ok' => true, 'skipped' => true, 'message' => $message, 'transaction_id' => $transactionId];
    }

    private function failed(string $message, ?int $status = null): array
    {
        return ['ok' => false, 'skipped' => false, 'message' => $message, 'transaction_id' => null, 'status' => $status];
    }
}