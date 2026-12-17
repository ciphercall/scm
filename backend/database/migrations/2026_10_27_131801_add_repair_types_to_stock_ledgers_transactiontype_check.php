<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private array $existing = [
        'receive', 'issue', 'transfer_in', 'transfer_out', 'transfer_return_in',
        'return_in', 'return_out', 'return_out_reversal',
        'adjustment_in', 'adjustment_out', 'production_in', 'production_out',
        'wastage', 'wastage_reversal', 'opening', 'disposal',
        'reserved', 'unreserved', 'grn_adjust_in', 'qc_failed_in',
        'vendor_return_replacement_in', 'quarantine_in', 'quarantine_out',
        'recheck_in', 'recheck_out',
        'issue_used_in', 'issue_reversal_in', 'issue_reversal_out',
        'custody_in', 'custody_out',
    ];

    private array $added = ['repair_in', 'repair_out', 'stock_in'];

    public function up(): void
    {
        $this->applyConstraint(array_merge($this->existing, $this->added));
    }

    public function down(): void
    {
        // Rows using the new types would violate the old constraint, so remove them first
        // (or comment this out if you'd rather keep the rows and fail loudly).
        DB::table('stock_ledgers')->whereIn('transactionType', $this->added)->delete();

        $this->applyConstraint($this->existing);
    }

    private function applyConstraint(array $types): void
    {
        $list = implode(', ', array_map(fn ($t) => "'" . $t . "'", $types));

        DB::statement('ALTER TABLE stock_ledgers DROP CONSTRAINT IF EXISTS stock_ledgers_transactiontype_check');
        DB::statement(
            "ALTER TABLE stock_ledgers ADD CONSTRAINT stock_ledgers_transactiontype_check
             CHECK (\"transactionType\" IN ({$list}))"
        );
    }
};