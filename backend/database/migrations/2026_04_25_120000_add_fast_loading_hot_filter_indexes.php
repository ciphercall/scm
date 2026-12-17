<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $indexes = [
        [
            'table' => 'production_outputs',
            'columns' => ['companyId', 'status', 'created_at'],
            'name' => 'idx_production_outputs_company_status_created',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_production_outputs_company_status_created ON production_outputs ("companyId", status, created_at DESC)',
        ],
        [
            'table' => 'putaways',
            'columns' => ['companyId', 'status', 'created_at'],
            'name' => 'idx_putaways_company_status_created',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_putaways_company_status_created ON putaways ("companyId", status, created_at DESC)',
        ],
        [
            'table' => 'quarantine_entries',
            'columns' => ['sectorId', 'status', 'created_at'],
            'name' => 'idx_quarantine_entries_sector_status_created',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_quarantine_entries_sector_status_created ON quarantine_entries ("sectorId", status, created_at DESC)',
        ],
        [
            'table' => 'vendors',
            'columns' => ['vendor_type', 'status', 'created_at'],
            'name' => 'idx_vendors_type_status_created',
            'sql' => 'CREATE INDEX IF NOT EXISTS idx_vendors_type_status_created ON vendors (vendor_type, status, created_at DESC)',
        ],
    ];

    public function up(): void
    {
        foreach ($this->indexes as $index) {
            if (! $this->hasTableColumns($index['table'], $index['columns'])) {
                continue;
            }

            DB::statement($index['sql']);
        }
    }

    public function down(): void
    {
        foreach (array_reverse($this->indexes) as $index) {
            DB::statement('DROP INDEX IF EXISTS ' . $index['name']);
        }
    }

    private function hasTableColumns(string $table, array $columns): bool
    {
        if (! Schema::hasTable($table)) {
            return false;
        }

        foreach ($columns as $column) {
            if (! Schema::hasColumn($table, $column)) {
                return false;
            }
        }

        return true;
    }
};