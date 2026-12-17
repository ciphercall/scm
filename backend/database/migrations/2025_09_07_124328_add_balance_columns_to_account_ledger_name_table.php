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
        if (!Schema::hasTable('account_ledger_name')) {
            return;
        }

        if (!Schema::hasColumn('account_ledger_name', 'chicksCurrentBalance')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->decimal('chicksCurrentBalance', 15, 2)->default(0)->after('partyType');
            });
        }

        if (!Schema::hasColumn('account_ledger_name', 'othersPCurrentBalance')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->decimal('othersPCurrentBalance', 15, 2)->default(0)->after('chicksCurrentBalance');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('account_ledger_name')) {
            return;
        }

        if (Schema::hasColumn('account_ledger_name', 'othersPCurrentBalance')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->dropColumn('othersPCurrentBalance');
            });
        }

        if (Schema::hasColumn('account_ledger_name', 'chicksCurrentBalance')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->dropColumn('chicksCurrentBalance');
            });
        }
    }
};