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
        Schema::table('supplier_invoices', function (Blueprint $table) {
            $table->decimal('deliveryExpense', 14, 2)->default(0)->after('otherCharges');
            $table->decimal('additionalExpense', 14, 2)->default(0)->after('deliveryExpense');
            $table->string('additionalExpenseReason')->nullable()->after('additionalExpense');
            $table->decimal('poDiscountPercent', 5, 2)->nullable()->default(0)->after('additionalExpenseReason');
            $table->decimal('poDiscountAmount', 14, 2)->nullable()->default(0)->after('poDiscountPercent');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('supplier_invoices', function (Blueprint $table) {
            $table->dropColumn([
                'deliveryExpense',
                'additionalExpense',
                'additionalExpenseReason',
                'poDiscountPercent',
                'poDiscountAmount',
            ]);
        });
    }
};
