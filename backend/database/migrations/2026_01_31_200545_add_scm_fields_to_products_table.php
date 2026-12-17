<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->string('brand')->nullable()->after('productName');
            $table->string('variant')->nullable()->after('brand');
            $table->string('barcode')->nullable()->after('productId');
            $table->string('defaultBatchNo')->nullable()->after('batchNo');
            $table->boolean('hasBatchTracking')->default(false)->after('defaultBatchNo');
            $table->boolean('hasExpiryTracking')->default(false)->after('hasBatchTracking');
            $table->boolean('hasSerialTracking')->default(false)->after('hasExpiryTracking');
            $table->integer('shelfLifeDays')->nullable()->after('hasSerialTracking');
            $table->integer('reorderLevel')->default(0)->after('minStock');
            $table->integer('minQuantity')->default(0)->after('reorderLevel');
            $table->integer('maxQuantity')->default(0)->after('minQuantity');
            $table->integer('safetyStock')->default(0)->after('maxQuantity');
            $table->integer('leadTimeDays')->default(0)->after('safetyStock');
            $table->boolean('qcRequired')->default(false)->after('leadTimeDays');
            $table->json('qcParameters')->nullable()->after('qcRequired');
            $table->enum('qcSamplingMethod', ['full', 'random', 'aql', 'skip_lot'])->nullable()->after('qcParameters');
            $table->string('storageCondition')->nullable()->after('qcSamplingMethod');
            $table->decimal('storageTemp', 5, 2)->nullable()->after('storageCondition');
            $table->string('handlingInstructions')->nullable()->after('storageTemp');
            $table->integer('warrantyMonths')->default(0)->after('warranty');
            $table->json('warrantyPolicy')->nullable()->after('warrantyMonths');
            $table->boolean('hasWarranty')->default(false)->after('warrantyPolicy');
            $table->decimal('weight', 10, 3)->nullable()->after('hasWarranty');
            $table->string('weightUnit')->default('kg')->after('weight');
            $table->decimal('length', 10, 2)->nullable()->after('weightUnit');
            $table->decimal('width', 10, 2)->nullable()->after('length');
            $table->decimal('height', 10, 2)->nullable()->after('width');
            $table->string('dimensionUnit')->default('cm')->after('height');
            $table->enum('costingMethod', ['fifo', 'lifo', 'average', 'specific'])->default('average')->after('dimensionUnit');
            $table->decimal('lastPurchasePrice', 15, 2)->default(0)->after('costingMethod');
            $table->decimal('averagePurchasePrice', 15, 2)->default(0)->after('lastPurchasePrice');
            $table->enum('abcClass', ['A', 'B', 'C'])->nullable()->after('averagePurchasePrice');
            $table->boolean('isConsumable')->default(false)->after('abcClass');
            $table->boolean('isAsset')->default(false)->after('isConsumable');
            $table->boolean('isService')->default(false)->after('isAsset');
            $table->foreignId('preferredVendorId')->nullable()->constrained('dealers')->nullOnDelete()->after('isService');

            $table->index('barcode');
            $table->index('brand');
            $table->index('abcClass');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropForeign(['preferredVendorId']);
            $table->dropIndex(['barcode']);
            $table->dropIndex(['brand']);
            $table->dropIndex(['abcClass']);
            $table->dropColumn([
                'brand',
                'variant',
                'barcode',
                'defaultBatchNo',
                'hasBatchTracking',
                'hasExpiryTracking',
                'hasSerialTracking',
                'shelfLifeDays',
                'reorderLevel',
                'minQuantity',
                'maxQuantity',
                'safetyStock',
                'leadTimeDays',
                'qcRequired',
                'qcParameters',
                'qcSamplingMethod',
                'storageCondition',
                'storageTemp',
                'handlingInstructions',
                'warrantyMonths',
                'warrantyPolicy',
                'hasWarranty',
                'weight',
                'weightUnit',
                'length',
                'width',
                'height',
                'dimensionUnit',
                'costingMethod',
                'lastPurchasePrice',
                'averagePurchasePrice',
                'abcClass',
                'isConsumable',
                'isAsset',
                'isService',
                'preferredVendorId',
            ]);
        });
    }
};
