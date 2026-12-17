<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE "product_requests" DROP CONSTRAINT IF EXISTS "product_requests_status_check"');
        DB::statement("ALTER TABLE \"product_requests\" ADD CONSTRAINT \"product_requests_status_check\" CHECK (\"status\" IN (
            'draft',
            'submitted',
            'pending_sector_approval',
            'pending_procurement_approval',
            'pending_finance_approval',
            'approved',
            'acknowledged',
            'transfer',
            'partially_fulfilled',
            'fulfilled',
            'rejected',
            'cancelled'
        ))");

        // Backfill: linked product requests still marked acknowledged after planner full-transfer.
        $requestIds = DB::table('product_request_items as pri')
            ->join('purchase_requisition_items as pri_item', 'pri_item.id', '=', 'pri.prItemId')
            ->join('purchase_requisitions as pr', 'pr.id', '=', 'pri_item.prId')
            ->where('pr.status', 'transfer')
            ->whereNull('pr.deleted_at')
            ->distinct()
            ->pluck('pri.requestId');

        if ($requestIds->isNotEmpty()) {
            DB::table('product_requests')
                ->whereIn('id', $requestIds->all())
                ->whereIn('status', ['acknowledged', 'approved'])
                ->update([
                    'status' => 'transfer',
                    'isLinkedToPr' => true,
                    'updated_at' => now(),
                ]);

            DB::table('product_request_items')
                ->whereIn('requestId', $requestIds->all())
                ->whereNotNull('prItemId')
                ->where(function ($query) {
                    $query->whereNull('fulfillmentSource')
                        ->orWhere('fulfillmentSource', 'pending');
                })
                ->update([
                    'fulfillmentSource' => 'stock',
                    'updated_at' => now(),
                ]);
        }
    }

    public function down(): void
    {
        DB::table('product_requests')
            ->where('status', 'transfer')
            ->update(['status' => 'acknowledged']);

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
};
