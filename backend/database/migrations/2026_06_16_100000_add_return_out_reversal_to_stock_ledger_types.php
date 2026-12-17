<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement(<<<'SQL'
DO $$
DECLARE
    constraint_name text;
BEGIN
    FOR constraint_name IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'stock_ledgers'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%transactionType%'
    LOOP
        EXECUTE format('ALTER TABLE stock_ledgers DROP CONSTRAINT %I', constraint_name);
    END LOOP;
END $$;
SQL);

        DB::statement('ALTER TABLE stock_ledgers ALTER COLUMN "transactionType" TYPE text');
        DB::statement(<<<'SQL'
ALTER TABLE stock_ledgers
ADD CONSTRAINT stock_ledgers_transactionType_check
CHECK (
    "transactionType" IN (
        'receive',
        'issue',
        'transfer_in',
        'transfer_out',
        'return_in',
        'return_out',
        'return_out_reversal',
        'adjustment_in',
        'adjustment_out',
        'production_in',
        'production_out',
        'wastage',
        'wastage_reversal',
        'opening',
        'disposal',
        'reserved',
        'unreserved',
        'grn_adjust_in',
        'qc_failed_in',
        'vendor_return_replacement_in'
    )
)
SQL);
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE stock_ledgers DROP CONSTRAINT IF EXISTS stock_ledgers_transactionType_check');
        DB::statement(<<<'SQL'
ALTER TABLE stock_ledgers
ADD CONSTRAINT stock_ledgers_transactionType_check
CHECK (
    "transactionType" IN (
        'receive',
        'issue',
        'transfer_in',
        'transfer_out',
        'return_in',
        'return_out',
        'adjustment_in',
        'adjustment_out',
        'production_in',
        'production_out',
        'wastage',
        'wastage_reversal',
        'opening',
        'disposal',
        'reserved',
        'unreserved',
        'grn_adjust_in',
        'qc_failed_in',
        'vendor_return_replacement_in'
    )
)
SQL);
    }
};
