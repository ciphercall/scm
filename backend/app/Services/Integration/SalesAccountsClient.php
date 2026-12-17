<?php

namespace App\Services\Integration;

/**
 * HTTP client for SCM Accounts (sales) public account-head and
 * transaction endpoints used by the SCM purchase-invoice integration.
 *
 *   GET  {base}/api/accounts-heads
 *   POST {base}/api/accounts-heads
 *   GET  {base}/api/sales/transactions
 *   POST {base}/api/sales/transactions
 *
 * Inherits the same never-throw result contract and best-effort logging
 * from SalesVendorLedgerClient.
 */
class SalesAccountsClient extends SalesVendorLedgerClient
{
    /**
     * GET /api/accounts-heads
     *
     * Supported filters (sales-side, optional): code, classId, groupId, subGroupId, name.
     * Note: the 'name' filter currently matches `id`, so avoid relying on it for text search.
     */
    public function listAccountHeads(array $filters = []): array
    {
        return $this->getJson('/api/accounts-heads', $filters);
    }

    /**
     * POST /api/accounts-heads
     */
    public function createAccountHead(array $payload): array
    {
        return $this->postJson('/api/accounts-heads', $payload);
    }

    /**
     * GET /api/sales/transactions
     *
     * Useful filters: voucherNo (ILIKE), voucherType (ILIKE), companyId, startDate, endDate.
     */
    public function listTransactions(array $filters = []): array
    {
        return $this->getJson('/api/sales/transactions', $filters);
    }

    /**
     * POST /api/sales/transactions
     */
    public function createTransaction(array $payload): array
    {
        return $this->postJson('/api/sales/transactions', $payload);
    }

    /**
     * Resolve the companyId to post to the sales API.
     *
     * Normally this is just the invoice's own company id — pass it in as
     * $localCompanyId. SALES_COMPANY_ID is an optional explicit override
     * for forcing every posted transaction under one fixed sales company;
     * leave it unset so each invoice posts under its real company.
     */
    // public function salesCompanyId(int $localCompanyId): int
    // {
    //     $configured = config('services.sales.company_id');

    //     return $configured !== null ? (int) $configured : $localCompanyId;
    // }

    public function salesCompanyId(int $localCompanyId): int
    {
        if ($localCompanyId <= 0) {
            throw new \InvalidArgumentException(
                "Invalid SCM company ID: {$localCompanyId}"
            );
        }

        return $localCompanyId;
    }

    public function voucherType(): string
    {
        return (string) (config('services.sales.voucher_type') ?: 'purchase invoice');
    }

    public function trCategory(): ?string
    {
        $value = config('services.sales.tr_category');

        return $value === null || $value === '' ? null : (string) $value;
    }

    public function purchaseHeadConfig(): array
    {
        return config('services.sales.purchase_head') ?: [
            'code' => 'SCM-PURCHASE',
            'name' => 'SCM Purchase',
            'class_id' => 5,
            'group_id' => 8,
            'sub_group_id' => 11,
            'nature' => 'Debit',
            'description' => 'SCM purchase posting head',
        ];
    }
}