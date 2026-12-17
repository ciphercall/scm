<?php

namespace App\Console\Commands;

use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Services\StockService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class RepairOrphanedCustodyStock extends Command
{
    protected $signature = 'scm:repair-orphaned-custody-stock {--apply : Persist the repairs instead of reporting them}';

    protected $description = 'Detect and optionally repair custody assignments whose stock row is missing or soft-deleted';

    public function handle(StockService $stockService): int
    {
        $apply = $this->option('apply');

        $orphans = StockCustodyAssignment::query()
            ->withTrashed()
            ->whereIn('status', ['active', 'partially_returned'])
            ->where(function ($q) {
                $q->whereNull('stockId')
                    ->orWhereNotExists(function ($sub) {
                        $sub->selectRaw('1')
                            ->from('stocks')
                            ->whereColumn('stocks.id', 'stock_custody_assignments.stockId')
                            ->whereNull('stocks.deleted_at');
                    });
            })
            ->get();

        if ($orphans->isEmpty()) {
            $this->info('No orphaned custody assignments found.');
            return self::SUCCESS;
        }

        $this->warn("Found {$orphans->count()} orphaned custody assignment(s).");

        $repaired = 0;

        DB::transaction(function () use ($orphans, $apply, $stockService, &$repaired) {
            foreach ($orphans as $assignment) {
                $balance = $assignment->balanceQty();
                if ($balance <= 0) {
                    $this->line("Skipping assignment #{$assignment->id}: zero balance.");
                    continue;
                }

                $existingStock = $assignment->stockId
                    ? Stock::withTrashed()->whereKey($assignment->stockId)->first()
                    : null;

                if ($existingStock && $existingStock->trashed()) {
                    $this->line("Assignment #{$assignment->id} points to soft-deleted stock #{$existingStock->id}.");
                } elseif ($existingStock) {
                    $this->line("Assignment #{$assignment->id} points to missing stock #{$assignment->stockId}.");
                } else {
                    $this->line("Assignment #{$assignment->id} has no linked stock row.");
                }

                $stock = $this->resolveOrCreateStock($assignment, $stockService, $apply);

                if ($stock) {
                    if ($apply) {
                        $assignment->update(['stockId' => $stock->id]);
                        $this->info("Repaired assignment #{$assignment->id} -> stock #{$stock->id}.");
                    } else {
                        $this->info("Would repair assignment #{$assignment->id} -> stock #{$stock->id}.");
                    }
                    $repaired++;
                } else {
                    $this->error("Could not resolve a stock row for assignment #{$assignment->id}.");
                }
            }
        });

        if ($apply) {
            $this->info("Repaired {$repaired} assignment(s).");
        } else {
            $this->info("Dry-run complete. {$repaired} assignment(s) would be repaired. Use --apply to persist.");
        }

        return self::SUCCESS;
    }

    private function resolveOrCreateStock(StockCustodyAssignment $assignment, StockService $stockService, bool $apply): ?Stock
    {
        $condition = $assignment->stockCondition ?: Stock::CONDITION_USED;
        // Repaired backing rows belong to the in_custody pool so they never
        // inflate the sector's available stock.
        $pool = Stock::POOL_IN_CUSTODY;

        $identity = [
            'productId' => $assignment->productId,
            'sectorId' => $assignment->sectorId,
            'companyId' => $assignment->companyId,
            'batchNo' => $assignment->batchNo,
            'lotNo' => $assignment->lotNo,
            'stockCondition' => $condition,
            'stockPool' => $pool,
        ];

        $activeStock = Stock::query()
            ->where($identity)
            ->first();

        if ($activeStock) {
            $balance = $assignment->balanceQty();
            $shortfall = max(0, $balance - $activeStock->getAvailableQty());

            if ($shortfall > 0 && $apply) {
                $stockService->addStock([
                    ...$identity,
                    'quantity' => $shortfall,
                    'unitCost' => (float) ($activeStock->unitCost ?: 0),
                    'transactionType' => 'custody_in',
                    'referenceNo' => 'CUSTODY-REPAIR-' . $assignment->id . '-' . now()->format('YmdHis'),
                    'createdBy' => null,
                    'usage' => 'issue',
                ]);
            }

            return $activeStock->fresh();
        }

        $trashedStock = Stock::withTrashed()
            ->where($identity)
            ->first();

        if ($trashedStock) {
            $balance = $assignment->balanceQty();
            $shortfall = max(0, $balance - (float) $trashedStock->quantity);

            if ($apply) {
                $trashedStock->restore();

                if ($shortfall > 0) {
                    $stockService->addStock([
                        ...$identity,
                        'quantity' => $shortfall,
                        'unitCost' => (float) ($trashedStock->unitCost ?: 0),
                        'transactionType' => 'custody_in',
                        'referenceNo' => 'CUSTODY-REPAIR-' . $assignment->id . '-' . now()->format('YmdHis'),
                        'createdBy' => null,
                        'usage' => 'issue',
                    ]);
                }
            }

            return $trashedStock->fresh();
        }

        if ($apply) {
            $created = $stockService->addStock([
                ...$identity,
                'quantity' => $balance,
                'unitCost' => 0,
                'transactionType' => 'custody_in',
                'referenceNo' => 'CUSTODY-REPAIR-' . $assignment->id . '-' . now()->format('YmdHis'),
                'createdBy' => null,
                'usage' => 'issue',
            ]);

            return $created;
        }

        return null;
    }
}
