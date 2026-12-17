<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('purchase_order_items', 'transportInclude')) {
            Schema::table('purchase_order_items', function (Blueprint $table) {
                $table->boolean('transportInclude')->default(false)->after('withPackaging');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('purchase_order_items', 'transportInclude')) {
            Schema::table('purchase_order_items', function (Blueprint $table) {
                $table->dropColumn('transportInclude');
            });
        }
    }
};
