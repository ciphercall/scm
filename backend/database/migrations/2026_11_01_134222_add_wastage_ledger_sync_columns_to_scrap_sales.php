<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->unsignedBigInteger('sales_ledger_id')->nullable();
            $table->timestamp('sales_synced_at')->nullable();
            $table->text('sales_sync_message')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->dropColumn(['sales_ledger_id', 'sales_synced_at', 'sales_sync_message']);
        });
    }
};
