<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * scrap_sales.status is guarded by a CHECK constraint (draft, confirmed, delivered, paid, cancelled).
 * "Cancel & return to source stock" ends a sale as "returned", so allow that value.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE scrap_sales DROP CONSTRAINT IF EXISTS scrap_sales_status_check');
        DB::statement(
            "ALTER TABLE scrap_sales ADD CONSTRAINT scrap_sales_status_check "
            . "CHECK (status::text = ANY (ARRAY['draft','confirmed','delivered','paid','cancelled','returned']::text[]))"
        );
    }

    public function down(): void
    {
        DB::table('scrap_sales')->where('status', 'returned')->update(['status' => 'cancelled']);

        DB::statement('ALTER TABLE scrap_sales DROP CONSTRAINT IF EXISTS scrap_sales_status_check');
        DB::statement(
            "ALTER TABLE scrap_sales ADD CONSTRAINT scrap_sales_status_check "
            . "CHECK (status::text = ANY (ARRAY['draft','confirmed','delivered','paid','cancelled']::text[]))"
        );
    }
};
