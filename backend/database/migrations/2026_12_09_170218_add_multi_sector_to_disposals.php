<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('disposals', function (Blueprint $table) {
            // Every sector the disposal spans (primary sectorId stays the first entry).
            $table->jsonb('sectorIds')->nullable()->after('sectorId');
        });

        Schema::table('disposal_items', function (Blueprint $table) {
            $table->unsignedBigInteger('sectorId')->nullable()->after('wastageItemId');
            $table->foreign('sectorId')->references('id')->on('sectors')->nullOnDelete();
            $table->index('sectorId');
        });

        // Backfill existing disposals: one sector, taken from the header.
        DB::statement('UPDATE disposals SET "sectorIds" = jsonb_build_array("sectorId") WHERE "sectorIds" IS NULL AND "sectorId" IS NOT NULL');

        // Backfill lines: prefer the sector of the stock row the wastage line came from,
        // then the wastage line's own sector, then the disposal header sector.
        DB::statement('
            UPDATE disposal_items di
            SET "sectorId" = COALESCE(
                (SELECT s."sectorId"
                   FROM wastage_items wi
                   JOIN stocks s ON s.id = wi."stockId"
                  WHERE wi.id = di."wastageItemId"),
                (SELECT wi."sectorId"
                   FROM wastage_items wi
                  WHERE wi.id = di."wastageItemId"),
                (SELECT d."sectorId"
                   FROM disposals d
                  WHERE d.id = di."disposalId")
            )
            WHERE di."sectorId" IS NULL
        ');

        // Re-derive header sectorIds from the corrected lines (primary first).
        DB::statement('
            UPDATE disposals d
            SET "sectorIds" = (
                SELECT jsonb_agg(x.sid ORDER BY (x.sid <> d."sectorId"), x.sid)
                  FROM (
                        SELECT d."sectorId" AS sid
                        UNION
                        SELECT di."sectorId"
                          FROM disposal_items di
                         WHERE di."disposalId" = d.id AND di."sectorId" IS NOT NULL
                  ) x
            )
            WHERE d."sectorId" IS NOT NULL
        ');
    }

    public function down(): void
    {
        Schema::table('disposal_items', function (Blueprint $table) {
            $table->dropForeign(['sectorId']);
            $table->dropIndex(['sectorId']);
            $table->dropColumn('sectorId');
        });

        Schema::table('disposals', function (Blueprint $table) {
            $table->dropColumn('sectorIds');
        });
    }
};