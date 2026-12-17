<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->boolean('isFoc')->default(false);
        });

        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->string('focType', 50)->nullable();
        });

        Schema::table('goods_receive_notes', function (Blueprint $table) {
            $table->boolean('isFoc')->default(false);
        });

        Schema::table('grn_items', function (Blueprint $table) {
            $table->string('focType', 50)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('grn_items', function (Blueprint $table) {
            $table->dropColumn('focType');
        });

        Schema::table('goods_receive_notes', function (Blueprint $table) {
            $table->dropColumn('isFoc');
        });

        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->dropColumn('focType');
        });

        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->dropColumn('isFoc');
        });
    }
};