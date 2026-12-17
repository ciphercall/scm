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
        if (!Schema::hasTable('products') || Schema::hasColumn('products', 'sizeOrWeight')) {
            return;
        }

        Schema::table('products', function (Blueprint $table) {
            $table->decimal('sizeOrWeight', 12, 2)->after('basePrice')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('products') || !Schema::hasColumn('products', 'sizeOrWeight')) {
            return;
        }

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn('sizeOrWeight');
        });
    }
};