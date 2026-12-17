<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('boms')) {
            return;
        }

        Schema::table('boms', function (Blueprint $table) {
            if (! Schema::hasColumn('boms', 'bomCategory')) {
                $table->string('bomCategory')->nullable()->after('bomType');
            }
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('boms') || ! Schema::hasColumn('boms', 'bomCategory')) {
            return;
        }

        Schema::table('boms', function (Blueprint $table) {
            $table->dropColumn('bomCategory');
        });
    }
};
