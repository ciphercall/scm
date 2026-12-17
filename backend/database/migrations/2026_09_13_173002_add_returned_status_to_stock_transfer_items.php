<?php
// database/migrations/2026_09_13_000000_add_returned_status_to_stock_transfer_items.php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("
            DO $$
            DECLARE
                con_name text;
            BEGIN
                SELECT conname INTO con_name
                FROM pg_constraint
                WHERE conrelid = 'stock_transfer_items'::regclass
                  AND contype = 'c'
                  AND pg_get_constraintdef(oid) ILIKE '%status%';

                IF con_name IS NOT NULL THEN
                    EXECUTE format('ALTER TABLE stock_transfer_items DROP CONSTRAINT %I', con_name);
                END IF;
            END $$;
        ");

        DB::statement("
            ALTER TABLE stock_transfer_items
            ADD CONSTRAINT stock_transfer_items_status_check
            CHECK (status IN ('pending','dispatched','in_transit','received','short_received','returned','cancelled'))
        ");
    }

    public function down(): void
    {
        DB::statement("ALTER TABLE stock_transfer_items DROP CONSTRAINT IF EXISTS stock_transfer_items_status_check");
        DB::statement("
            ALTER TABLE stock_transfer_items
            ADD CONSTRAINT stock_transfer_items_status_check
            CHECK (status IN ('pending','dispatched','in_transit','received','short_received','cancelled'))
        ");
    }
};