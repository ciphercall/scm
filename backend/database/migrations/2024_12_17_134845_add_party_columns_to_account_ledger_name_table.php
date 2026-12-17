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

        if (!Schema::hasColumn('account_ledger_name', 'partyId')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->string('partyId')->nullable()->after('description');
            });
        }

        if (!Schema::hasColumn('account_ledger_name', 'partyType')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->string('partyType')->nullable()->after('partyId');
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

        if (Schema::hasColumn('account_ledger_name', 'partyType')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->dropColumn('partyType');
            });
        }

        if (Schema::hasColumn('account_ledger_name', 'partyId')) {
            Schema::table('account_ledger_name', function (Blueprint $table) {
                $table->dropColumn('partyId');
            });
        }
    }
};
