<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Move departmentId from header-level (product_requests) to item-level
 * (product_request_items) so that a single request can contain products
 * destined for different departments inside the same sector.
 *
 * The header-level column is kept nullable for backward compatibility and
 * can later be dropped once all downstream consumers read departments
 * from the items instead.
 */
return new class extends Migration
{
    public function up(): void
    {
        // 1. Add departmentId column to each item row
        if (Schema::hasTable('product_request_items') && !Schema::hasColumn('product_request_items', 'departmentId')) {
            Schema::table('product_request_items', function (Blueprint $table) {
                $table->foreignId('departmentId')
                    ->nullable()
                    ->after('productId')
                    ->constrained('departments');
            });
        }

        // 2. Back-fill: copy the header-level departmentId to every existing item
        if (
            Schema::hasTable('product_request_items')
            && Schema::hasTable('product_requests')
            && Schema::hasColumn('product_request_items', 'departmentId')
            && Schema::hasColumn('product_requests', 'departmentId')
        ) {
            DB::statement('
                UPDATE product_request_items pri
                SET    "departmentId" = pr."departmentId"
                FROM   product_requests pr
                WHERE  pri."requestId" = pr.id
                  AND  pr."departmentId" IS NOT NULL
            ');
        }

        // 3. Make header-level departmentId nullable (if not already)
        //    so new requests are no longer required to carry a single department
        if (Schema::hasTable('product_requests') && Schema::hasColumn('product_requests', 'departmentId')) {
            Schema::table('product_requests', function (Blueprint $table) {
                $table->foreignId('departmentId')->nullable()->change();
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('product_request_items') && Schema::hasColumn('product_request_items', 'departmentId')) {
            Schema::table('product_request_items', function (Blueprint $table) {
                $table->dropConstrainedForeignId('departmentId');
            });
        }
    }
};
