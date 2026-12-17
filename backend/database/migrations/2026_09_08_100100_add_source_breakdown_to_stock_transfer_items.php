<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stock_transfer_items', function (Blueprint $table) {
            if (!Schema::hasColumn('stock_transfer_items', 'requestedStockCondition')) {
                $table->string('requestedStockCondition', 20)->nullable()->after('lotNo');
            }
            if (!Schema::hasColumn('stock_transfer_items', 'sourceBreakdown')) {
                $table->jsonb('sourceBreakdown')->nullable()->after('requestedStockCondition');
            }
        });
    }

    public function down(): void
    {
        Schema::table('stock_transfer_items', function (Blueprint $table) {
            $table->dropColumn(['requestedStockCondition', 'sourceBreakdown']);
        });
    }
};
