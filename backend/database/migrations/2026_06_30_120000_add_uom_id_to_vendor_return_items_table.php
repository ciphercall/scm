<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('vendor_return_items')) {
            return;
        }

        if (! Schema::hasColumn('vendor_return_items', 'uomId')) {
            Schema::table('vendor_return_items', function (Blueprint $table) {
                $table->unsignedBigInteger('uomId')->nullable()->after('quantity');
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('vendor_return_items')) {
            return;
        }

        if (Schema::hasColumn('vendor_return_items', 'uomId')) {
            Schema::table('vendor_return_items', function (Blueprint $table) {
                $table->dropColumn('uomId');
            });
        }
    }
};
