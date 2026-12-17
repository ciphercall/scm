<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('qc_inspections', function (Blueprint $table) {
            $table->foreignId('poId')->nullable()->after('inspectionNo')->constrained('purchase_orders');
            $table->foreignId('poItemId')->nullable()->after('poId')->constrained('purchase_order_items');
        });

        Schema::table('qc_inspections', function (Blueprint $table) {
            $table->dropForeign(['grnId']);
            $table->dropForeign(['grnItemId']);
        });

        DB::statement('ALTER TABLE qc_inspections ALTER COLUMN "grnId" DROP NOT NULL');
        DB::statement('ALTER TABLE qc_inspections ALTER COLUMN "grnItemId" DROP NOT NULL');

        Schema::table('qc_inspections', function (Blueprint $table) {
            $table->foreign('grnId')->references('id')->on('goods_receive_notes');
            $table->foreign('grnItemId')->references('id')->on('grn_items');
            $table->index(['poId', 'status']);
            $table->index(['poItemId', 'status']);
        });
    }

    public function down(): void
    {
        Schema::table('qc_inspections', function (Blueprint $table) {
            $table->dropIndex(['poId', 'status']);
            $table->dropIndex(['poItemId', 'status']);
            $table->dropConstrainedForeignId('poItemId');
            $table->dropConstrainedForeignId('poId');
            $table->dropForeign(['grnId']);
            $table->dropForeign(['grnItemId']);
        });

        DB::statement('ALTER TABLE qc_inspections ALTER COLUMN "grnId" SET NOT NULL');
        DB::statement('ALTER TABLE qc_inspections ALTER COLUMN "grnItemId" SET NOT NULL');

        Schema::table('qc_inspections', function (Blueprint $table) {
            $table->foreign('grnId')->references('id')->on('goods_receive_notes');
            $table->foreign('grnItemId')->references('id')->on('grn_items');
        });
    }
};

