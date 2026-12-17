<?php

namespace App\Console\Commands;

use App\Models\MaterialIssue;
use App\Models\MaterialIssueItem;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\StockLedger;
use App\Services\StockService;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * One-time repair for vehicle material issues whose `issue_used_in` custody
 * stock rows were parked in a foreign sector.
 *
 * material_issues.vehicleId stores the external transport-API id, but
 * MaterialIssueService::resolveIssueDestinationSector() resolved it through
 * Vehicle::whereKey() — the local vehicles.id PK space — so any collision
 * with an unrelated local vehicle row landed the used + in_custody stock,
 * its ledger row, and the custody assignment in that vehicle's sectorId
 * (mostly "Transport (Farm)") instead of the issuing sector.
 *
 * The fix keeps vehicle-issue custody in the issuing sector; this command
 * re-homes the corrupted rows: it moves the still-outstanding in-custody
 * quantity back to the source sector's used + in_custody stock row and
 * re-points the ledger rows, custody assignments, and item.usedStockId.
 *
 * Idempotent: already-correct rows have ledger.sectorId == issue.sectorId
 * and are skipped, so re-runs are safe.
 */
class RepairVehicleIssueCustodySector extends Command
{
    protected $signature = 'scm:repair-vehicle-issue-custody-sector
                            {--issue= : Repair a single material_issues.id}
                            {--apply : Persist the repairs instead of reporting them}';

    protected $description = 'Re-home issue_used_in stock/custody rows that vehicle issues parked in a foreign sector back to the issuing sector';

    public function handle(StockService $stockService): int
    {
        $apply = (bool) $this->option('apply');
        $onlyIssue = $this->option('issue');

        $corrupted = $this->corruptedLedgerRows($onlyIssue);

        if ($corrupted->isEmpty()) {
            $this->info('No mis-sectored issue_used_in rows found for vehicle issues.');
            return self::SUCCESS;
        }

        $this->warn(sprintf('Found %d mis-sectored issue_used_in ledger row(s).', $corrupted->count()));

        $stats = [
            'ledger_rows' => 0,
            'items_repointed' => 0,
            'assignments_repointed' => 0,
            'assignments_no_stock' => 0,
            'qty_moved' => 0.0,
            'skipped' => 0,
        ];
        $warnings = [];

        $runner = function () use ($corrupted, $apply, $stockService, &$stats, &$warnings) {
            // Group per (issue, corrupted stock row): a destination stock row
            // can aggregate several ledger rows, but only under one issue and
            // one product (stock identity includes productId).
            foreach ($corrupted->groupBy(fn ($r) => $r->documentId . ':' . $r->stockId) as $group) {
                $this->repairGroup($group, $apply, $stockService, $stats, $warnings);
            }
        };

        if ($apply) {
            DB::transaction($runner);
        } else {
            $runner();
        }

        $this->info(sprintf(
            '%s ledger_rows=%d items=%d assignments=%d qty_moved=%.4f skipped=%d',
            $apply ? '[applied]' : '[dry-run]',
            $stats['ledger_rows'],
            $stats['items_repointed'],
            $stats['assignments_repointed'],
            $stats['qty_moved'],
            $stats['skipped']
        ));

        foreach ($warnings as $warning) {
            $this->warn($warning);
        }

        // Report return/reversal legs that may also carry the wrong sector —
        // return-sector overrides can't be reconstructed post-hoc, so these
        // are listed for manual review only.
        $strayLegs = $this->strayMovementLegs($corrupted->pluck('documentId')->unique()->all());
        if ($strayLegs->isNotEmpty()) {
            $this->warn(sprintf('%d return/reversal ledger leg(s) still carry a non-source sector — review manually:', $strayLegs->count()));
            foreach ($strayLegs->take(20) as $leg) {
                $this->line(sprintf(
                    '  ledger #%d issue #%d %s productId=%d sectorId=%s qty=%.4f',
                    $leg->id,
                    $leg->documentId,
                    $leg->transactionType,
                    $leg->productId,
                    $leg->sectorId,
                    (float) $leg->outQty + (float) $leg->inQty
                ));
            }
        }

        if (!$apply) {
            $this->info('Dry-run complete. Re-run with --apply to persist.');
        }

        return self::SUCCESS;
    }

    /**
     * issue_used_in ledger rows whose sector differs from the parent
     * vehicle-issue's source sector — the corruption signature.
     */
    private function corruptedLedgerRows(?int $onlyIssue): Collection
    {
        return StockLedger::query()
            ->join('material_issues as mi', function ($join) {
                $join->on('mi.id', '=', 'stock_ledgers.documentId')
                    ->where('mi.issueType', 'vehicle');
            })
            ->where('stock_ledgers.documentType', MaterialIssue::class)
            ->where('stock_ledgers.transactionType', 'issue_used_in')
            ->whereColumn('stock_ledgers.sectorId', '<>', 'mi.sectorId')
            ->when($onlyIssue, fn ($q) => $q->where('mi.id', $onlyIssue))
            ->orderBy('stock_ledgers.id')
            ->get(['stock_ledgers.*', 'mi.sectorId as correctSectorId']);
    }

    private function repairGroup(Collection $group, bool $apply, StockService $stockService, array &$stats, array &$warnings): void
    {
        $issueId = (int) $group->first()->documentId;
        $wrongStockId = (int) $group->first()->stockId;
        $correctSectorId = (int) $group->first()->correctSectorId;
        $productId = (int) $group->first()->productId;

        // Soft-deleted issues still own stock/custody rows that must be
        // re-homed; without trashed rows the repair would only fix the ledger
        // leg and silently leave the stock and assignment behind.
        $issue = MaterialIssue::withTrashed()->find($issueId);
        $wrongStock = Stock::query()->whereKey($wrongStockId)->first();

        if (!$issue || !$wrongStock) {
            $stats['skipped'] += $group->count();
            $warnings[] = "issue #{$issueId} stock #{$wrongStockId}: missing parent row — only ledger sectorIds will be " . ($apply ? 'repointed' : 'reported');
            if ($apply) {
                foreach ($group as $row) {
                    StockLedger::query()->whereKey($row->id)->update(['sectorId' => $correctSectorId]);
                }
            }
            $stats['ledger_rows'] += $group->count();
            return;
        }

        // Still-live custody assignments sitting on the wrong-sector row.
        $assignments = StockCustodyAssignment::query()
            ->where('sourceDocumentType', MaterialIssue::class)
            ->where('sourceDocumentId', $issueId)
            ->where('productId', $productId)
            ->where('stockId', $wrongStockId)
            ->get();

        $outstanding = (float) $assignments->sum(fn ($a) => max(0.0, (float) $a->assignedQty - (float) $a->returnedQty));
        $moveQty = min($outstanding, (float) $wrongStock->availableQty);

        $target = null;
        $movedQty = 0.0;
        if ($moveQty > 0.0001) {
            if ($apply) {
                $target = $this->moveCustodyStock($wrongStock, $correctSectorId, $moveQty, $stockService);
                // getOrCreateStock returns the same row when it is already in
                // the issuing sector; nothing moved in that case.
                $movedQty = ($target && (int) $target->id === (int) $wrongStock->id) ? 0.0 : $moveQty;
            } else {
                $movedQty = $moveQty;
            }
            $stats['qty_moved'] += $movedQty;
        }

        $this->line(sprintf(
            'issue #%d product #%d stock #%d sector %d -> %d (outstanding %.4f%s)',
            $issueId,
            $productId,
            $wrongStockId,
            (int) $group->first()->sectorId,
            $correctSectorId,
            $movedQty,
            $apply ? ' moved' : ' would move'
        ));

        if (!$apply) {
            $stats['ledger_rows'] += $group->count();
            $stats['items_repointed'] += MaterialIssueItem::query()
                ->where('issueId', $issueId)
                ->where('usedStockId', $wrongStockId)
                ->count();
            $stats['assignments_repointed'] += $assignments->count();
            return;
        }

        // Ledger rows: correct sector attribution; repoint stockId only when
        // stock actually moved to a new row.
        foreach ($group as $row) {
            $update = ['sectorId' => $correctSectorId];
            if ($target) {
                $update['stockId'] = $target->id;
            }
            StockLedger::query()->whereKey($row->id)->update($update);
            $stats['ledger_rows']++;
        }

        // Items whose usedStockId pointed at the wrong-sector row.
        if ($target) {
            $stats['items_repointed'] += MaterialIssueItem::query()
                ->where('issueId', $issueId)
                ->where('usedStockId', $wrongStockId)
                ->update(['usedStockId' => $target->id]);
        }

        // Custody assignments: always fix the sector attribution; repoint the
        // backing stock row only for ones that still hold live quantity.
        foreach ($assignments as $assignment) {
            $assignmentOutstanding = max(0.0, (float) $assignment->assignedQty - (float) $assignment->returnedQty);

            // Without a target row the backing stock stays in the foreign
            // sector. Rewriting only the assignment's sector would leave the
            // pair inconsistent, so leave live assignments untouched.
            if (!$target && $assignmentOutstanding > 0.0001) {
                $stats['skipped']++;
                $warnings[] = sprintf(
                    'issue #%d assignment #%d: no quantity to move - sector/stock pair left unchanged',
                    $issueId,
                    $assignment->id
                );
                continue;
            }

            $update = ['sectorId' => $correctSectorId];
            if ($target && $assignmentOutstanding > 0.0001) {
                $update['stockId'] = $target->id;
            }
            $assignment->update($update);
            $stats['assignments_repointed']++;
        }

        if ($assignments->isEmpty()) {
            $stats['assignments_no_stock']++;
            $warnings[] = "issue #{$issueId} product #{$productId}: no custody assignment found — in-row sector fixed, stock row left in place";
        }

        if ($outstanding > 0.0001 && $moveQty < $outstanding - 0.0001) {
            $warnings[] = sprintf(
                'issue #%d stock #%d: moved %.4f of %.4f outstanding — wrong-sector row lacked quantity (already drained)',
                $issueId,
                $wrongStockId,
                $moveQty,
                $outstanding
            );
        }
    }

    /**
     * Move quantity between two used + in_custody stock rows without writing
     * new ledger legs — this is a correction of already-written history, not
     * a new stock movement.
     */
    private function moveCustodyStock(Stock $wrongStock, int $correctSectorId, float $qty, StockService $stockService): Stock
    {
        $target = $stockService->getOrCreateStock([
            'productId' => $wrongStock->productId,
            'sectorId' => $correctSectorId,
            'companyId' => $wrongStock->companyId,
            'batchNo' => $wrongStock->batchNo,
            'lotNo' => $wrongStock->lotNo,
            'serialNo' => $wrongStock->serialNo,
            'uomId' => $wrongStock->uomId,
            'unitCost' => (float) ($wrongStock->unitCost ?? 0),
            'originalUnitCost' => (float) ($wrongStock->originalUnitCost ?? $wrongStock->unitCost ?? 0),
            'expiryDate' => $wrongStock->expiryDate,
            'acquiredAt' => $wrongStock->acquiredAt,
            'stockCondition' => Stock::CONDITION_USED,
            'stockPool' => Stock::POOL_IN_CUSTODY,
            'status' => 'reserved',
        ]);

        // Partially repaired history can leave the stock row already in the
        // issuing sector; getOrCreateStock then returns the same row, and the
        // decrement/increment below would inflate its quantity.
        if ((int) $target->id === (int) $wrongStock->id) {
            return $target;
        }

        $unitCost = (float) ($wrongStock->unitCost ?? 0);

        $wrongStock->quantity = max(0.0, (float) $wrongStock->quantity - $qty);
        $wrongStock->availableQty = max(0.0, (float) $wrongStock->availableQty - $qty);
        $wrongStock->totalValue = round((float) $wrongStock->quantity * $unitCost, 4);
        $wrongStock->bookValue = round((float) $wrongStock->quantity * $unitCost, 4);
        $wrongStock->save();

        $target->quantity = (float) $target->quantity + $qty;
        $target->availableQty = (float) $target->availableQty + $qty;
        $target->totalValue = round((float) $target->quantity * $unitCost, 4);
        $target->bookValue = round((float) $target->quantity * $unitCost, 4);
        if (($target->status ?? null) !== 'reserved') {
            $target->status = 'reserved';
        }
        $target->save();

        return $target;
    }

    /**
     * Ledger legs tied to corrupted vehicle issues that may carry a foreign
     * sector — returns/reversals can have intentionally different sectors,
     * so these are reported, never auto-fixed.
     */
    private function strayMovementLegs(array $issueIds): Collection
    {
        if (empty($issueIds)) {
            return collect();
        }

        return StockLedger::query()
            ->join('material_issues as mi', function ($join) {
                $join->on('mi.id', '=', 'stock_ledgers.documentId')
                    ->where('mi.issueType', 'vehicle');
            })
            ->where('stock_ledgers.documentType', MaterialIssue::class)
            ->whereIn('stock_ledgers.documentId', $issueIds)
            ->whereIn('stock_ledgers.transactionType', ['custody_out', 'return_in', 'issue_reversal_out'])
            ->whereColumn('stock_ledgers.sectorId', '<>', 'mi.sectorId')
            ->orderBy('stock_ledgers.id')
            ->get(['stock_ledgers.*']);
    }
}
