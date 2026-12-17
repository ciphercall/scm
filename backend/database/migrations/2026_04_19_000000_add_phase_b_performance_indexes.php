<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Phase B (Apr-2026 perf tracker) — composite + GIN indexes on hottest
 * transactional and lookup tables. All indexes are additive and guarded
 * with `IF NOT EXISTS`. The `pg_trgm` extension is enabled so LIKE/ILIKE
 * '%foo%' searches on dealer / product / warranty text columns can be
 * served by GIN trigram indexes instead of full sequential scans.
 */
return new class extends Migration
{
    /**
     * @var array<int,array{table:string,name:string,sql:string}>
     *
     * Each entry: `name` is the index name (used for IF NOT EXISTS),
     * `sql` is the full `CREATE INDEX ...` statement (without "IF NOT EXISTS"
     * — that is added by the runner so PostgreSQL keeps the create idempotent).
     */
    private array $btreeIndexes = [
        // ---- B1 composite + single-column hot path indexes -----------------
        ['table' => 'stock_ledgers',         'name' => 'idx_stock_ledgers_company_txn_date',  'cols' => '("companyId", "transactionDate")'],
        ['table' => 'stock_ledgers',         'name' => 'idx_stock_ledgers_doc_type_id',       'cols' => '("documentType", "documentId")'],
        ['table' => 'stock_reservations',    'name' => 'idx_stock_reservations_stock_status', 'cols' => '("stockId", status)'],
        ['table' => 'stock_reservations',    'name' => 'idx_stock_reservations_expires_at',   'cols' => '("expiresAt")'],
        ['table' => 'payment_receive_infos', 'name' => 'idx_pri_company_recdate',             'cols' => '("companyId", "recDate")'],
        ['table' => 'payment_receive_infos', 'name' => 'idx_pri_chart_recdate',               'cols' => '("chartOfHeadId", "recDate")'],
        ['table' => 'transactions',          'name' => 'idx_transactions_company_voucher',    'cols' => '("companyId", "voucherDate")'],
        ['table' => 'transactions',          'name' => 'idx_transactions_chart_voucher',      'cols' => '("chartOfHeadId", "voucherDate")'],
        ['table' => 'stock_alerts',          'name' => 'idx_stock_alerts_company_type_status','cols' => '("companyId", "alertType", status)'],
        ['table' => 'grn_items',             'name' => 'idx_grn_items_product',               'cols' => '("productId")'],
        ['table' => 'supplier_invoices',     'name' => 'idx_si_company_due_status',           'cols' => '("companyId", "dueDate", status)'],
    ];

    /**
     * Partial indexes — using a WHERE clause to keep them small and
     * laser-focused on the hot "open" subset of rows.
     */
    private array $partialIndexes = [
        [
            'table' => 'goods_receive_notes',
            'name'  => 'idx_grn_open_status',
            'sql'   => "CREATE INDEX IF NOT EXISTS idx_grn_open_status ON goods_receive_notes (status, \"companyId\") WHERE status <> 'completed'",
        ],
    ];

    /**
     * GIN trigram indexes for fuzzy ILIKE search hot paths.
     *
     * Requires the `pg_trgm` extension. On managed PostgreSQL the role
     * needs `CREATE` privileges; if creating the extension fails we skip
     * the trigram indexes silently rather than blowing up the migrator.
     */
    private array $trigramIndexes = [
        ['table' => 'dealers',    'name' => 'idx_dealers_tradename_trgm',   'expr' => '"tradeName" gin_trgm_ops'],
        ['table' => 'dealers',    'name' => 'idx_dealers_tradenamebn_trgm', 'expr' => '"tradeNameBn" gin_trgm_ops'],
        ['table' => 'dealers',    'name' => 'idx_dealers_phone_trgm',       'expr' => 'phone gin_trgm_ops'],
        ['table' => 'products',   'name' => 'idx_products_name_trgm',       'expr' => '"productName" gin_trgm_ops'],
        ['table' => 'products',   'name' => 'idx_products_pid_trgm',        'expr' => '"productId" gin_trgm_ops'],
        ['table' => 'warranties', 'name' => 'idx_warranties_serial_trgm',   'expr' => '"serialNo" gin_trgm_ops'],
        ['table' => 'warranties', 'name' => 'idx_warranties_batch_trgm',    'expr' => '"batchNo" gin_trgm_ops'],
        ['table' => 'warranties', 'name' => 'idx_warranties_assettag_trgm', 'expr' => '"assetTag" gin_trgm_ops'],
    ];

    public function up(): void
    {
        // ---- Standard B-tree composite indexes -----------------------------
        foreach ($this->btreeIndexes as $idx) {
            if (! Schema::hasTable($idx['table'])) {
                continue;
            }
            DB::statement(sprintf(
                'CREATE INDEX IF NOT EXISTS %s ON %s %s',
                $idx['name'],
                $idx['table'],
                $idx['cols']
            ));
        }

        // ---- Partial indexes ----------------------------------------------
        foreach ($this->partialIndexes as $idx) {
            if (! Schema::hasTable($idx['table'])) {
                continue;
            }
            DB::statement($idx['sql']);
        }

        // ---- pg_trgm + GIN trigram indexes --------------------------------
        $trigramOk = false;
        try {
            DB::statement('CREATE EXTENSION IF NOT EXISTS pg_trgm');
            $trigramOk = true;
        } catch (\Throwable $e) {
            // Insufficient privileges — leave trigram indexes off.
            $trigramOk = false;
        }

        if ($trigramOk) {
            foreach ($this->trigramIndexes as $idx) {
                if (! Schema::hasTable($idx['table'])) {
                    continue;
                }
                if (! Schema::hasColumn($idx['table'], trim(explode(' ', $idx['expr'])[0], '"'))) {
                    continue;
                }
                DB::statement(sprintf(
                    'CREATE INDEX IF NOT EXISTS %s ON %s USING GIN (%s)',
                    $idx['name'],
                    $idx['table'],
                    $idx['expr']
                ));
            }
        }
    }

    public function down(): void
    {
        $allIndexNames = array_merge(
            array_column($this->btreeIndexes, 'name'),
            array_column($this->partialIndexes, 'name'),
            array_column($this->trigramIndexes, 'name')
        );

        foreach ($allIndexNames as $name) {
            DB::statement('DROP INDEX IF EXISTS ' . $name);
        }
    }
};
