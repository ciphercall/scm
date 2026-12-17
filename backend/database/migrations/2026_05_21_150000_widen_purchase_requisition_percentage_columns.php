<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('purchase_requisitions', function (Blueprint $table) {
            $table->decimal('orderedPercentage', 8, 2)->default(0)->change();
            $table->decimal('procurementProgressPercentage', 8, 2)->default(0)->change();
        });
    }

    public function down(): void
    {
        Schema::table('purchase_requisitions', function (Blueprint $table) {
            $table->decimal('orderedPercentage', 5, 2)->default(0)->change();
            $table->decimal('procurementProgressPercentage', 5, 2)->default(0)->change();
        });
    }
};
