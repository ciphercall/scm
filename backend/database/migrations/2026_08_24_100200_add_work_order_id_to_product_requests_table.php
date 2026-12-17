<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('product_requests', function (Blueprint $table) {
            $table->unsignedBigInteger('workOrderId')->nullable()->after('vehicleId');
            $table->foreign('workOrderId')->references('id')->on('work_orders')->nullOnDelete();
            $table->index('workOrderId');
        });
    }

    public function down(): void
    {
        Schema::table('product_requests', function (Blueprint $table) {
            $table->dropForeign(['workOrderId']);
            $table->dropIndex(['workOrderId']);
            $table->dropColumn('workOrderId');
        });
    }
};
