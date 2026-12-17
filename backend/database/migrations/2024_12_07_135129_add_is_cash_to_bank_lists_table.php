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
        if (!Schema::hasTable('bank_lists') || Schema::hasColumn('bank_lists', 'isCash')) {
            return;
        }

        Schema::table('bank_lists', function (Blueprint $table) {
            $table->string('isCash')->nullable()->index()->after('isMobileBanking');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('bank_lists') || !Schema::hasColumn('bank_lists', 'isCash')) {
            return;
        }

        Schema::table('bank_lists', function (Blueprint $table) {
            $table->dropColumn('isCash');
        });
    }
};