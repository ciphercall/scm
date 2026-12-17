<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * Converge the two-condition model: `used` stock is ALWAYS custodied.
 *
 * Pass A — every live `used + available` stock row is physical stock already
 * handed out to its sector. When a sibling `used + in_custody` row exists for
 * the same identity the quantity is merged into it and the source row is
 * soft-deleted; otherwise the row's `stockPool` is flipped in place (pool is
 * not the partition key). Either way a `custodyType='sector'` assignment held
 * by the row's own sector is created for the moved quantity
 * (sourceDocumentType='UsedStockConvergence').
 *
 * Pass B — `used` rows sitting in operational hold pools (quarantine,
 * in_repair, warranty_hold, qc_failed, wip) are NOT custodies; their quantity
 * is moved to a `good` row in the same pool (row movement only — condition is
 * the partition key and part of composite FKs, so it is never updated in
 * place). The drained source row is soft-deleted.
 *
 * Pass C — `used + in_custody` rows whose quantity is not fully covered by
 * active/partially-returned assignments get a sector custody for the gap.
 *
 * Pass D — leftover `used` rows outside in_custody that passes A/B skipped
 * (quantity <= 0 debris) get their pool flipped in place so the
 * used <=> in_custody invariant holds for every live row.
 *
 * Idempotent: every pass only touches rows that still hold quantity / lack
 * coverage, so re-runs are no-ops. Each row is processed inside its own
 * transaction so one bad row cannot abort the whole migration on PostgreSQL.
 */
return new class extends Migration
{
    /**
     * The per-row conversions hold row locks; wrapping the whole migration in
     * one transaction would accumulate thousands of locks and exhaust
     * max_locks_per_transaction. Run unwrapped so each DB::transaction()
     * commits (and releases its locks) per row — every pass is idempotent,
     * so a partial run is safe to re-run.
     */
    public $withinTransaction = false;

    private ?int $systemUserId = null;

    public function up(): void
    {
        if (!Schema::hasTable('stocks') || !Schema::hasColumn('stocks', 'stockPool')) {
            return;
        }

        $this->systemUserId = (int) (DB::table('users')->orderBy('id')->value('id') ?? 0);
        if ($this->systemUserId <= 0) {
            Log::warning('[used-convergence] no users found — custody assignments cannot be created, aborting');
            return;
        }

        $this->passA_availableToCustody();
        $this->passB_holdPoolsToGood();
        $this->passC_coverUncustodiedRows();
        $this->passD_normalizeLeftoverUsedRows();

        // Resync availableQty in id-range chunks so a single statement never
        // accumulates more row locks than the shared lock table can hold.
        $maxId = (int) (DB::table('stocks')->max('id') ?? 0);
        for ($start = 0; $start <= $maxId; $start += 2000) {
            DB::table('stocks')
                ->whereBetween('id', [$start, $start + 1999])
                ->whereNull('deleted_at')
                ->whereRaw('COALESCE("availableQty", 0) <> GREATEST(COALESCE(quantity, 0) - COALESCE("reservedQty", 0), 0)')
                ->update([
                    'availableQty' => DB::raw('GREATEST(COALESCE(quantity, 0) - COALESCE("reservedQty", 0), 0)'),
                    'updated_at' => now(),
                ]);
        }
    }

    public function down(): void
    {
        // Data migration — not automatically reversible.
    }

    /**
     * Pass A: used + available -> used + in_custody, with sector custody.
     */
    private function passA_availableToCustody(): void
    {
        $moved = 0;
        $problems = [];

        $rows = DB::table('stocks')
            ->where('stockCondition', 'used')
            ->where('stockPool', 'available')
            ->where('quantity', '>', 0)
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get();

        foreach ($rows as $row) {
            try {
                DB::transaction(function () use ($row, &$moved) {
                    $qty = (float) $row->quantity;
                    if ($qty <= 0) {
                        return;
                    }

                    $custodyRow = $this->findPoolRow($row, 'used', 'in_custody');

                    if ($custodyRow) {
                        // Merge into the existing custody row, then remove the
                        // drained source so no `used + available` row survives.
                        $this->moveQuantity((int) $row->id, (int) $custodyRow->id, $qty);
                        $this->softDeleteStockRow((int) $row->id);
                    } else {
                        // No sibling: flip the pool in place (stockPool is not
                        // the partition key) and keep the row's identity.
                        DB::table('stocks')->where('id', $row->id)->update([
                            'stockPool' => 'in_custody',
                            'status' => 'reserved',
                            'lastMovementAt' => now(),
                            'lastMovementType' => 'used_convergence',
                            'updated_at' => now(),
                        ]);
                        $custodyRow = DB::table('stocks')->where('id', $row->id)->lockForUpdate()->first();
                    }

                    $this->createSectorCustody($custodyRow, $qty);
                    $moved++;
                });
            } catch (\Throwable $e) {
                $problems[] = "stock #{$row->id}: {$e->getMessage()}";
                Log::warning('[used-convergence] pass A failed for stock ' . $row->id, [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::info('[used-convergence] pass A complete', ['rowsMoved' => $moved, 'problems' => $problems]);
    }

    /**
     * Pass B: used rows in operational hold pools are not custodies — move
     * their quantity to a `good` row in the same pool, then soft-delete the
     * drained used row.
     */
    private function passB_holdPoolsToGood(): void
    {
        $moved = 0;
        $problems = [];

        $rows = DB::table('stocks')
            ->where('stockCondition', 'used')
            ->whereNotIn('stockPool', ['available', 'in_custody'])
            ->where('quantity', '>', 0)
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get();

        foreach ($rows as $row) {
            try {
                DB::transaction(function () use ($row, &$moved) {
                    $qty = (float) $row->quantity;
                    if ($qty <= 0) {
                        return;
                    }

                    $goodRow = $this->findOrCreatePoolRow($row, 'good', $row->stockPool);
                    $this->moveQuantity((int) $row->id, (int) $goodRow->id, $qty);
                    $this->softDeleteStockRow((int) $row->id);

                    $moved++;
                });
            } catch (\Throwable $e) {
                $problems[] = "stock #{$row->id}: {$e->getMessage()}";
                Log::warning('[used-convergence] pass B failed for stock ' . $row->id, [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::info('[used-convergence] pass B complete', ['rowsMoved' => $moved, 'problems' => $problems]);
    }

    /**
     * Pass C: used + in_custody rows whose quantity exceeds the sum of their
     * active assignment balances get a sector custody for the uncovered gap.
     */
    private function passC_coverUncustodiedRows(): void
    {
        if (!Schema::hasTable('stock_custody_assignments')) {
            return;
        }

        $covered = 0;
        $problems = [];

        $rows = DB::table('stocks')
            ->where('stockCondition', 'used')
            ->where('stockPool', 'in_custody')
            ->where('quantity', '>', 0)
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get();

        foreach ($rows as $row) {
            try {
                DB::transaction(function () use ($row, &$covered) {
                    $assigned = (float) DB::table('stock_custody_assignments')
                        ->where('stockId', $row->id)
                        ->whereIn('status', ['active', 'partially_returned'])
                        ->whereNull('deleted_at')
                        ->selectRaw('COALESCE(SUM("assignedQty" - COALESCE("returnedQty", 0)), 0) AS balance')
                        ->value('balance');

                    $gap = (float) $row->quantity - $assigned;
                    if ($gap <= 0.0001) {
                        return;
                    }

                    $this->createSectorCustody($row, $gap);
                    $covered++;
                });
            } catch (\Throwable $e) {
                $problems[] = "stock #{$row->id}: {$e->getMessage()}";
                Log::warning('[used-convergence] pass C failed for stock ' . $row->id, [
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::info('[used-convergence] pass C complete', ['rowsCovered' => $covered, 'problems' => $problems]);
    }

    /**
     * Pass D: any live `used` row still outside the in_custody pool after
     * passes A–C is zero/negative-quantity debris. Flip the pool in place
     * (stockPool is not the partition key) so the used <=> in_custody
     * invariant holds for every live row.
     */
    private function passD_normalizeLeftoverUsedRows(): void
    {
        // Rows whose (product, sector, batch, lot, used, in_custody) identity
        // is already taken would violate unique_stock_location_pool if the
        // pool were flipped — they carry no quantity, so soft-delete them.
        $deleted = DB::update(<<<'SQL'
            UPDATE stocks s
            SET deleted_at = now(), updated_at = now()
            WHERE s."stockCondition" = 'used'
              AND s."stockPool" <> 'in_custody'
              AND s.deleted_at IS NULL
              AND EXISTS (
                  SELECT 1 FROM stocks t
                  WHERE t."productId" = s."productId"
                    AND t."sectorId" = s."sectorId"
                    AND t."batchNo" IS NOT DISTINCT FROM s."batchNo"
                    AND t."lotNo" IS NOT DISTINCT FROM s."lotNo"
                    AND t."stockCondition" = 'used'
                    AND t."stockPool" = 'in_custody'
                    AND t.deleted_at IS NULL
                    AND t.id <> s.id
              )
        SQL);

        $count = DB::table('stocks')
            ->where('stockCondition', 'used')
            ->where('stockPool', '!=', 'in_custody')
            ->whereNull('deleted_at')
            ->count();

        if ($count > 0) {
            DB::table('stocks')
                ->where('stockCondition', 'used')
                ->where('stockPool', '!=', 'in_custody')
                ->whereNull('deleted_at')
                ->update([
                    'stockPool' => 'in_custody',
                    'status' => 'reserved',
                    'lastMovementAt' => now(),
                    'lastMovementType' => 'used_convergence',
                    'updated_at' => now(),
                ]);
        }

        Log::info('[used-convergence] pass D complete', [
            'rowsSoftDeleted' => $deleted,
            'rowsFlipped' => $count,
        ]);
    }

    /**
     * Find an existing live stocks row for the same identity under the target
     * condition/pool (no creation).
     */
    private function findPoolRow(object $source, string $condition, string $pool): ?object
    {
        $batchNo = isset($source->batchNo) && $source->batchNo !== '' ? $source->batchNo : null;
        $lotNo = isset($source->lotNo) && $source->lotNo !== '' ? $source->lotNo : null;

        return DB::table('stocks')
            ->where('companyId', $source->companyId)
            ->where('productId', $source->productId)
            ->where('sectorId', $source->sectorId)
            ->where('batchNo', $batchNo)
            ->where('lotNo', $lotNo)
            ->where('stockCondition', $condition)
            ->where('stockPool', $pool)
            ->whereNull('deleted_at')
            ->lockForUpdate()
            ->first();
    }

    /**
     * Find or create the sibling stocks row for the same identity under the
     * target condition/pool. Mirrors StockPoolService::findOrCreatePoolRow.
     */
    private function findOrCreatePoolRow(object $source, string $condition, string $pool): object
    {
        $existing = $this->findPoolRow($source, $condition, $pool);
        if ($existing) {
            return $existing;
        }

        $batchNo = isset($source->batchNo) && $source->batchNo !== '' ? $source->batchNo : null;
        $lotNo = isset($source->lotNo) && $source->lotNo !== '' ? $source->lotNo : null;

        $status = match ($pool) {
            'available' => 'available',
            'quarantine' => 'quarantine',
            'qc_failed' => 'in_qc',
            'in_custody' => 'reserved',
            default => 'available',
        };

        $id = DB::table('stocks')->insertGetId([
            'productId' => $source->productId,
            'sectorId' => $source->sectorId,
            'companyId' => $source->companyId,
            'batchNo' => $batchNo,
            'lotNo' => $lotNo,
            'serialNo' => $source->serialNo ?? null,
            'manufactureDate' => $source->manufactureDate ?? null,
            'expiryDate' => $source->expiryDate ?? null,
            'uomId' => $source->uomId ?? null,
            'quantity' => 0,
            'reservedQty' => 0,
            'availableQty' => 0,
            'inTransitQty' => 0,
            'onOrderQty' => 0,
            'unitCost' => (float) ($source->unitCost ?? 0),
            'totalValue' => 0,
            'status' => $status,
            'stockCondition' => $condition,
            'stockPool' => $pool,
            'acquiredAt' => $source->acquiredAt ?? now()->toDateString(),
            'originalUnitCost' => (float) ($source->originalUnitCost ?? $source->unitCost ?? 0),
            'bookValue' => 0,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return DB::table('stocks')->where('id', $id)->lockForUpdate()->first();
    }

    /**
     * Move quantity/value between two stock rows (GREATEST clamps; mirrors the
     * prior custody-backfill migration).
     */
    private function moveQuantity(int $fromId, int $toId, float $qty): void
    {
        $from = DB::table('stocks')->where('id', $fromId)->lockForUpdate()->first();
        if (!$from) {
            return;
        }

        $unitCost = (float) ($from->unitCost ?? 0);
        $valueMoved = $qty * $unitCost;
        $bookPerUnit = (float) $from->quantity > 0
            ? (float) ($from->bookValue ?? $from->totalValue ?? 0) / (float) $from->quantity
            : $unitCost;
        $bookMoved = $bookPerUnit * $qty;

        DB::table('stocks')->where('id', $fromId)->update([
            'quantity' => DB::raw('GREATEST(COALESCE(quantity, 0) - ' . $qty . ', 0)'),
            'availableQty' => DB::raw('GREATEST(COALESCE("availableQty", 0) - ' . $qty . ', 0)'),
            'totalValue' => DB::raw('GREATEST(COALESCE("totalValue", 0) - ' . $valueMoved . ', 0)'),
            'bookValue' => DB::raw('GREATEST(COALESCE("bookValue", 0) - ' . $bookMoved . ', 0)'),
            'lastMovementAt' => now(),
            'lastMovementType' => 'used_convergence',
            'updated_at' => now(),
        ]);

        DB::table('stocks')->where('id', $toId)->update([
            'quantity' => DB::raw('COALESCE(quantity, 0) + ' . $qty),
            'availableQty' => DB::raw('COALESCE("availableQty", 0) + ' . $qty),
            'totalValue' => DB::raw('COALESCE("totalValue", 0) + ' . $valueMoved),
            'bookValue' => DB::raw('COALESCE("bookValue", 0) + ' . $bookMoved),
            'lastMovementAt' => now(),
            'lastMovementType' => 'used_convergence',
            'updated_at' => now(),
        ]);
    }

    private function softDeleteStockRow(int $stockId): void
    {
        DB::table('stocks')->where('id', $stockId)->update([
            'deleted_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /**
     * Create a `custodyType='sector'` assignment covering the given quantity on
     * the (used + in_custody) stock row. The holder is the row's own sector —
     * the stock physically remains in that sector under sector custody.
     */
    private function createSectorCustody(object $stockRow, float $qty): void
    {
        DB::table('stock_custody_assignments')->insert([
            'companyId' => $stockRow->companyId,
            'custodyType' => 'sector',
            'custodyHolderId' => $stockRow->sectorId,
            'productId' => $stockRow->productId,
            'sectorId' => $stockRow->sectorId,
            'stockId' => $stockRow->id,
            'batchNo' => isset($stockRow->batchNo) && $stockRow->batchNo !== '' ? $stockRow->batchNo : null,
            'lotNo' => isset($stockRow->lotNo) && $stockRow->lotNo !== '' ? $stockRow->lotNo : null,
            'serialNo' => $stockRow->serialNo ?? null,
            'assignedQty' => $qty,
            'returnedQty' => 0,
            'uomId' => $stockRow->uomId ?? null,
            'unitCost' => (float) ($stockRow->unitCost ?? 0),
            'bookValue' => $qty * (float) ($stockRow->unitCost ?? 0),
            'stockCondition' => 'used',
            'status' => 'active',
            'assignedAt' => now(),
            'sourceDocumentType' => 'UsedStockConvergence',
            'sourceDocumentId' => null,
            'assignedBy' => $this->systemUserId,
            'remarks' => 'Auto-created by used-stock convergence migration (used = custody).',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
};
