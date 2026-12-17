<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const OLD_TYPES = [
        'receive', 'issue', 'transfer_in', 'transfer_out',
        'return_in', 'return_out', 'return_out_reversal',
        'adjustment_in', 'adjustment_out',
        'production_in', 'production_out',
        'wastage', 'wastage_reversal',
        'opening', 'disposal', 'reserved', 'unreserved',
        'grn_adjust_in', 'qc_failed_in', 'vendor_return_replacement_in',
    ];

    private const NEW_TYPES = [
        'quarantine_in', 'quarantine_out',
    ];

    public function up(): void
    {
        DB::statement('ALTER TABLE stock_ledgers DROP CONSTRAINT stock_ledgers_transactiontype_check');

        $allTypes = array_merge(self::OLD_TYPES, self::NEW_TYPES);
        $list = collect($allTypes)->map(fn ($t) => "'{$t}'")->implode(', ');

        DB::statement(
            'ALTER TABLE stock_ledgers ADD CONSTRAINT stock_ledgers_transactiontype_check '
            . "CHECK (\"transactionType\" = ANY (ARRAY[{$list}]::text[]))"
        );
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE stock_ledgers DROP CONSTRAINT stock_ledgers_transactiontype_check');

        $list = collect(self::OLD_TYPES)->map(fn ($t) => "'{$t}'")->implode(', ');

        DB::statement(
            'ALTER TABLE stock_ledgers ADD CONSTRAINT stock_ledgers_transactiontype_check '
            . "CHECK (\"transactionType\" = ANY (ARRAY[{$list}]::text[]))"
        );
    }
};