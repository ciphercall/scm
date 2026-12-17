<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // goods_receive_notes
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            $table->string('unloadBy')->nullable()->after('receivingRemarks');
            $table->bigInteger('unloadById')->nullable()->after('unloadBy');
            $table->double('unloadBill', 15, 2)->default(0)->after('unloadById');
        });

        // grn_items
        Schema::table('grn_items', function (Blueprint $table) {
            $table->bigInteger('weightScaleId')->nullable()->after('productId');
        });

        // qc_inspection_details
        Schema::table('qc_inspection_details', function (Blueprint $table) {
            $table->decimal('moisture', 10, 2)->nullable()->after('remarks');
            $table->string('image')->nullable()->after('moisture');
            $table->string('deductionType')->nullable()->after('image');
            $table->decimal('deductionQtyFlat', 15, 4)->nullable()->after('deductionType');
            $table->decimal('deductionQtyPercentage', 8, 2)->nullable()->after('deductionQtyFlat');
        });

        // products
        Schema::table('products', function (Blueprint $table) {
            $table->boolean('isRawMaterial')->default(false)->after('status');
            $table->boolean('isScaleable')->default(false)->after('isRawMaterial');
        });
    }

    public function down(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            $table->dropColumn([
                'unloadBy',
                'unloadById',
                'unloadBill',
            ]);
        });

        Schema::table('grn_items', function (Blueprint $table) {
            $table->dropColumn('weightScaleId');
        });

        Schema::table('qc_inspection_details', function (Blueprint $table) {
            $table->dropColumn([
                'moisture',
                'image',
                'deductionType',
                'deductionQtyFlat',
                'deductionQtyPercentage',
            ]);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn([
                'isRawMaterial',
                'isScaleable',
            ]);
        });
    }
};