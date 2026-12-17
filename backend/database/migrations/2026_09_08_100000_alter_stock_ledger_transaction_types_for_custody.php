<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE stock_ledgers DROP CONSTRAINT IF EXISTS "stock_ledgers_transactiontype_check"');

            DB::statement(<<<'SQL'
                ALTER TABLE stock_ledgers
                ADD CONSTRAINT "stock_ledgers_transactiontype_check"
                CHECK ("transactionType" = ANY (ARRAY[
                    'receive'::text, 'issue'::text, 'transfer_in'::text, 'transfer_out'::text,
                    'return_in'::text, 'return_out'::text, 'return_out_reversal'::text,
                    'adjustment_in'::text, 'adjustment_out'::text, 'production_in'::text,
                    'production_out'::text, 'wastage'::text, 'wastage_reversal'::text,
                    'opening'::text, 'disposal'::text, 'reserved'::text, 'unreserved'::text,
                    'grn_adjust_in'::text, 'qc_failed_in'::text, 'vendor_return_replacement_in'::text,
                    'quarantine_in'::text, 'quarantine_out'::text,
                    'issue_used_in'::text, 'issue_reversal_in'::text, 'issue_reversal_out'::text,
                    'custody_in'::text, 'custody_out'::text
                ]))
            SQL);
        } else {
            // MySQL / generic: transactionType is already a string, no action needed.
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            DB::statement('ALTER TABLE stock_ledgers DROP CONSTRAINT IF EXISTS "stock_ledgers_transactiontype_check"');

            DB::statement(<<<'SQL'
                ALTER TABLE stock_ledgers
                ADD CONSTRAINT "stock_ledgers_transactiontype_check"
                CHECK ("transactionType" = ANY (ARRAY[
                    'receive'::text, 'issue'::text, 'transfer_in'::text, 'transfer_out'::text,
                    'return_in'::text, 'return_out'::text, 'return_out_reversal'::text,
                    'adjustment_in'::text, 'adjustment_out'::text, 'production_in'::text,
                    'production_out'::text, 'wastage'::text, 'wastage_reversal'::text,
                    'opening'::text, 'disposal'::text, 'reserved'::text, 'unreserved'::text,
                    'grn_adjust_in'::text, 'qc_failed_in'::text, 'vendor_return_replacement_in'::text,
                    'quarantine_in'::text, 'quarantine_out'::text,
                    'issue_used_in'::text, 'issue_reversal_in'::text, 'issue_reversal_out'::text
                ]))
            SQL);
        }
    }
};
