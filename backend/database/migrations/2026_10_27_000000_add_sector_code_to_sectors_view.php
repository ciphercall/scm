<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Refresh `sectors_view` so the HRM-synced `sectorCode`
 * (see 2026_10_26_000001_add_sector_code_to_sectors_table) is exposed.
 *
 * GET /api/v2/sector-view-all (AllViewController@sectorAllView) does
 * `SELECT * FROM sectors_view`, so the new column shows up in the response
 * without any controller change.
 *
 * Additive: the pre-existing columns keep their order and the new columns are
 * appended at the end, so consumers that rely on column positions (or on the
 * exact JSON key set) keep working.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement('DROP VIEW IF EXISTS sectors_view');

        $columns = [
            'sectors.id',
            'sectors."companyId"',
            'companies."nameEn" AS companyName',
            'sectors.name',
            'sectors."isFarm"',
            'sectors."isSalesPoint"',
            'sectors."salesPointName"',
            'sectors.description',
            'sectors.status',
            'sectors.created_at',
            'sectors.updated_at',
        ];

        if (Schema::hasColumn('sectors', 'feedDepotCost')) {
            $columns[] = 'sectors."feedDepotCost"';
        }

        if (Schema::hasColumn('sectors', 'chicksDepotCost')) {
            $columns[] = 'sectors."chicksDepotCost"';
        }

        if (Schema::hasColumn('sectors', 'sectorType')) {
            $columns[] = 'sectors."sectorType"';
        }

        if (Schema::hasColumn('sectors', 'inchargeName')) {
            $columns[] = 'sectors."inchargeName"';
        }

        if (Schema::hasColumn('sectors', 'inchargePhone')) {
            $columns[] = 'sectors."inchargePhone"';
        }

        if (Schema::hasColumn('sectors', 'inchargeAddress')) {
            $columns[] = 'sectors."inchargeAddress"';
        }

        // Guarded so the view stays creatable on databases that have not run
        // the sector-code migration yet (e.g. an older replay path).
        if (Schema::hasColumn('sectors', 'sectorCode')) {
            $columns[] = 'sectors."sectorCode"';
        }

        // The view was already stale for these two columns; append them last so
        // no existing column position shifts.
        if (Schema::hasColumn('sectors', 'storeType')) {
            $columns[] = 'sectors."storeType"';
        }

        if (Schema::hasColumn('sectors', 'isMainInventory')) {
            $columns[] = 'sectors."isMainInventory"';
        }

        $selectList = implode(",\n                ", $columns);

        DB::statement("
            CREATE VIEW sectors_view AS
            SELECT
                {$selectList}
            FROM sectors
            LEFT JOIN companies ON companies.id = sectors.\"companyId\"
            WHERE sectors.deleted_at IS NULL
        ");
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS sectors_view');
    }
};
