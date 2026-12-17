<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->boolean('isAwarded')->default(true)->after('remarks');
        });

        Schema::table('purchase_requisitions', function (Blueprint $table) {
            $table->decimal('procurementProgressPercentage', 5, 2)->default(0)->after('orderedPercentage');
        });
    }

    public function down(): void
    {
        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->dropColumn('isAwarded');
        });

        Schema::table('purchase_requisitions', function (Blueprint $table) {
            $table->dropColumn('procurementProgressPercentage');
        });
    }
};
