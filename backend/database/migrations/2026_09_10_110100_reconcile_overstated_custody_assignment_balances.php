<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Reconcile over-stated custody-assignment balances.
 *
 * Direct material returns (return lines that carry a `stockId` but no
 * `issueItemId`/`issueId`) drew down the `used + in_custody` stock row but,
 * until now, never decremented `stock_custody_assignments` — so assignments
 * kept showing outstanding balances for stock that had physically come back.
 * The result: the Current Stock "In Custody" split (assignment-based) kept
 * counting units that no longer exist in custody.
 *
 * For every live `in_custody` stock row whose active/partially-returned
 * assignment balances exceed the row's physical `quantity`, the excess is
 * written off as returned — oldest assignments first — and fully covered
 * assignments are marked `returned`.
 *
 * Only live stock rows are considered. Assignments pointing at trashed or
 * missing stock rows are skipped (see `scm:repair-orphaned-custody-stock`).
 *
 * Idempotent: rows whose balances already match their stock quantity are
 * untouched, so re-runs are no-ops.
 */
return new class extends Migration
{
    public $withinTransaction = false;

    public function up(): void
    {
        if (!Schema::hasTable('stock_custody_assignments') || !Schema::hasTable('stocks')) {
            return;
        }

        $trimmedRows = 0;
        $trimmedQty = 0.0;
        $problems = [];

        // Stock rows whose active assignment balances exceed the physical qty.
        $overCovered = DB::table('stocks as s')
            ->join('stock_custody_assignments as c', 'c.stockId', '=', 's.id')
            ->whereNull('s.deleted_at')
            ->whereNull('c.deleted_at')
            // The `quantity == SUM(active assignment balances)` invariant is
            // strict only for in_custody rows — assignments pointing at other
            // pools are a different legacy symptom (see
            // scm:repair-orphaned-custody-stock / reconcile warnings).
            ->where('s.stockPool', 'in_custody')
            ->whereIn('c.status', ['active', 'partially_returned'])
            ->groupBy('s.id', 's.quantity')
            ->selectRaw('s.id, COALESCE(s.quantity, 0) AS quantity')
            ->selectRaw('COALESCE(SUM(c."assignedQty" - COALESCE(c."returnedQty", 0)), 0) AS covered')
            ->havingRaw('COALESCE(SUM(c."assignedQty" - COALESCE(c."returnedQty", 0)), 0) - COALESCE(s.quantity, 0) > 0.0001')
            ->orderBy('s.id')
            ->get();

        foreach ($overCovered as $row) {
            try {
                DB::transaction(function () use ($row, &$trimmedRows, &$trimmedQty) {
                    $excess = (float) $row->covered - (float) $row->quantity;
                    if ($excess <= 0) {
                        return;
                    }

                    // Trim oldest assignments first: physical returns drew the
                    // row down without touching assignments, and the oldest
                    // outstanding custody is conventionally returned first
                    // (matches MaterialReturnService::drainCustodyAssignmentsForItem).
                    $assignments = DB::table('stock_custody_assignments')
                        ->where('stockId', $row->id)
                        ->whereNull('deleted_at')
                        ->whereIn('status', ['active', 'partially_returned'])
                        ->orderBy('id')
                        ->lockForUpdate()
                        ->get();

                    foreach ($assignments as $assignment) {
                        if ($excess <= 0.0001) {
                            break;
                        }

                        $balance = (float) $assignment->assignedQty - (float) ($assignment->returnedQty ?? 0);
                        if ($balance <= 0) {
                            continue;
                        }

                        $writeOff = min($balance, $excess);
                        $newReturned = (float) ($assignment->returnedQty ?? 0) + $writeOff;
                        $newBalance = (float) $assignment->assignedQty - $newReturned;

                        DB::table('stock_custody_assignments')
                            ->where('id', $assignment->id)
                            ->update([
                                'returnedQty' => $newReturned,
                                'status' => $newBalance <= 0.0001 ? 'returned' : 'partially_returned',
                                'returnedAt' => $newBalance <= 0.0001 ? now() : ($assignment->returnedAt ?? null),
                                'updated_at' => now(),
                            ]);

                        $excess -= $writeOff;
                        $trimmedQty += $writeOff;
                    }

                    $trimmedRows++;
                });
            } catch (\Throwable $e) {
                $problems[] = "stock #{$row->id}: {$e->getMessage()}";
                Log::warning('[custody-balance-reconcile] failed for stock ' . $row->id, [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::info('[custody-balance-reconcile] complete', [
            'stockRowsTrimmed' => $trimmedRows,
            'qtyWrittenOff' => $trimmedQty,
            'problems' => $problems,
        ]);
    }

    public function down(): void
    {
        // Data repair — not automatically reversible.
    }
};
