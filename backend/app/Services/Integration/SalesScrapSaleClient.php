<?php

namespace App\Services\Integration;

/**
 * Sales (SCM Accounts) settings used by the SCM scrap-sale integration.
 *
 * No dedicated endpoints: the wastage dealer ledger is an ordinary account
 * head on sales (partyType 'D', partyId = sales-side dealer id), looked up
 * through GET /api/accounts-heads, and the sale itself is posted through
 * POST /api/sales/transactions, all inherited from SalesAccountsClient.
 * The scrap sync never creates ledgers.
 */
class SalesScrapSaleClient extends SalesAccountsClient
{
    /**
     * Confirm runs this sync inline, so keep each call short: a dead sales host must not
     * stall the confirm request past the browser's own timeout. Failures are retried by the job.
     */
    public function timeout(): int
    {
        return (int) (config('services.sales.scrap_timeout') ?: 6);
    }

    public function scrapVoucherType(): string
    {
        return (string) (config('services.sales.scrap_voucher_type') ?: 'scrap sale');
    }

    /** Where dealer receivable ledgers live (Assets > Current Assets > Account Receivables). Used only to search them. */
    public function wastageDealerHeadConfig(): array
    {
        return config('services.sales.wastage_dealer_head') ?: [
            'class_id' => 1,
            'group_id' => 2,
            'sub_group_id' => 2,
            'nature' => 'Debit',
            'description' => 'Receivable Account',
            'partyType' => 'D',
        ];
    }

    /**
     * Scrap sale income ledger per company, from SALES_SCRAP_HEAD_IDS
     * ("<sales company id>:<ledger id>" pairs, comma separated, e.g. "3:2160,7:2152").
     *
     * @return array<int, int> sales company id => income ledger id
     */
    public function scrapSaleHeadMap(): array
    {
        $raw = trim((string) config('services.sales.scrap_sale_head_ids', ''));
        $map = [];

        foreach (preg_split('/\s*,\s*/', $raw, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $pair) {
            [$company, $ledger] = array_pad(explode(':', $pair, 2), 2, null);

            if (is_numeric($company) && is_numeric($ledger)) {
                $map[(int) $company] = (int) $ledger;
            }
        }

        return $map;
    }

    /** Income ledger id for a sales company, or null when that company has none configured. */
    public function scrapSaleHeadId(int $salesCompanyId): ?int
    {
        return $this->scrapSaleHeadMap()[$salesCompanyId] ?? null;
    }
}