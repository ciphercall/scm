<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('stock_custody_assignments')) {
            return;
        }

        // Only matches the exact uncorrected state. Anything else is skipped.
        DB::table('stock_custody_assignments')
            ->where('id', 34791)
            ->where('custodyType', 'vehicle')
            ->where('productId', 143)
            ->where('stockId', 119139)
            ->where('assignedQty', 6)
            ->where('returnedQty', 2)
            ->whereNull('deleted_at')
            ->update([
                'assignedQty' => 2,
                'bookValue'   => DB::raw('"unitCost" * 2'),
                'status'      => 'returned',
                'returnedAt'  => DB::raw('COALESCE("returnedAt", now())'),
                'remarks'     => DB::raw("COALESCE(\"remarks\", '') || ' | Reduced 4 by stock adjustment (duplicate serials already issued on MI-261100384)'"),
                'updated_at'  => now(),
            ]);
    }

    public function down(): void
    {
        // Data correction only, not reversible.
    }
};