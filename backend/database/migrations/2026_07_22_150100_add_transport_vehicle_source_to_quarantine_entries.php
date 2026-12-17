<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const SOURCE_VALUES = [
        'production',
        'receiving',
        'stock_check',
        'customer_return',
        'qc_failed',
        'other',
        'stock_good',
        'stock_used',
        'transport_vehicle',
    ];

    public function up(): void
    {
        if (Schema::getConnection()->getDriverName() !== 'pgsql') {
            return;
        }

        $allowed = "'" . implode("','", self::SOURCE_VALUES) . "'";

        $constraints = DB::select(
            "SELECT conname
             FROM pg_constraint
             WHERE conrelid = 'quarantine_entries'::regclass
               AND contype = 'c'"
        );

        foreach ($constraints as $constraint) {
            $name = $constraint->conname;
            $definition = DB::selectOne(
                'SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conname = ?',
                [$name]
            );

            if ($definition && str_contains((string) $definition->definition, 'source')) {
                DB::statement("ALTER TABLE quarantine_entries DROP CONSTRAINT \"{$name}\"");
            }
        }

        DB::statement(
            "ALTER TABLE quarantine_entries ADD CONSTRAINT quarantine_entries_source_check CHECK (source IN ({$allowed}))"
        );
    }

    public function down(): void
    {
        if (Schema::getConnection()->getDriverName() !== 'pgsql') {
            return;
        }

        $legacy = "'production','receiving','stock_check','customer_return','qc_failed','other','stock_good','stock_used'";

        DB::statement('ALTER TABLE quarantine_entries DROP CONSTRAINT IF EXISTS quarantine_entries_source_check');
        DB::statement(
            "ALTER TABLE quarantine_entries ADD CONSTRAINT quarantine_entries_source_check CHECK (source IN ({$legacy}))"
        );
    }
};
