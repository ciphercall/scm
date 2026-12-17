<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('product_request_items')) {
            return;
        }

        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'mysql') {
            DB::statement("ALTER TABLE product_request_items MODIFY COLUMN status ENUM(
                'pending',
                'approved',
                'partially_issued',
                'issued',
                'rejected',
                'cancelled',
                'partial_purchase',
                'partial_transfer',
                'transfer'
            ) NOT NULL DEFAULT 'pending'");
        } elseif ($driver === 'pgsql') {
            DB::statement('ALTER TABLE product_request_items DROP CONSTRAINT IF EXISTS product_request_items_status_check');
            DB::statement("ALTER TABLE product_request_items ADD CONSTRAINT product_request_items_status_check CHECK (status::text = ANY (ARRAY[
                'pending'::text,
                'approved'::text,
                'partially_issued'::text,
                'issued'::text,
                'rejected'::text,
                'cancelled'::text,
                'partial_purchase'::text,
                'partial_transfer'::text,
                'transfer'::text
            ]))");
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('product_request_items')) {
            return;
        }

        $driver = Schema::getConnection()->getDriverName();

        if ($driver === 'mysql') {
            DB::table('product_request_items')->where('status', 'transfer')->update(['status' => 'approved']);
            DB::statement("ALTER TABLE product_request_items MODIFY COLUMN status ENUM(
                'pending',
                'approved',
                'partially_issued',
                'issued',
                'rejected',
                'cancelled',
                'partial_purchase',
                'partial_transfer'
            ) NOT NULL DEFAULT 'pending'");
        } elseif ($driver === 'pgsql') {
            DB::table('product_request_items')->where('status', 'transfer')->update(['status' => 'approved']);
            DB::statement('ALTER TABLE product_request_items DROP CONSTRAINT IF EXISTS product_request_items_status_check');
            DB::statement("ALTER TABLE product_request_items ADD CONSTRAINT product_request_items_status_check CHECK (status::text = ANY (ARRAY[
                'pending'::text,
                'approved'::text,
                'partially_issued'::text,
                'issued'::text,
                'rejected'::text,
                'cancelled'::text,
                'partial_purchase'::text,
                'partial_transfer'::text
            ]))");
        }
    }
};
