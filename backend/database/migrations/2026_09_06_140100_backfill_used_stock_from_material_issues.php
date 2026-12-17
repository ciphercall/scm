<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

return new class extends Migration
{
    public function up(): void
    {
        $stockService = app(\App\Services\StockService::class);
        $custodyService = app(\App\Services\CustodyService::class);

        $issues = DB::table('material_issues')
            ->whereIn('status', ['issued', 'partially_issued', 'completed'])
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get();

        foreach ($issues as $issue) {
            $items = DB::table('material_issue_items')
                ->where('issueId', $issue->id)
                ->where('issuedQty', '>', 0)
                ->whereNull('usedStockId')
                ->get();

            foreach ($items as $item) {
                $sourceStock = \App\Models\Stock::find($item->stockId);
                if (!$sourceStock) {
                    Log::warning('Backfill material issue skipped: source stock not found', [
                        'issueId' => $issue->id,
                        'itemId' => $item->id,
                        'stockId' => $item->stockId,
                    ]);
                    continue;
                }

                $destinationSectorId = $this->resolveDestinationSector($issue, $item);
                if (!$destinationSectorId) {
                    Log::warning('Backfill material issue skipped: destination sector not resolved', [
                        'issueId' => $issue->id,
                        'itemId' => $item->id,
                    ]);
                    continue;
                }

                $baseUomId = (int) (\App\Models\Product::query()->whereKey($item->productId)->value('unitId') ?? $sourceStock->uomId);

                try {
                    $usedStock = $stockService->addStock([
                        'productId' => $item->productId,
                        'sectorId' => $destinationSectorId,
                        'companyId' => $issue->companyId,
                        'batchNo' => $sourceStock->batchNo,
                        'lotNo' => $sourceStock->lotNo,
                        'serialNo' => $sourceStock->serialNo,
                        'uomId' => $baseUomId,
                        'baseQuantity' => (float) $item->issuedQty,
                        'unitCost' => (float) ($item->unitCost ?? $sourceStock->unitCost ?? 0),
                        'stockCondition' => \App\Models\Stock::CONDITION_USED,
                        'stockPool' => \App\Models\Stock::POOL_AVAILABLE,
                        'transactionType' => 'issue_used_in',
                        'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
                        'documentType' => \App\Models\MaterialIssue::class,
                        'documentId' => $issue->id,
                        'createdBy' => $issue->issuedBy ?? $issue->createdBy,
                        'usage' => 'issue',
                        'lastMovementType' => 'issue',
                    ]);

                    DB::table('material_issue_items')
                        ->where('id', $item->id)
                        ->update(['usedStockId' => $usedStock->id]);

                    $this->backfillCustody($issue, $item, $usedStock, $baseUomId, $custodyService);
                } catch (\Throwable $e) {
                    Log::error('Backfill material issue item failed', [
                        'issueId' => $issue->id,
                        'itemId' => $item->id,
                        'error' => $e->getMessage(),
                    ]);
                }
            }
        }
    }

    private function resolveDestinationSector(object $issue, object $item): ?int
    {
        if ($issue->issueType === 'sector') {
            return (int) ($issue->issueTypeId ?? $issue->sectorId);
        }

        $type = $issue->issueType;
        $holderId = null;

        switch ($type) {
            case 'vehicle':
                $holderId = $issue->vehicleId;
                $model = \App\Models\Vehicle::class;
                break;
            case 'project':
                $holderId = $issue->projectId;
                $model = \App\Models\Project::class;
                break;
            case 'flock':
                $holderId = $issue->flockId;
                $model = \App\Models\FlockInfo::class;
                break;
            case 'employee':
            case 'department':
            default:
                return (int) $issue->sectorId;
        }

        if ($holderId && $model) {
            $sectorId = $model::query()->whereKey($holderId)->value('sectorId');
            if ($sectorId) {
                return (int) $sectorId;
            }
        }

        return (int) $issue->sectorId;
    }

    private function backfillCustody(object $issue, object $item, \App\Models\Stock $usedStock, int $baseUomId, \App\Services\CustodyService $custodyService): void
    {
        if ($issue->issueType === 'sector') {
            return;
        }

        $holder = $this->resolveHolder($issue);
        if (!$holder) {
            return;
        }

        try {
            $custodyService->assign([
                'companyId' => $issue->companyId,
                'custodyType' => $holder['type'],
                'custodyHolderId' => $holder['id'],
                'stockId' => $usedStock->id,
                'assignedQty' => (float) $item->issuedQty,
                'uomId' => $baseUomId,
                'unitCost' => (float) $usedStock->unitCost,
                'assignedBy' => $issue->issuedBy ?? $issue->createdBy,
                'sourceDocumentType' => \App\Models\MaterialIssue::class,
                'sourceDocumentId' => $issue->id,
                'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
                'skipStockDeduction' => true,
                'hybridSectorUsed' => false,
                'remarks' => 'Backfilled from existing material issue',
            ]);
        } catch (\Throwable $e) {
            Log::warning('Backfill custody creation skipped', [
                'issueId' => $issue->id,
                'itemId' => $item->id,
                'error' => $e->getMessage(),
            ]);
        }
    }

    private function resolveHolder(object $issue): ?array
    {
        return match ($issue->issueType) {
            'employee' => $issue->employeeId ? ['type' => 'employee', 'id' => (int) $issue->employeeId] : null,
            'vehicle' => $issue->vehicleId ? ['type' => 'vehicle', 'id' => (int) $issue->vehicleId] : null,
            'department' => $issue->departmentId ? ['type' => 'department', 'id' => (int) $issue->departmentId] : null,
            'project' => $issue->projectId ? ['type' => 'project', 'id' => (int) $issue->projectId] : null,
            'flock' => $issue->flockId ? ['type' => 'flock', 'id' => (int) $issue->flockId] : null,
            default => null,
        };
    }

    public function down(): void
    {
        // Not reversible; backfill is idempotent when re-run.
    }
};
