<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const CONDITION_VALUES = [
        'good-intact',
        'good-used',
        'used',
        'damaged',
        'defective',
        'expired',
        'contaminated',
        'suspected',
        'other',
    ];

    private const LEGACY_CONDITION_VALUES = [
        'damaged',
        'defective',
        'expired',
        'contaminated',
        'suspected',
        'other',
    ];

    public function up(): void
    {
        if (Schema::hasTable('quarantine_entries') && ! Schema::hasColumn('quarantine_entries', 'quarantineSectorId')) {
            Schema::table('quarantine_entries', function (Blueprint $table) {
                $table->foreignId('quarantineSectorId')
                    ->nullable()
                    ->after('sectorId')
                    ->constrained('sectors')
                    ->nullOnDelete();
            });
        }

        $this->expandConditionConstraint(self::CONDITION_VALUES);
    }

    public function down(): void
    {
        $this->expandConditionConstraint(self::LEGACY_CONDITION_VALUES);

        if (Schema::hasTable('quarantine_entries') && Schema::hasColumn('quarantine_entries', 'quarantineSectorId')) {
            Schema::table('quarantine_entries', function (Blueprint $table) {
                $table->dropConstrainedForeignId('quarantineSectorId');
            });
        }
    }

    private function expandConditionConstraint(array $values): void
    {
        if (! Schema::hasTable('quarantine_items')) {
            return;
        }

        $driver = Schema::getConnection()->getDriverName();
        $allowed = "'" . implode("','", $values) . "'";

        if ($driver === 'mysql') {
            DB::statement("ALTER TABLE quarantine_items MODIFY COLUMN `condition` ENUM({$allowed}) NULL");

            return;
        }

        if ($driver !== 'pgsql') {
            return;
        }

        $constraints = DB::select(
            "SELECT conname
             FROM pg_constraint
             WHERE conrelid = 'quarantine_items'::regclass
               AND contype = 'c'"
        );

        foreach ($constraints as $constraint) {
            $name = $constraint->conname;
            $definition = DB::selectOne(
                'SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conname = ?',
                [$name]
            );

            if ($definition && str_contains((string) $definition->definition, 'condition')) {
                DB::statement("ALTER TABLE quarantine_items DROP CONSTRAINT \"{$name}\"");
            }
        }

        DB::statement('ALTER TABLE quarantine_items DROP CONSTRAINT IF EXISTS quarantine_items_condition_check');
        DB::statement(
            "ALTER TABLE quarantine_items ADD CONSTRAINT quarantine_items_condition_check CHECK (condition IS NULL OR condition IN ({$allowed}))"
        );
    }
};
