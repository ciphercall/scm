<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
   
    public function up(): void
    {
        Schema::table('stock_receive_details', function (Blueprint $table) {
            $table->foreignId('transferItemId')
                ->nullable()
                ->after('productId')
                ->constrained('stock_transfer_items')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('stock_receive_details', function (Blueprint $table) {
            $table->dropConstrainedForeignId('transferItemId');
        });
    }
};
