<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stocks', function (Blueprint $table) {
            $table->string('stockCondition', 20)->default('good')->after('status');
            $table->string('stockPool', 30)->default('available')->after('stockCondition');
            $table->date('acquiredAt')->nullable()->after('stockPool');
            $table->decimal('originalUnitCost', 15, 2)->nullable()->after('acquiredAt');
            $table->decimal('bookValue', 15, 2)->nullable()->after('originalUnitCost');
            $table->timestamp('lastDepreciationAppliedAt')->nullable()->after('bookValue');
        });

        DB::table('stocks')->update(['stockCondition' => 'good', 'stockPool' => 'available']);
        DB::table('stocks')->where('status', 'quarantine')->update(['stockPool' => 'quarantine']);

        DB::statement("
            UPDATE stocks
            SET \"originalUnitCost\" = \"unitCost\",
                \"bookValue\" = \"totalValue\",
                \"acquiredAt\" = COALESCE(\"acquiredAt\", created_at::date)
            WHERE \"originalUnitCost\" IS NULL
        ");

        Schema::table('stocks', function (Blueprint $table) {
            $table->dropUnique('unique_stock_location');
        });

        Schema::table('stocks', function (Blueprint $table) {
            $table->unique(
                ['productId', 'sectorId', 'batchNo', 'lotNo', 'stockCondition', 'stockPool'],
                'unique_stock_location_pool'
            );
            $table->index(['stockPool', 'stockCondition']);
        });
    }

    public function down(): void
    {
        Schema::table('stocks', function (Blueprint $table) {
            $table->dropUnique('unique_stock_location_pool');
            $table->dropIndex(['stockPool', 'stockCondition']);
        });

        Schema::table('stocks', function (Blueprint $table) {
            $table->unique(['productId', 'sectorId', 'batchNo', 'lotNo'], 'unique_stock_location');
        });

        Schema::table('stocks', function (Blueprint $table) {
            $table->dropColumn([
                'stockCondition',
                'stockPool',
                'acquiredAt',
                'originalUnitCost',
                'bookValue',
                'lastDepreciationAppliedAt',
            ]);
        });
    }
};
