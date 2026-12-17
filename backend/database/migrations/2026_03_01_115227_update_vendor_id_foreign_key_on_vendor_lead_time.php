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
    Schema::table('vendor_lead_time_history', function (Blueprint $table) {
        $table->dropForeign(['vendorId']); 

        $table->foreign('vendorId')
              ->references('id')
              ->on('vendors')
              ->onDelete('cascade');
    });
}

public function down(): void
{
    Schema::table('vendor_lead_time_history', function (Blueprint $table) {
        $table->dropForeign(['vendorId']);
        $table->foreign('vendorId')->references('id')->on('dealers');
    });
}
};
