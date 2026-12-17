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
        if (! Schema::hasColumn('users', 'defaultCompanyId')) {
            Schema::table('users', function (Blueprint $table) {
                // Per-user remembered company for vehicle sync. No FK, matching
                // the users/sectors style and avoiding delete-order coupling.
                $table->unsignedBigInteger('defaultCompanyId')->nullable()->after('groupId');
                $table->index('defaultCompanyId');
            });
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (Schema::hasColumn('users', 'defaultCompanyId')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropIndex(['defaultCompanyId']);
                $table->dropColumn('defaultCompanyId');
            });
        }
    }
};
