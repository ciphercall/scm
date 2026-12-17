<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const OUTCOMES = [
        'pending',
        'repaired',
        'partially_repaired',
        'unrepairable',   // legacy, kept so existing rows stay valid
        'scrap_sale',
        'wastage',
    ];

    public function up(): void
    {
        DB::statement('ALTER TABLE "repair_order_items" DROP CONSTRAINT IF EXISTS "repair_order_items_repairOutcome_check"');

        $list = "'" . implode("','", self::OUTCOMES) . "'";

        DB::statement(
            'ALTER TABLE "repair_order_items" ADD CONSTRAINT "repair_order_items_repairOutcome_check" '
            . "CHECK (\"repairOutcome\" IS NULL OR \"repairOutcome\" IN ({$list}))"
        );
    }

    public function down(): void
    {
        // Rows using the new values would violate the old constraint, so map them back first.
        DB::table('repair_order_items')->whereIn('repairOutcome', ['scrap_sale', 'wastage'])->update(['repairOutcome' => 'unrepairable']);

        DB::statement('ALTER TABLE "repair_order_items" DROP CONSTRAINT IF EXISTS "repair_order_items_repairOutcome_check"');
        DB::statement(
            'ALTER TABLE "repair_order_items" ADD CONSTRAINT "repair_order_items_repairOutcome_check" '
            . "CHECK (\"repairOutcome\" IN ('pending','repaired','partially_repaired','unrepairable'))"
        );
    }
};