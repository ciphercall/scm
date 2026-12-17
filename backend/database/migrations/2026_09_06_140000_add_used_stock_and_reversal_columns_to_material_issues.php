<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('material_issue_items', function (Blueprint $table) {
            $table->foreignId('usedStockId')
                ->nullable()
                ->constrained('stocks')
                ->nullOnDelete()
                ->after('stockId');

            $table->decimal('reversedQty', 15, 4)->default(0)->after('returnedQty');
            $table->timestamp('reversedAt')->nullable()->after('reversedQty');
            $table->foreignId('reversedBy')->nullable()->index()->after('reversedAt');

            $table->index(['usedStockId', 'status']);
        });

        Schema::table('material_issues', function (Blueprint $table) {
            $table->timestamp('reversedAt')->nullable()->after('issuedAt');
            $table->foreignId('reversedBy')->nullable()->index()->after('reversedAt');
            $table->string('reversalReason')->nullable()->after('reversedBy');
        });
    }

    public function down(): void
    {
        Schema::table('material_issue_items', function (Blueprint $table) {
            $table->dropIndex(['usedStockId', 'status']);
            $table->dropForeign(['usedStockId']);
            $table->dropColumn('usedStockId');
            $table->dropColumn('reversedQty');
            $table->dropColumn('reversedAt');
            $table->dropIndex(['reversedBy']);
            $table->dropColumn('reversedBy');
        });

        Schema::table('material_issues', function (Blueprint $table) {
            $table->dropColumn('reversedAt');
            $table->dropIndex(['reversedBy']);
            $table->dropColumn('reversedBy');
            $table->dropColumn('reversalReason');
        });
    }
};
