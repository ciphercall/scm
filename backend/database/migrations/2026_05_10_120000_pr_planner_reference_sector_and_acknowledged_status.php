<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('company_main_inventory_sectors', function (Blueprint $table) {
            $table->dropUnique('company_main_inventory_single_per_company');
        });

        Schema::table('purchase_requisitions', function (Blueprint $table) {
            $table->json('productRequestReferences')->nullable()->after('linkedRequestsCount');
        });

        DB::statement('ALTER TABLE "product_requests" DROP CONSTRAINT IF EXISTS "product_requests_status_check"');
        DB::statement("ALTER TABLE \"product_requests\" ADD CONSTRAINT \"product_requests_status_check\" CHECK (\"status\" IN (
            'draft',
            'submitted',
            'pending_sector_approval',
            'pending_procurement_approval',
            'pending_finance_approval',
            'approved',
            'acknowledged',
            'partially_fulfilled',
            'fulfilled',
            'rejected',
            'cancelled'
        ))");
    }

    public function down(): void
    {
        DB::table('product_requests')->where('status', 'acknowledged')->update(['status' => 'approved']);

        DB::statement('ALTER TABLE "product_requests" DROP CONSTRAINT IF EXISTS "product_requests_status_check"');
        DB::statement("ALTER TABLE \"product_requests\" ADD CONSTRAINT \"product_requests_status_check\" CHECK (\"status\" IN (
            'draft',
            'submitted',
            'pending_sector_approval',
            'pending_procurement_approval',
            'pending_finance_approval',
            'approved',
            'partially_fulfilled',
            'fulfilled',
            'rejected',
            'cancelled'
        ))");

        Schema::table('purchase_requisitions', function (Blueprint $table) {
            $table->dropColumn('productRequestReferences');
        });

        // Before re-applying single-main unique: keep one mapping per company (lowest id).
        $companyIds = DB::table('company_main_inventory_sectors')
            ->select('companyId')
            ->groupBy('companyId')
            ->havingRaw('COUNT(*) > 1')
            ->pluck('companyId');

        foreach ($companyIds as $companyId) {
            $keepId = DB::table('company_main_inventory_sectors')
                ->where('companyId', $companyId)
                ->orderBy('id')
                ->value('id');

            if ($keepId) {
                DB::table('company_main_inventory_sectors')
                    ->where('companyId', $companyId)
                    ->where('id', '!=', $keepId)
                    ->delete();
            }
        }

        Schema::table('company_main_inventory_sectors', function (Blueprint $table) {
            $table->unique('companyId', 'company_main_inventory_single_per_company');
        });
    }
};
