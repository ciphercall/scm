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
        if (!Schema::hasTable('dealers') || Schema::hasColumn('dealers', 'chicksOpeningBalance')) {
            return;
        }

        Schema::table('dealers', function (Blueprint $table) {
            $table->double('chicksOpeningBalance')->nullable()->after('openingBalance');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('dealers') || !Schema::hasColumn('dealers', 'chicksOpeningBalance')) {
            return;
        }

        Schema::table('dealers', function (Blueprint $table) {
            $table->dropColumn('chicksOpeningBalance');
        });
    }
};
