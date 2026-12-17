<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Adds the new auto-derived QC results to qc_inspections.result while keeping
 * every old value valid (pending, passed, failed, partial, waived), so existing
 * rows are NOT modified and waive keeps working as before.
 *
 * New: fully_pass, partial_pass, pass_with_deduct, pass_with_reject
 *
 * A Laravel enum() column on Postgres is varchar(255) + a CHECK constraint, so
 * the constraint is dropped and recreated with the extended list.
 */
return new class extends Migration
{
    private const OLD = ['pending', 'passed', 'failed', 'partial', 'waived'];
    private const NEW = ['fully_pass', 'partial_pass', 'pass_with_deduct', 'pass_with_reject'];

    public function up(): void
    {
        $this->replaceConstraint(array_merge(self::OLD, self::NEW));
    }

    public function down(): void
    {
        // Rows already using a new value would violate the old constraint.
        DB::table('qc_inspections')->whereIn('result', ['fully_pass', 'pass_with_deduct'])->update(['result' => 'passed']);
        DB::table('qc_inspections')->whereIn('result', ['partial_pass', 'pass_with_reject'])->update(['result' => 'partial']);

        $this->replaceConstraint(self::OLD);
    }

    private function replaceConstraint(array $values): void
    {
        // Drop any CHECK constraint on the "result" column (name-independent).
        $constraints = DB::select(
            "SELECT conname FROM pg_constraint
             WHERE conrelid = 'qc_inspections'::regclass
               AND contype = 'c'
               AND pg_get_constraintdef(oid) ~ '\\yresult\\y'"
        );

        foreach ($constraints as $constraint) {
            DB::statement('ALTER TABLE qc_inspections DROP CONSTRAINT "' . $constraint->conname . '"');
        }

        $list = implode(', ', array_map(fn ($v) => "'" . $v . "'", $values));

        DB::statement(
            "ALTER TABLE qc_inspections
             ADD CONSTRAINT qc_inspections_result_check
             CHECK (\"result\" IN ({$list}))"
        );
    }
};
