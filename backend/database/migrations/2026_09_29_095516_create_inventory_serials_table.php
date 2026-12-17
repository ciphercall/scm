<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_serials', function (Blueprint $table) {
            $table->id();

            // Ownership
            $table->unsignedBigInteger('companyId')->index();

            // Serial belongs permanently to this product
            $table->foreignId('productId')
                ->constrained('products')
                ->restrictOnDelete();

            // Original information
            $table->unsignedBigInteger('vendorId')->nullable()->index();
            $table->string('batchId', 64)->nullable()->index(); // QC batch number, e.g. B265902-00001

            // Identity
            $table->string('serial_no', 128);
            $table->string('barcode_no', 128)->nullable();

            // Current position/state only (history lives in inventory_serials_transactions)
            $table->unsignedBigInteger('sectorId')->nullable()->index();
            $table->unsignedBigInteger('stockId')->nullable()->index();


            // Warranty
            $table->date('purchase_date')->nullable();
            $table->date('activation_date')->nullable();
            $table->unsignedSmallInteger('warranty_months')->nullable();
            $table->date('expiry_date')->nullable()->index();

            // Source
            $table->boolean('isSoftGen')->default(false);

            // Current status
            $table->string('status', 30)
                ->default('in_stock')
                ->index();

            $table->unsignedBigInteger('created_by')->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();

            $table->timestamps();
            $table->softDeletes();

            /*
            |--------------------------------------------------------------------------
            | Constraints / Indexes
            |--------------------------------------------------------------------------
            */

            // Recommended for multi-company ERP
            $table->unique(['companyId', 'serial_no'], 'uq_inventory_serial_company');
            $table->unique(['companyId', 'barcode_no'], 'uq_inventory_barcode_company');

            $table->index(['companyId', 'productId', 'sectorId', 'status'], 'idx_inventory_serial_current');
            $table->index(['companyId', 'stockId', 'status'], 'idx_inventory_serial_stock');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_serials');
    }
};
