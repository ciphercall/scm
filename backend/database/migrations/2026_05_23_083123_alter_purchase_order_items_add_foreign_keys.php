<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        // STEP 1: Drop old columns first
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->dropColumn(['brand', 'uom']);
        });

        // STEP 2: Explicitly force Postgres to change the type with the USING clause
        DB::statement('ALTER TABLE purchase_order_items ALTER COLUMN origin TYPE bigint USING origin::bigint');

        // STEP 3: Now change column constraints and add foreign key references
        Schema::table('purchase_order_items', function (Blueprint $table) {
            
            // Adjust nullable status on the newly casted bigint column safely
            $table->bigInteger('origin')->nullable()->change();

            // Add foreign keys
            $table->foreignId('brandId')
                ->nullable()
                ->after('quotationItemId')
                ->constrained('brands')
                ->nullOnDelete();

            $table->foreignId('uomId')
                ->nullable()
                ->after('brandId')
                ->constrained('units')
                ->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->dropForeign(['brandId']);
            $table->dropForeign(['uomId']);
            $table->dropColumn(['brandId', 'uomId']);

            $table->string('brand')->nullable();
            $table->string('uom')->nullable();
        });

        // Revert origin field type back to string format safely for rollbacks
        DB::statement('ALTER TABLE purchase_order_items ALTER COLUMN origin TYPE varchar(255) USING origin::varchar');
        
        Schema::table('purchase_order_items', function (Blueprint $table) {
            $table->string('origin')->nullable()->change();
        });
    }
};