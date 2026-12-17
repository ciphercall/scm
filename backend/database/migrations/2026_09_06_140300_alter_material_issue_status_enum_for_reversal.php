<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            $this->dropAndRecreateStatusCheck('material_issues', [
                'draft', 'pending_approval', 'approved', 'partially_issued',
                'issued', 'completed', 'cancelled', 'reversed', 'partially_reversed',
            ]);

            $this->dropAndRecreateStatusCheck('material_issue_items', [
                'requested', 'approved', 'partially_issued', 'issued',
                'cancelled', 'reversed', 'partially_reversed',
            ]);
        } else {
            Schema::table('material_issues', function ($table) {
                $table->string('status', 50)->default('draft')->change();
            });
            Schema::table('material_issue_items', function ($table) {
                $table->string('status', 50)->default('requested')->change();
            });
        }
    }

    public function down(): void
    {
        $driver = DB::getDriverName();

        if ($driver === 'pgsql') {
            $this->dropAndRecreateStatusCheck('material_issues', [
                'draft', 'pending_approval', 'approved', 'partially_issued',
                'issued', 'completed', 'cancelled',
            ]);

            $this->dropAndRecreateStatusCheck('material_issue_items', [
                'requested', 'approved', 'partially_issued', 'issued', 'cancelled',
            ]);
        }
    }

    private function dropAndRecreateStatusCheck(string $table, array $values): void
    {
        $constraint = "{$table}_status_check";
        DB::statement("ALTER TABLE {$table} DROP CONSTRAINT IF EXISTS \"{$constraint}\"");

        $quoted = implode(', ', array_map(fn (string $v): string => "'{$v}'::text", $values));

        DB::statement(<<<SQL
            ALTER TABLE {$table}
            ADD CONSTRAINT "{$constraint}"
            CHECK (status::text = ANY (ARRAY[{$quoted}]))
        SQL);
    }
};
