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
        if (Schema::hasTable('invoice_payment_priorities')) {
            return;
        }

        Schema::create('invoice_payment_priorities', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoiceId')->constrained('supplier_invoices');
            $table->foreignId('scheduleId')->nullable()->constrained('payable_schedules');
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('vendorId')->constrained('vendors');

            $table->integer('manualPriority')->nullable(); // 1 = highest
            $table->boolean('isPinned')->default(false);
            $table->string('prioritySource')->default('manual');
            $table->text('reason')->nullable();

            $table->date('effectiveFrom')->nullable();
            $table->date('effectiveTo')->nullable();
            $table->boolean('isActive')->default(true);

            $table->foreignId('setBy')->nullable()->constrained('users');
            $table->timestamp('setAt')->nullable();
            $table->timestamps();

            $table->index(['companyId', 'vendorId', 'isActive']);
        });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('invoice_payment_priorities');
    }
};
