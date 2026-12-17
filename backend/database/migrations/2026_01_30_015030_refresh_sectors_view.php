<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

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
