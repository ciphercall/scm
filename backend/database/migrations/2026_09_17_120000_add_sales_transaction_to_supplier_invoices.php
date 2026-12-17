<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('supplier_invoices', function (Blueprint $table) {
            $table->unsignedBigInteger('sales_transaction_id')->nullable()->after('isPosted');
            $table->timestamp('sales_synced_at')->nullable()->after('sales_transaction_id');

            $table->index('sales_transaction_id');
            $table->index('sales_synced_at');
        });
    }

    public function down(): void
    {
        Schema::table('supplier_invoices', function (Blueprint $table) {
            $table->dropIndex(['sales_transaction_id']);
            $table->dropIndex(['sales_synced_at']);
            $table->dropColumn('sales_transaction_id');
            $table->dropColumn('sales_synced_at');
        });
    }
};
