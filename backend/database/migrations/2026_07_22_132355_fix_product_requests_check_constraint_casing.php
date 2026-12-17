<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Drop both casing variations with explicit double-quotes
        DB::statement('ALTER TABLE "product_requests" DROP CONSTRAINT IF EXISTS "product_requests_requestType_check"');
        DB::statement('ALTER TABLE "product_requests" DROP CONSTRAINT IF EXISTS "product_requests_requesttype_check"');

        // Re-add the constraint with all required values
        DB::statement("
            ALTER TABLE \"product_requests\"
            ADD CONSTRAINT \"product_requests_requestType_check\"
            CHECK (\"requestType\" IN (
                'consumption',
                'production',
                'repair',
                'capex',
                'maintenance',
                'vehicle_maintenance',
                'transport',
                'project',
                'other'
            ))
        ");
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE "product_requests" DROP CONSTRAINT IF EXISTS "product_requests_requestType_check"');
    }
};