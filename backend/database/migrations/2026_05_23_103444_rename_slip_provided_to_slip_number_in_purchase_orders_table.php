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
        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->renameColumn('slipProvided', 'slipNumber');
        });
        
        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->string('slipNumber')->nullable()->change();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->boolean('slipNumber')->nullable()->change();
        });

        Schema::table('purchase_orders', function (Blueprint $table) {
            $table->renameColumn('slipNumber', 'slipProvided');
        });
    }
};