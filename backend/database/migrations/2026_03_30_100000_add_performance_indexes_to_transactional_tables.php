<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Add indexes to frequently filtered columns across transactional tables.
     *
     * Columns targeted: status, companyId, sectorId, vendorId, date columns
     * that appear in controller WHERE / whereBetween clauses but lack indexes.
     *
     * purchase_orders already has composite indexes on (status, companyId)
     * and (vendorId, status), so individual status/companyId/vendorId indexes
     * are omitted for that table.
     */
    public function up(): void
    {
        $indexes = [
            // purchase_orders – date & sector indexes (status/company already covered by composites)
            'purchase_orders' => [
                ['poDate'],
                ['sectorId'],
            ],

            // purchase_requisitions – no indexes at all for these filter columns
            'purchase_requisitions' => [
                ['status'],
                ['companyId'],
                ['sectorId'],
            ],

            // product_requests
            'product_requests' => [
                ['status'],
                ['companyId'],
                ['sectorId'],
            ],

            // goods_receive_notes
            'goods_receive_notes' => [
                ['status'],
                ['vendorId'],
                ['companyId'],
                ['sectorId'],
            ],

            // supplier_invoices
            'supplier_invoices' => [
                ['status'],
                ['vendorId'],
                ['companyId'],
            ],

            // quotation_comparisons
            'quotation_comparisons' => [
                ['status'],
            ],

            // approved_vendor_lists
            'approved_vendor_lists' => [
                ['status'],
                ['vendorId'],
                ['companyId'],
            ],

            // cycle_count_plans
            'cycle_count_plans' => [
                ['status'],
                ['companyId'],
                ['sectorId'],
            ],

            // stock_transfers
            'stock_transfers' => [
                ['status'],
                ['companyId'],
            ],

            // dealers
            'dealers' => [
                ['status'],
                ['dealerType'],
                ['dealerGroup'],
            ],

            // products
            'products' => [
                ['status'],
            ],

            // journal_entries
            'journal_entries' => [
                ['status'],
                ['companyId'],
            ],
        ];

        foreach ($indexes as $table => $columns) {
            if (! Schema::hasTable($table)) {
                continue;
            }

            Schema::table($table, function (Blueprint $t) use ($table, $columns) {
                foreach ($columns as $cols) {
                    $col = $cols[0]; // single-column indexes only in this migration
                    if (! $this->hasIndex($table, $col)) {
                        $t->index($col);
                    }
                }
            });
        }
    }

    public function down(): void
    {
        $indexes = [
            'purchase_orders'       => ['poDate', 'sectorId'],
            'purchase_requisitions' => ['status', 'companyId', 'sectorId'],
            'product_requests'      => ['status', 'companyId', 'sectorId'],
            'goods_receive_notes'   => ['status', 'vendorId', 'companyId', 'sectorId'],
            'supplier_invoices'     => ['status', 'vendorId', 'companyId'],
            'quotation_comparisons' => ['status'],
            'approved_vendor_lists' => ['status', 'vendorId', 'companyId'],
            'cycle_count_plans'     => ['status', 'companyId', 'sectorId'],
            'stock_transfers'       => ['status', 'companyId'],
            'dealers'               => ['status', 'dealerType', 'dealerGroup'],
            'products'              => ['status'],
            'journal_entries'       => ['status', 'companyId'],
        ];

        foreach ($indexes as $table => $columns) {
            if (! Schema::hasTable($table)) {
                continue;
            }

            Schema::table($table, function (Blueprint $t) use ($table, $columns) {
                foreach ($columns as $col) {
                    if ($this->hasIndex($table, $col)) {
                        $t->dropIndex([$col]);
                    }
                }
            });
        }
    }

    /**
     * Check whether an index already exists for the given column on the table.
     */
    private function hasIndex(string $table, string $column): bool
    {
        foreach (Schema::getIndexes($table) as $index) {
            if ($index['columns'] === [$column]) {
                return true;
            }
        }

        return false;
    }
};
