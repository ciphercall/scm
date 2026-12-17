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
    Schema::table('purchase_requisition_items', function (Blueprint $table) {
        // 1. Remove the link to 'dealers'
        $table->dropForeign(['preferredVendorId']); 

        // 2. Re-link to the 'vendors' table
        $table->foreign('preferredVendorId')
              ->references('id')
              ->on('vendors')
              ->onDelete('cascade');
    });
}

public function down(): void
{
    Schema::table('purchase_requisition_items', function (Blueprint $table) {
        $table->dropForeign(['preferredVendorId']);
        $table->foreign('preferredVendorId')->references('id')->on('dealers');
    });
}
};
