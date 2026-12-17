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
        Schema::create('payable_schedules', function (Blueprint $table) {
            $table->id();
            $table->foreignId('invoiceId')->constrained('supplier_invoices');
            $table->foreignId('companyId')->constrained('companies');
            $table->foreignId('vendorId')->constrained('vendors');
            $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
            $table->foreignId('ruleId')->nullable()->constrained('payment_date_rules');

            $table->date('baseDate');
            $table->date('calculatedDueDate');
            $table->date('plannedPaymentDate')->nullable();
            $table->integer('termDays')->default(0);
            $table->integer('extraDays')->default(0);

            $table->enum('status', ['draft', 'calculated', 'approved', 'blocked', 'paid', 'cancelled'])->default('draft');
            $table->json('calculationMeta')->nullable();
            $table->text('remarks')->nullable();

            $table->foreignId('calculatedBy')->nullable()->constrained('users');
            $table->timestamp('calculatedAt')->nullable();
            $table->timestamps();

            $table->unique('invoiceId');
        });

    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('payable_schedules');
    }
};
