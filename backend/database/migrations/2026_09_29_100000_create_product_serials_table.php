<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Central per-serial registry: one row per physical serial number per product.
 *
 * Replaces the historical comma-separated `serialNo` blobs (stocks, grn_items,
 * qc_chunk_logs, ...) as the queryable source of truth. The old columns keep
 * being written in parallel for backward compatibility and are dropped in a
 * later change.
 *
 * Deliberately NO foreign key to `stocks`: that table is partitioned by
 * `stockCondition` with a composite PK (id, stockCondition), and serial rows
 * must outlive stock-row merges and soft-deletes — stockId/stockCondition are
 * kept as plain indexed columns instead.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('product_serials')) {
            return;
        }

        Schema::create('product_serials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('productId')->constrained('products')->cascadeOnDelete();
            $table->foreignId('companyId')->nullable()->constrained('companies')->nullOnDelete();
            $table->string('serialNo');
            // Status mirrors the stock pools plus terminal states:
            // in_stock | in_custody | quarantine | in_repair | warranty_hold |
            // qc_failed | wip | vendor_returned | scrapped | sold | disposed | unknown
            $table->string('status')->default('unknown')->index();

            // Current physical location of the serialized unit. Plain columns —
            // no hard FK to the partitioned stocks table (see header note).
            $table->unsignedBigInteger('stockId')->nullable();
            $table->string('stockCondition')->nullable();
            $table->foreignId('sectorId')->nullable()->constrained('sectors')->nullOnDelete();
            $table->string('batchNo')->nullable();
            $table->string('lotNo')->nullable();

            $table->timestamps();

            $table->unique(['productId', 'serialNo'], 'product_serials_product_serial_unique');
            $table->index(['stockId', 'stockCondition'], 'product_serials_stock_idx');
            $table->index(['sectorId', 'status'], 'product_serials_sector_status_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_serials');
    }
};
