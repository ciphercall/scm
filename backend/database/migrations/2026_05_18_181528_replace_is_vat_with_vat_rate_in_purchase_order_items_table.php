<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {

            if (Schema::hasColumn('purchase_order_items', 'isVat')) {
                $table->dropColumn('isVat');
            }

            if (!Schema::hasColumn('purchase_order_items', 'vatRate')) {

                $table->decimal('vatRate', 5, 2)
                    ->default(0)
                    ->after('taxAmount');
            }
        });
    }

    public function down(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {

            if (Schema::hasColumn('purchase_order_items', 'vatRate')) {
                $table->dropColumn('vatRate');
            }

            if (!Schema::hasColumn('purchase_order_items', 'isVat')) {

                $table->boolean('isVat')
                    ->default(true)
                    ->after('taxAmount');
            }
        });
    }
};
