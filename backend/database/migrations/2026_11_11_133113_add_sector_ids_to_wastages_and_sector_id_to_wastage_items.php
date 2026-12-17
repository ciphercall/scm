
<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('wastages', function (Blueprint $t) {
            $t->jsonb('sectorIds')->nullable()->after('sectorId');
        });

        Schema::table('wastage_items', function (Blueprint $t) {
            $t->foreignId('sectorId')
                ->nullable()
                ->after('stockId')
                ->constrained('sectors');
        });

        // Backfill wastages sectorIds from existing sectorId
        DB::statement('
            UPDATE wastages
            SET "sectorIds" = jsonb_build_array("sectorId")
        ');

        // Backfill wastage_items sectorId from parent wastages
        DB::statement('
            UPDATE wastage_items wi
            SET "sectorId" = w."sectorId"
            FROM wastages w
            WHERE w.id = wi."wastageId"
        ');
    }

    public function down(): void
    {
        Schema::table('wastage_items', function (Blueprint $t) {
            $t->dropForeign(['sectorId']);
            $t->dropColumn('sectorId');
        });

        Schema::table('wastages', function (Blueprint $t) {
            $t->dropColumn('sectorIds');
        });
    }
};
