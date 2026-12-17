<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Tables that need the full modern attribution set when missing.
     *
     * @var list<string>
     */
    private array $fullAttributionTables = [
        'sectors',
        'companies',
        'departments',
        'designations',
        'account_class',
        'account_groups',
        'account_sub_groups',
        'account_ledger_name',
        'payment_types',
        'employees',
        'zones',
        'emp_sales_groups',
    ];

    /**
     * Tables that already have createdBy (or equivalent) — add remaining cols only.
     *
     * @var array<string, list<string>>
     */
    private array $partialAttributionTables = [
        'sector_stock_policies' => ['createdBy', 'submittedBy', 'approvedBy'],
        'tax_rules' => ['updatedBy', 'submittedBy', 'approvedBy'],
        'freight_rules' => ['updatedBy', 'submittedBy', 'approvedBy'],
        // Legacy crBy / appBy masters — add modern cols that are still missing
        'bank_lists' => ['createdBy', 'updatedBy', 'submittedBy', 'approvedBy'],
        'dealers' => ['createdBy', 'updatedBy', 'submittedBy'],
        'products' => ['createdBy', 'updatedBy', 'submittedBy', 'approvedBy'],
        'categories' => ['createdBy', 'updatedBy', 'submittedBy', 'approvedBy'],
        'payment_receive_infos' => ['updatedBy', 'submittedBy', 'approvedBy'],
        'payment_payable_infos' => ['updatedBy', 'submittedBy', 'approvedBy'],
        'users' => ['updatedBy'],
    ];

    public function up(): void
    {
        foreach ($this->fullAttributionTables as $table) {
            $this->addColumns($table, ['createdBy', 'updatedBy', 'submittedBy', 'approvedBy']);
        }

        foreach ($this->partialAttributionTables as $table => $columns) {
            $this->addColumns($table, $columns);
        }

        $this->backfillLegacyAttribution();
    }

    private function backfillLegacyAttribution(): void
    {
        $legacyMaps = [
            'bank_lists' => ['createdBy' => 'crBy'],
            'dealers' => ['createdBy' => 'crBy'],
            'products' => ['createdBy' => 'crBy', 'approvedBy' => 'appBy'],
            'categories' => ['createdBy' => 'crBy', 'approvedBy' => 'appBy'],
            'payment_receive_infos' => ['approvedBy' => 'appBy'],
            'payment_payable_infos' => ['approvedBy' => 'appBy'],
        ];

        foreach ($legacyMaps as $table => $map) {
            if (! Schema::hasTable($table)) {
                continue;
            }

            foreach ($map as $target => $source) {
                if (! $this->columnExists($table, $target) || ! $this->columnExists($table, $source)) {
                    continue;
                }

                DB::statement(sprintf(
                    'UPDATE %s SET "%s" = NULLIF(TRIM("%s"::text), \'\')::bigint WHERE "%s" IS NULL AND "%s" IS NOT NULL AND TRIM("%s"::text) ~ \'^[0-9]+$\'',
                    $table,
                    $target,
                    $source,
                    $target,
                    $source,
                    $source
                ));
            }
        }
    }

    public function down(): void
    {
        foreach ($this->partialAttributionTables as $table => $columns) {
            $this->dropColumns($table, $columns);
        }

        foreach ($this->fullAttributionTables as $table) {
            $this->dropColumns($table, ['approvedBy', 'submittedBy', 'updatedBy', 'createdBy']);
        }
    }

    /**
     * @param  list<string>  $columns
     */
    private function addColumns(string $table, array $columns): void
    {
        if (! Schema::hasTable($table)) {
            return;
        }

        $missing = array_values(array_filter(
            $columns,
            fn (string $column) => ! $this->columnExists($table, $column)
        ));

        if ($missing === []) {
            return;
        }

        Schema::table($table, function (Blueprint $blueprint) use ($missing) {
            foreach ($missing as $column) {
                $blueprint->foreignId($column)->nullable()->constrained('users');
            }
        });
    }

    /**
     * @param  list<string>  $columns
     */
    private function dropColumns(string $table, array $columns): void
    {
        if (! Schema::hasTable($table)) {
            return;
        }

        $existing = array_values(array_filter(
            $columns,
            fn (string $column) => $this->columnExists($table, $column)
        ));

        if ($existing === []) {
            return;
        }

        Schema::table($table, function (Blueprint $blueprint) use ($existing) {
            foreach ($existing as $column) {
                $blueprint->dropConstrainedForeignId($column);
            }
        });
    }

    /**
     * Postgres stores quoted camelCase columns as-is; Schema::hasColumn can miss them.
     */
    private function columnExists(string $table, string $column): bool
    {
        if (Schema::hasColumn($table, $column)) {
            return true;
        }

        $rows = DB::select(
            'select 1 from information_schema.columns
             where table_schema = current_schema()
               and table_name = ?
               and column_name = ?
             limit 1',
            [$table, $column]
        );

        return $rows !== [];
    }
};
