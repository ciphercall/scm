<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Move active custody balances out of the available pool.
 *
 * Before this change, every custody assignment was backed by a
 * stockCondition='used' + stockPool='available' row, so assigned stock was
 * counted as available and could be re-issued while already in custody.
 * Custody now lives in the dedicated 'in_custody' pool; this migration moves
 * each assignment's outstanding balance (assignedQty - returnedQty) from its
 * available backing row into a used/in_custody row and repoints the
 * assignment's stockId at it.
 *
 * Idempotent: re-running skips assignments already pointing at in_custody
 * rows. Each assignment is processed inside its own nested transaction
 * (SAVEPOINT) so a single bad row cannot abort the whole backfill on
 * PostgreSQL.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('stock_custody_assignments') || !Schema::hasTable('stocks')) {
            return;
        }

        if (!Schema::hasColumn('stocks', 'stockPool')) {
            return;
        }

        $moved = 0;
        $alreadyDone = 0;
        $repaired = 0;
        $problems = [];

        $assignments = DB::table('stock_custody_assignments')
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereRaw('"assignedQty" - COALESCE("returnedQty", 0) > 0')
            ->orderBy('id')
            ->get();

        foreach ($assignments as $assignment) {
            $balance = (float) $assignment->assignedQty - (float) ($assignment->returnedQty ?? 0);
            if ($balance <= 0) {
                continue;
            }

            try {
                DB::transaction(function () use ($assignment, $balance, &$moved, &$alreadyDone, &$repaired, &$problems) {
                    $result = $this->migrateAssignment($assignment, $balance);
                    if ($result === 'moved') {
                        $moved++;
                    } elseif ($result === 'repaired') {
                        $repaired++;
                    } else {
                        $alreadyDone++;
                    }
                });
            } catch (\Throwable $e) {
                $problems[] = "assignment #{$assignment->id}: {$e->getMessage()}";
                Log::warning('[custody-backfill] failed for assignment ' . $assignment->id, [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        // Keep stored availableQty consistent with quantity - reservedQty on
        // every row we touched.
        DB::statement('UPDATE stocks SET "availableQty" = GREATEST(COALESCE(quantity, 0) - COALESCE("reservedQty", 0), 0) WHERE deleted_at IS NULL');

        Log::info('[custody-backfill] complete', [
            'moved' => $moved,
            'alreadyInCustody' => $alreadyDone,
            'repairedOrphans' => $repaired,
            'problems' => $problems,
        ]);
    }

    public function down(): void
    {
        // Data migration — not automatically reversible.
    }

    /**
     * @return string 'moved'|'repaired'|'skipped'
     */
    private function migrateAssignment(object $assignment, float $balance): string
    {
        $stock = $assignment->stockId
            ? DB::table('stocks')->where('id', $assignment->stockId)->whereNull('deleted_at')->lockForUpdate()->first()
            : null;

        if ($stock && $stock->stockPool === 'in_custody') {
            return 'skipped';
        }

        // Resolve or create the used/in_custody backing row for this
        // assignment's product/sector/batch identity.
        $batchNo = isset($assignment->batchNo) && $assignment->batchNo !== '' ? $assignment->batchNo : null;
        $lotNo = isset($assignment->lotNo) && $assignment->lotNo !== '' ? $assignment->lotNo : null;

        $custodyRow = DB::table('stocks')
            ->where('productId', $assignment->productId)
            ->where('sectorId', $assignment->sectorId)
            ->where('companyId', $assignment->companyId)
            ->where('batchNo', $batchNo)
            ->where('lotNo', $lotNo)
            ->where('stockCondition', 'used')
            ->where('stockPool', 'in_custody')
            ->whereNull('deleted_at')
            ->lockForUpdate()
            ->first();

        if (!$custodyRow) {
            $custodyId = DB::table('stocks')->insertGetId([
                'productId' => $assignment->productId,
                'sectorId' => $assignment->sectorId,
                'companyId' => $assignment->companyId,
                'batchNo' => $batchNo,
                'lotNo' => $lotNo,
                'serialNo' => $assignment->serialNo ?? null,
                'uomId' => $stock?->uomId ?? $assignment->uomId ?? null,
                'quantity' => 0,
                'reservedQty' => 0,
                'availableQty' => 0,
                'inTransitQty' => 0,
                'onOrderQty' => 0,
                'unitCost' => (float) ($assignment->unitCost ?? $stock?->unitCost ?? 0),
                'totalValue' => 0,
                'status' => 'reserved',
                'stockCondition' => 'used',
                'stockPool' => 'in_custody',
                'acquiredAt' => $stock?->acquiredAt ?? $assignment->assignedAt ?? now()->toDateString(),
                'originalUnitCost' => (float) ($assignment->unitCost ?? $stock?->originalUnitCost ?? $stock?->unitCost ?? 0),
                'bookValue' => 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
            $custodyRow = DB::table('stocks')->where('id', $custodyId)->lockForUpdate()->first();
        }

        if ($stock) {
            // Move as much of the outstanding balance as the source row
            // actually holds; report any remainder as a data mismatch.
            $movable = min($balance, (float) $stock->availableQty);
            $shortfall = $balance - $movable;

            if ($movable > 0) {
                $this->moveQuantity($stock, $custodyRow, $movable, $assignment);
            }

            if ($shortfall > 0.0001) {
                Log::warning('[custody-backfill] source row shortfall', [
                    'assignmentId' => $assignment->id,
                    'stockId' => $stock->id,
                    'balance' => $balance,
                    'moved' => $movable,
                    'shortfall' => $shortfall,
                ]);
                // The shortfall represents custody stock that was already
                // removed from available bookkeeping (or lost to drift); top
                // the custody row up so the physical count stays honest.
                $this->creditCustodyRow($custodyRow->id, $shortfall, (float) ($assignment->unitCost ?? 0), $assignment);
            }
        } else {
            // Orphaned assignment (missing/NULL stockId): recreate the
            // off-books custody quantity in the in_custody pool.
            $this->creditCustodyRow($custodyRow->id, $balance, (float) ($assignment->unitCost ?? 0), $assignment);
        }

        // Repoint the assignment at the custody row.
        if ((int) $assignment->stockId !== (int) $custodyRow->id) {
            DB::table('stock_custody_assignments')
                ->where('id', $assignment->id)
                ->update(['stockId' => $custodyRow->id, 'updated_at' => now()]);
        }

        // Material-issue lines that referenced the old row should point at
        // the custody row too (usedStockId is trigger-synced).
        if (($assignment->sourceDocumentType ?? null) === \App\Models\MaterialIssue::class && $assignment->sourceDocumentId) {
            DB::table('material_issue_items')
                ->where('issueId', $assignment->sourceDocumentId)
                ->where('productId', $assignment->productId)
                ->where('usedStockId', $assignment->stockId)
                ->update(['usedStockId' => $custodyRow->id, 'updated_at' => now()]);
        }

        return $stock ? 'moved' : 'repaired';
    }

    private function moveQuantity(object $from, object $to, float $qty, object $assignment): void
    {
        $unitCost = (float) ($from->unitCost ?? 0);
        $valueMoved = $qty * $unitCost;
        $bookPerUnit = (float) $from->quantity > 0
            ? (float) ($from->bookValue ?? $from->totalValue ?? 0) / (float) $from->quantity
            : $unitCost;
        $bookMoved = $bookPerUnit * $qty;

        DB::table('stocks')->where('id', $from->id)->update([
            'quantity' => DB::raw('GREATEST(COALESCE(quantity, 0) - ' . $qty . ', 0)'),
            'availableQty' => DB::raw('GREATEST(COALESCE("availableQty", 0) - ' . $qty . ', 0)'),
            'totalValue' => DB::raw('GREATEST(COALESCE("totalValue", 0) - ' . $valueMoved . ', 0)'),
            'bookValue' => DB::raw('GREATEST(COALESCE("bookValue", 0) - ' . $bookMoved . ', 0)'),
            'lastMovementAt' => now(),
            'lastMovementType' => 'custody_backfill',
            'updated_at' => now(),
        ]);

        $this->creditCustodyRow($to->id, $qty, $unitCost, $assignment, $bookMoved);
    }

    private function creditCustodyRow(int $stockId, float $qty, float $unitCost, object $assignment, ?float $bookMoved = null): void
    {
        DB::table('stocks')->where('id', $stockId)->update([
            'quantity' => DB::raw('COALESCE(quantity, 0) + ' . $qty),
            'availableQty' => DB::raw('COALESCE("availableQty", 0) + ' . $qty),
            'totalValue' => DB::raw('COALESCE("totalValue", 0) + ' . ($qty * $unitCost)),
            'bookValue' => DB::raw('COALESCE("bookValue", 0) + ' . ($bookMoved ?? ($qty * $unitCost))),
            'lastMovementAt' => now(),
            'lastMovementType' => 'custody_backfill',
            'updated_at' => now(),
        ]);
    }
};
