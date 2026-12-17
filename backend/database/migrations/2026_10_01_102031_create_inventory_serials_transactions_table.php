<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('inventory_serials_transactions', function (Blueprint $table) {
            $table->id();

            /*
            |--------------------------------------------------------------------------
            | Serial
            |--------------------------------------------------------------------------
            */
            $table->unsignedBigInteger('companyId')->index();

            $table->foreignId('serialId')
                ->constrained('inventory_serials')
                ->restrictOnDelete();

            $table->unsignedBigInteger('productId')->index();

            /*
            |--------------------------------------------------------------------------
            | Transaction / Event
            |--------------------------------------------------------------------------
            | qc_received, qc_passed, qc_rejected, grn_received, stock_in, transfer_out, transfer_receive,
            | issue, return, warranty_claim, warranty_sent, warranty_received, repair_sent, repair_received,
            | adjustment, damaged, lost, disposed
            */
            $table->string('transactionType', 40)->index();

            /*
            |--------------------------------------------------------------------------
            | Source document reference
            |--------------------------------------------------------------------------
            | qc, grn, stock_transfer, stock_receive, material_issue, material_return,
            | warranty_claim, repair, manual
            */
            $table->string('referenceType', 50)->index();
            $table->unsignedBigInteger('referenceId')->index();
            /*
            |--------------------------------------------------------------------------
            | Movement
            |--------------------------------------------------------------------------
            */
            $table->unsignedBigInteger('fromSectorId')->nullable()->index();
            $table->unsignedBigInteger('toSectorId')->nullable()->index();
            $table->unsignedBigInteger('fromStockId')->nullable()->index();
            $table->unsignedBigInteger('toStockId')->nullable()->index();

            /*
            |--------------------------------------------------------------------------
            | Transaction information
            |--------------------------------------------------------------------------
            */
            $table->dateTime('transactionDate')->index();
            $table->string('status', 30)->default('completed')->index();
            $table->text('remarks')->nullable();

            /*
            |--------------------------------------------------------------------------
            | Audit
            |--------------------------------------------------------------------------
            */
            $table->unsignedBigInteger('created_by')->nullable()->index();
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->dateTime('approved_at')->nullable();

            $table->timestamps();

            /*
            |--------------------------------------------------------------------------
            | Important indexes
            |--------------------------------------------------------------------------
            */
            $table->index(['serialId', 'transactionDate'], 'idx_serial_transaction_history');
            $table->index(['referenceType', 'referenceId'], 'idx_serial_transaction_reference');
            $table->index(['companyId', 'transactionType', 'transactionDate'], 'idx_serial_transaction_company_type_date');
            $table->index(['companyId', 'productId', 'transactionDate'], 'idx_serial_transaction_product');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('inventory_serials_transactions');
    }
};
