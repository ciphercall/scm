<?php

namespace App\Services;

use App\Models\ScrapSale;
use App\Services\Integration\SalesScrapSaleClient;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Best-effort sync of a confirmed SCM scrap sale to the SCM Accounts (sales)
 * wastage dealer ledger. Never throws; the SCM confirm is never rolled back
 * by a sales-side failure.
 *
 * Accounts creates the dealer ledger when the wastage dealer itself is created
 * (unlike vendors, whose ledger the vendor sync has to create), so this sync only
 * FINDS that ledger (by dealer code AND name, tied to the dealer id) and updates
 * it if its details differ. It never creates a ledger.
 *
 * Steps (all idempotent, so retries/re-dispatch are safe):
 *   1. find the dealer's existing receivable ledger (partyType 'D'); update it if its
 *      code/name/partyId differ from SCM; fail with a clear message if there is none
 *   2. use the scrap sale income ledger of the SALE'S COMPANY (SALES_SCRAP_HEAD_IDS maps
 *      sales company id => ledger id); this step NEVER creates a ledger
 *   3. post the sale as a transaction unless voucherNo/voucherType already exists
 *
 * Result shape: {ok, skipped, message, ledger_id, ledger_updated, posted}
 */
class ScrapSaleSalesSyncService
{
    private const POSTABLE_STATUSES = ['confirmed', 'delivered', 'paid'];

    /** Last sales-API error seen during this sync, so failures say why. */
    private ?string $lastError = null;

    public function __construct(
        private readonly SalesScrapSaleClient $client,
    ) {
    }

    public function synced(ScrapSale $sale): array
    {
        $this->lastError = null;

        if (!$this->client->isConfigured()) {
            return $this->skipped($sale, 'Sales ledger sync is disabled (SALES_SYNC_ENABLED=false).');
        }

        if (!in_array($sale->status, self::POSTABLE_STATUSES, true)) {
            return $this->skipped($sale, 'Scrap sale is not confirmed; nothing to post.');
        }

        // Manual / legacy buyers have no wastage dealer, hence no dealer ledger.
        if (empty($sale->wastageDealerId)) {
            return $this->skipped($sale, 'No registered wastage dealer on this sale; ledger post skipped.');
        }

        if (trim((string) $sale->wastageDealerCode) === '') {
            return $this->blocked($sale, 'Wastage dealer code is missing on this sale; cannot locate the dealer ledger. Re-select the dealer.');
        }

        try {
            $companyId = $this->client->salesCompanyId((int) $sale->companyId);
            $voucherType = $this->client->scrapVoucherType();

            $ledgerUpdated = false;
            $ledgerId = $this->ensureDealerLedger($sale, $ledgerUpdated);
            if ($ledgerId === null) {
                return $this->failure($sale, $this->withReason('Wastage dealer ledger could not be found on sales'));
            }

            $headId = $this->ensureScrapSaleHead($companyId);
            if ($headId === null) {
                return $this->failure($sale, $this->withReason('Scrap sale income ledger could not be resolved for this company'), $ledgerId);
            }

            $exists = $this->transactionExists($sale, $companyId, $voucherType);
            if ($exists === null) {
                return $this->failure($sale, $this->withReason('Could not check for an existing voucher on sales'), $ledgerId);
            }

            if ($exists) {
                return $this->success($sale, $ledgerId, 'Scrap sale was already posted to the wastage dealer ledger.', false, $ledgerUpdated);
            }

            $result = $this->client->createTransaction(
                $this->transactionPayload($sale, $companyId, $voucherType, $ledgerId, $headId)
            );

            if (!($result['ok'] ?? false)) {
                return $this->failure($sale, $result['message'] ?? 'Scrap sale transaction was rejected by sales.', $ledgerId);
            }

            $dealer = trim((string) $sale->buyerName) . ' (' . trim((string) $sale->wastageDealerCode) . ')';

            if ($ledgerUpdated) {
                $message = "Wastage dealer ledger of {$dealer} updated and scrap sale {$sale->saleNo} posted to it.";
            } else {
                $message = "Scrap sale {$sale->saleNo} posted to the wastage dealer ledger of {$dealer}.";
            }

            return $this->success($sale, $ledgerId, $message, true, $ledgerUpdated);
        } catch (Throwable $exception) {
            Log::warning('Scrap sale sales sync threw an exception', [
                'scrap_sale_id' => $sale->id,
                'sale_no' => $sale->saleNo,
                'error' => $exception->getMessage(),
            ]);

            return $this->failure($sale, 'Sales sync failed: ' . $exception->getMessage());
        }
    }

    /**
     * Find the dealer's EXISTING receivable ledger using dealer code AND name (tied to
     * the dealer id) and bring its code/name/partyId in line with SCM if they differ.
     * Never creates a ledger: Accounts makes it when the wastage dealer is created.
     */
    private function ensureDealerLedger(ScrapSale $sale, bool &$updatedFlag = false): ?int
    {
        $code = trim((string) $sale->wastageDealerCode);
        $name = trim((string) $sale->buyerName);
        $dealerId = (int) $sale->wastageDealerId;

        // 1. By code.
        $lookup = $this->client->listAccountHeads(['code' => $code]);
        if (!($lookup['ok'] ?? false)) {
            $this->lastError = $lookup['message'] ?? null;

            return null;
        }

        $row = $this->matchDealerLedger($this->rows($lookup), $code, $name, $dealerId);

        // 2. Code or name may have been edited on Accounts: search all dealer receivable
        //    ledgers and match on dealer id / name.
        if ($row === null) {
            $cfg = $this->client->wastageDealerHeadConfig();

            $byGroup = $this->client->listAccountHeads([
                'classId' => $cfg['class_id'],
                'groupId' => $cfg['group_id'],
                'subGroupId' => $cfg['sub_group_id'],
            ]);
            if (!($byGroup['ok'] ?? false)) {
                $this->lastError = $byGroup['message'] ?? null;

                return null;
            }

            $row = $this->matchDealerLedger($this->rows($byGroup), $code, $name, $dealerId);
        }

        // 3. Found: update if the details differ.
        if ($row !== null) {
            $this->syncDealerLedgerDetails($row, $code, $name, $dealerId, $updatedFlag);

            return (int) $row['id'];
        }

        // 4. Not found: do NOT create one, report it.
        $this->lastError = "No ledger for wastage dealer {$name} ({$code}) was found on sales. "
            . 'Accounts creates it when the dealer is created, so check the dealer exists there. The sync does not create dealer ledgers.';

        return null;
    }

    /**
     * Pick the best dealer ledger among rows. Only wastage-dealer ledgers
     * (partyType 'D') are considered, and never one that belongs to a different
     * dealer id. Best match first:
     *   4  dealer id + code + name
     *   3  dealer id + code
     *   2  dealer id
     *   1  no dealer id stored yet, but code or name matches
     *
     * @param array<int, array<string, mixed>> $rows
     * @return array<string, mixed>|null
     */
    private function matchDealerLedger(array $rows, string $code, string $name, int $dealerId): ?array
    {
        $best = null;
        $bestScore = 0;

        foreach ($rows as $row) {
            if (!is_array($row) || ($row['partyType'] ?? null) !== 'D' || !is_numeric($row['id'] ?? null)) {
                continue;
            }

            $rowPartyId = (int) ($row['partyId'] ?? 0);
            $codeMatch = strcasecmp(trim((string) ($row['code'] ?? '')), $code) === 0;
            $nameMatch = $name !== '' && strcasecmp(trim((string) ($row['name'] ?? '')), $name) === 0;

            if ($rowPartyId === $dealerId) {
                $score = $codeMatch && $nameMatch ? 4 : ($codeMatch ? 3 : 2);
            } elseif ($rowPartyId === 0 && ($codeMatch || $nameMatch)) {
                $score = 1;
            } else {
                continue; // belongs to another dealer
            }

            if ($score > $bestScore) {
                $best = $row;
                $bestScore = $score;
            }
        }

        return $best;
    }

    /**
     * Keep the sales ledger in line with SCM: update code / name / partyId only
     * when they differ. Never fails the sync: the ledger exists, so posting goes on.
     *
     * @param array<string, mixed> $row
     */
    private function syncDealerLedgerDetails(array $row, string $code, string $name, int $dealerId, bool &$updatedFlag): void
    {
        $changes = [];

        if (strcasecmp(trim((string) ($row['code'] ?? '')), $code) !== 0) {
            $changes['code'] = $code;
        }

        if ($name !== '' && trim((string) ($row['name'] ?? '')) !== $name) {
            $changes['name'] = $name;
        }

        if ((int) ($row['partyId'] ?? 0) !== $dealerId) {
            $changes['partyId'] = $dealerId;
            $changes['partyType'] = 'D';
        }

        if ($changes === []) {
            return;
        }

        if (!method_exists($this->client, 'updateAccountHead')) {
            Log::warning('Scrap sale dealer ledger differs from SCM but the client has no updateAccountHead()', [
                'ledger_id' => $row['id'] ?? null,
                'changes' => $changes,
            ]);

            return;
        }

        $result = $this->client->updateAccountHead((int) $row['id'], $changes);

        if ($result['ok'] ?? false) {
            $updatedFlag = true;

            return;
        }

        Log::warning('Scrap sale dealer ledger update was rejected by sales', [
            'ledger_id' => $row['id'] ?? null,
            'changes' => $changes,
            'message' => $result['message'] ?? null,
        ]);
    }

    /** @return array<int, array<string, mixed>> */
    private function rows(array $result): array
    {
        if (!($result['ok'] ?? false)) {
            return [];
        }

        $data = $result['data'] ?? null;

        if (!is_array($data)) {
            return [];
        }

        return array_is_list($data) ? $data : (isset($data['data']) && is_array($data['data']) ? $data['data'] : [$data]);
    }

    /**
     * Credit side: the scrap sale income ledger of the sale's own company, taken from
     * SALES_SCRAP_HEAD_IDS (sales company id => ledger id). It is never looked up by
     * code and never created here: a company without one is a setup problem.
     */
    private function ensureScrapSaleHead(int $companyId): ?int
    {
        $headId = $this->client->scrapSaleHeadId($companyId);

        if ($headId !== null) {
            return $headId;
        }

        $this->lastError = "No scrap sale income ledger is configured for sales company {$companyId}. "
            . "Add it to SALES_SCRAP_HEAD_IDS (e.g. {$companyId}:<ledger id>). The sync does not create ledgers.";

        return null;
    }

    /** null = the lookup itself failed (do not post blindly, that could duplicate the voucher). */
    private function transactionExists(ScrapSale $sale, int $companyId, string $voucherType): ?bool
    {
        $result = $this->client->listTransactions([
            'voucherNo' => $sale->saleNo,
            'voucherType' => $voucherType,
            'companyId' => $companyId,
        ]);

        if (!($result['ok'] ?? false)) {
            $this->lastError = $result['message'] ?? null;

            return null;
        }

        // voucherNo filter is ILIKE, so confirm an exact match.
        foreach ($this->rows($result) as $row) {
            if (is_array($row) && strcasecmp((string) ($row['voucherNo'] ?? ''), (string) $sale->saleNo) === 0) {
                return true;
            }
        }

        return false;
    }

    /**
     * Double entry: Dr wastage dealer (receivable) / Cr the company's scrap sale income ledger.
     */
    private function transactionPayload(ScrapSale $sale, int $companyId, string $voucherType, int $ledgerId, int $headId): array
    {
        $amount = round((float) ($sale->saleTotalAmount ?? $sale->totalAmount ?? 0), 2);

        $dealerName = trim((string) $sale->buyerName) ?: 'wastage dealer';
        $dealerCode = trim((string) $sale->wastageDealerCode);
        $dealer = $dealerCode !== '' ? "{$dealerName} ({$dealerCode})" : $dealerName;

        $date = optional($sale->saleDate)->toDateString() ?? (string) $sale->saleDate;
        $note = "Scrap sale {$sale->saleNo} to {$dealer}";

        $payload = [
            'companyId' => $companyId,
            'company_id' => $companyId,

            'voucherNo' => $sale->saleNo,
            'voucher_no' => $sale->saleNo,
            'voucherType' => $voucherType,
            'voucher_type' => $voucherType,
            'voucherDate' => $date,
            'voucher_date' => $date,

            // Dr dealer receivable
            'debitLedgerId' => $ledgerId,
            'debit_ledger_id' => $ledgerId,

            // Cr the company's scrap sale income ledger
            'creditLedgerId' => $headId,
            'credit_ledger_id' => $headId,

            'amount' => $amount,

            'note' => $note,
            'description' => $note,
        ];

        if ($category = $this->client->trCategory()) {
            $payload['trCategory'] = $category;
            $payload['tr_category'] = $category;
        }

        return $payload;
    }

    private function success(ScrapSale $sale, int $ledgerId, string $message, bool $posted = false, bool $ledgerUpdated = false): array
    {
        $this->persist($sale, [
            'sales_ledger_id' => $ledgerId,
            'sales_synced_at' => now(),
            'sales_sync_message' => null,
        ]);

        return [
            'ok' => true,
            'skipped' => false,
            'message' => $message,
            'ledger_id' => $ledgerId,
            'ledger_updated' => $ledgerUpdated, // true = existing ledger's code/name/partyId was corrected
            'posted' => $posted,                // false = voucher was already on sales
        ];
    }

    /**
     * Tracking columns are a convenience: if they are missing (migration not run)
     * or the write fails, the sync result must still be returned, never thrown.
     */
    private function persist(ScrapSale $sale, array $attributes): void
    {
        try {
            $sale->forceFill($attributes)->saveQuietly();
        } catch (Throwable $exception) {
            Log::warning('Scrap sale sales-sync tracking columns could not be saved (is the migration run?)', [
                'scrap_sale_id' => $sale->id,
                'error' => $exception->getMessage(),
            ]);
        }
    }

    private function failure(ScrapSale $sale, string $message, ?int $ledgerId = null): array
    {
        $this->persist($sale, ['sales_sync_message' => mb_substr($message, 0, 1000)]);

        return ['ok' => false, 'skipped' => false, 'message' => $message, 'ledger_id' => $ledgerId ?? $sale->sales_ledger_id];
    }

    private function withReason(string $message): string
    {
        return $this->lastError ? "{$message}: {$this->lastError}" : $message . '.';
    }

    /** Not retryable (needs a data fix): recorded on the sale, no job re-queue. */
    private function blocked(ScrapSale $sale, string $message): array
    {
        $this->persist($sale, ['sales_sync_message' => mb_substr($message, 0, 1000)]);

        return ['ok' => true, 'skipped' => true, 'message' => $message, 'ledger_id' => $sale->sales_ledger_id];
    }

    private function skipped(ScrapSale $sale, string $message): array
    {
        return ['ok' => true, 'skipped' => true, 'message' => $message, 'ledger_id' => $sale->sales_ledger_id];
    }
}