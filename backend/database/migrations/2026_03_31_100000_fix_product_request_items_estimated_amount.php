<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Backfill estimatedAmount = requestedQty * estimatedUnitPrice for every
 * product_request_items row where the value is currently 0 or NULL.
 *
 * Also re-syncs totalAmount on the parent product_requests table.
 */
return new class extends Migration
{
    public function up(): void
    {
        // 1. Backfill item-level estimatedAmount
        DB::statement('
            UPDATE product_request_items
            SET    "estimatedAmount" = ROUND("requestedQty" * COALESCE("estimatedUnitPrice", 0), 2)
            WHERE  "estimatedAmount" = 0
               OR  "estimatedAmount" IS NULL
        ');

        // 2. Re-sync parent totalAmount from items
        DB::statement('
            UPDATE product_requests pr
            SET    "totalAmount" = sub.total
            FROM (
                SELECT "requestId", SUM("estimatedAmount") AS total
                FROM   product_request_items
                GROUP  BY "requestId"
            ) sub
            WHERE sub."requestId" = pr.id
        ');
    }

    public function down(): void
    {
        // Not reversible – data-only fix
    }
};
