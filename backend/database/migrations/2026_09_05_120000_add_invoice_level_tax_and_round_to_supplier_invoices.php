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
            // Invoice-level tax rate and round adjustment applied once to the
            // total of line items. NULL keeps legacy per-line tax/round math.
            $table->decimal('taxRate', 8, 4)->nullable()->after('taxAmount');
            $table->decimal('roundAmount', 15, 2)->nullable()->after('discountAmount');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('supplier_invoices', function (Blueprint $table) {
            $table->dropColumn('taxRate');
            $table->dropColumn('roundAmount');
        });
    }
};
