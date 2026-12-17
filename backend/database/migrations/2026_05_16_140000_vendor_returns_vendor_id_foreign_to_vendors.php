<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('vendor_returns') || !Schema::hasTable('vendors')) {
            return;
        }

        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->dropForeign(['vendorId']);
        });

        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->foreign('vendorId')->references('id')->on('vendors');
        });
    }

    public function down(): void
    {
        if (!Schema::hasTable('vendor_returns') || !Schema::hasTable('dealers')) {
            return;
        }

        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->dropForeign(['vendorId']);
        });

        Schema::table('vendor_returns', function (Blueprint $table) {
            $table->foreign('vendorId')->references('id')->on('dealers');
        });
    }
};
