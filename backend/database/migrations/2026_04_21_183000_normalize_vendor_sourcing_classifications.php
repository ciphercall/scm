<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('vendors')) {
            return;
        }

        DB::statement(<<<'SQL'
            UPDATE vendors
            SET "vendor_category" = CASE
                WHEN LOWER(COALESCE("vendor_category", '')) IN ('local', 'fixed') THEN LOWER("vendor_category")
                WHEN COALESCE("phone", '') <> ''
                    AND COALESCE("email", '') <> ''
                    AND COALESCE("tin_no", '') <> ''
                    AND COALESCE("trade_license_no", '') <> ''
                THEN 'fixed'
                ELSE 'local'
            END
        SQL);

        DB::statement(<<<'SQL'
            UPDATE vendors AS v
            SET "vendor_type" = CASE
                WHEN LOWER(COALESCE(v."vendor_type", '')) IN ('manufacturer', 'reseller') THEN LOWER(v."vendor_type")
                WHEN EXISTS (
                    SELECT 1
                    FROM vendor_category_capabilities AS capability
                    WHERE capability.vendor_id = v.id
                        AND LOWER(COALESCE(capability.vendor_group, '')) = 'manufacturer'
                ) THEN 'manufacturer'
                ELSE 'reseller'
            END
        SQL);

        if (Schema::hasTable('vendor_category_capabilities')) {
            DB::statement(<<<'SQL'
                UPDATE vendor_category_capabilities
                SET vendor_group = CASE
                    WHEN LOWER(COALESCE(vendor_group, '')) = 'manufacturer' THEN 'manufacturer'
                    ELSE 'reseller'
                END
                WHERE vendor_group IS NOT NULL
            SQL);
        }
    }

    public function down(): void
    {
        // This migration normalizes legacy data into the active SCM sourcing contract.
        // The old values cannot be reconstructed safely.
    }
};