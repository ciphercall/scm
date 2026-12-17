<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {

            $table->boolean('isVat')
                  ->default(true)
                  ->after('taxAmount');

            $table->decimal('vatAmount', 15, 2)
                  ->default(0)
                  ->after('isVat');
        });
    }

    public function down(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->dropColumn(['isVat', 'vatAmount']);
        });
    }
};