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
        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->integer('warrantyDays')->nullable();
            $table->text('warrantyTerms')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('vendor_quotation_items', function (Blueprint $table) {
            $table->dropColumn(['warrantyDays', 'warrantyTerms']);
        });
    }
};

