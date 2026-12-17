<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            // Make buyerId nullable (scrap sales can now originate from quarantine without a buyer at draft)
            $table->foreignId('buyerId')->nullable()->change();

            // Manual buyer fields when no registered scrap buyer is selected
            $table->string('buyerName')->nullable()->after('buyerId');
            $table->string('buyerContact')->nullable()->after('buyerName');

            // Sale description
            $table->text('description')->nullable()->after('saleDate');
        });
    }

    public function down(): void
    {
        Schema::table('scrap_sales', function (Blueprint $table) {
            $table->dropColumn(['buyerName', 'buyerContact', 'description']);
        });
    }
};
