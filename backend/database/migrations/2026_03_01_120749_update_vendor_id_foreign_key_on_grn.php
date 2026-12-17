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
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            // 1. Remove the link to 'dealers'
            $table->dropForeign(['vendorId']); 

            // 2. Re-link to the 'vendors' table
            $table->foreign('vendorId')
                ->references('id')
                ->on('vendors')
                ->onDelete('cascade');
        });
    }

    public function down(): void
    {
        Schema::table('goods_receive_notes', function (Blueprint $table) {
            $table->dropForeign(['vendorId']);
            $table->foreign('vendorId')->references('id')->on('dealers');
        });
    }

};
