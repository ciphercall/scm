<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('vendors', function (Blueprint $table) {
            // Opening payable balance pushed to the Sales (SCM Accounts) vendor ledger.
            $table->decimal('opening_balance', 15, 2)->default(0)->after('credit_limit');

            // Cross-system link to account_ledger_name.id on the sales side.
            $table->unsignedBigInteger('sales_ledger_id')->nullable()->index()->after('risk_level');
            $table->timestamp('sales_synced_at')->nullable()->after('sales_ledger_id');
        });
    }

    public function down(): void
    {
        Schema::table('vendors', function (Blueprint $table) {
            $table->dropIndex(['sales_ledger_id']);
            $table->dropColumn(['opening_balance', 'sales_ledger_id', 'sales_synced_at']);
        });
    }
};
