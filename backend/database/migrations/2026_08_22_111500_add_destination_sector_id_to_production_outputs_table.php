<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('production_outputs')) {
            return;
        }

        Schema::table('production_outputs', function (Blueprint $table) {
            if (! Schema::hasColumn('production_outputs', 'destinationSectorId')) {
                $table->foreignId('destinationSectorId')
                    ->nullable()
                    ->after('sectorId')
                    ->constrained('sectors');
            }
        });

        if (Schema::hasColumn('production_outputs', 'destinationSectorId')) {
            DB::statement('UPDATE production_outputs SET "destinationSectorId" = "sectorId" WHERE "destinationSectorId" IS NULL');
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('production_outputs') || ! Schema::hasColumn('production_outputs', 'destinationSectorId')) {
            return;
        }

        Schema::table('production_outputs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('destinationSectorId');
        });
    }
};
