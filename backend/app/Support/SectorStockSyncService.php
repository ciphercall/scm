<?php

namespace App\Support;

use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\Unit;
use App\Services\StockService;
use Illuminate\Support\Facades\DB;

class SectorStockSyncService
{
    private ?int $defaultAssignedBy = null;

    public function syncStockRow(
        StockService $stockService,
        Product $product,
        Sector $sector,
        int $companyId,
        float $goodQty,
        float $usedQty,
        string $movementType = 'sector_stock_import_set',
        ?string $batchNo = null,
        ?string $lotNo = null,
        ?string $serialNo = null,
    ): void {
        $unit = $product->unitId
            ? Unit::query()->find($product->unitId)
            : null;
        if (! $unit) {
            throw new \RuntimeException('product has no unitId; cannot set stock uom');
        }
        $unitCost = (float) ($product->basePrice ?? 0);

        $this->syncConditionRow(
            $stockService,
            $product,
            $sector,
            $companyId,
            $unit,
            $goodQty,
            $unitCost,
            Stock::CONDITION_GOOD,
            $movementType,
            $batchNo,
            $lotNo,
            $serialNo,
        );
        $this->syncConditionRow(
            $stockService,
            $product,
            $sector,
            $companyId,
            $unit,
            $usedQty,
            $unitCost,
            Stock::CONDITION_USED,
            $movementType,
            $batchNo,
            $lotNo,
            $serialNo,
        );
    }

    public function syncGoodOnly(
        StockService $stockService,
        Product $product,
        Sector $sector,
        int $companyId,
        float $qty,
        string $movementType = 'sheet_import_set',
        ?string $batchNo = null,
        ?string $lotNo = null,
        ?string $serialNo = null,
    ): void {
        $unit = $product->unitId
            ? Unit::query()->find($product->unitId)
            : null;
        if (! $unit) {
            throw new \RuntimeException('product has no unitId; cannot set stock uom');
        }
        $unitCost = (float) ($product->basePrice ?? 0);
        $this->syncConditionRow(
            $stockService,
            $product,
            $sector,
            $companyId,
            $unit,
            $qty,
            $unitCost,
            Stock::CONDITION_GOOD,
            $movementType,
            $batchNo,
            $lotNo,
            $serialNo,
        );
    }

    private function syncConditionRow(
        StockService $stockService,
        Product $product,
        Sector $sector,
        int $companyId,
        Unit $unit,
        float $qty,
        float $unitCost,
        string $condition,
        string $movementType,
        ?string $batchNo = null,
        ?string $lotNo = null,
        ?string $serialNo = null,
    ): void {
        if ($condition === Stock::CONDITION_USED) {
            $this->syncUsedCustodyRow(
                $stockService,
                $product,
                $sector,
                $companyId,
                $unit,
                $qty,
                $unitCost,
                $movementType,
                $batchNo,
                $lotNo,
                $serialNo,
            );

            return;
        }

        $stock = $stockService->getOrCreateStock([
            'productId' => $product->id,
            'sectorId' => $sector->id,
            'companyId' => $companyId,
            'uomId' => $unit->id,
            'unitCost' => $unitCost,
            'stockCondition' => $condition,
            'stockPool' => Stock::POOL_AVAILABLE,
            'status' => 'available',
            'batchNo' => $batchNo,
            'lotNo' => $lotNo,
            'serialNo' => $serialNo,
        ]);

        $stock->quantity = $qty;
        $stock->reservedQty = min((float) ($stock->reservedQty ?? 0), $qty);
        $stock->availableQty = max(0, $qty - (float) $stock->reservedQty);
        $stock->unitCost = $unitCost;
        $stock->totalValue = $qty * $unitCost;
        $stock->bookValue = $qty * $unitCost;
        $stock->uomId = $unit->id;
        $stock->stockCondition = $condition;
        $stock->stockPool = Stock::POOL_AVAILABLE;
        $stock->status = 'available';
        if ($qty > 0) {
            $stock->acquiredAt = $stock->acquiredAt ?? now()->toDateString();
            $stock->originalUnitCost = $stock->originalUnitCost ?? $unitCost;
        }
        $stock->lastMovementType = $movementType;
        $stock->lastMovementAt = now();
        $stock->save();

        // Per-serial registry: import serials are authoritative for this row.
        if (!empty($serialNo)) {
            app(\App\Services\ProductSerialService::class)->syncListToStock($stock, (string) $serialNo);
        }
    }

    private function syncUsedCustodyRow(
        StockService $stockService,
        Product $product,
        Sector $sector,
        int $companyId,
        Unit $unit,
        float $qty,
        float $unitCost,
        string $movementType,
        ?string $batchNo = null,
        ?string $lotNo = null,
        ?string $serialNo = null,
    ): void {
        $stock = $stockService->getOrCreateStock([
            'productId' => $product->id,
            'sectorId' => $sector->id,
            'companyId' => $companyId,
            'uomId' => $unit->id,
            'unitCost' => $unitCost,
            'stockCondition' => Stock::CONDITION_USED,
            'stockPool' => Stock::POOL_IN_CUSTODY,
            'status' => 'reserved',
            'batchNo' => $batchNo,
            'lotNo' => $lotNo,
            'serialNo' => $serialNo,
        ]);

        $stock->quantity = $qty;
        $stock->reservedQty = min((float) ($stock->reservedQty ?? 0), $qty);
        $stock->availableQty = max(0, $qty - (float) $stock->reservedQty);
        $stock->unitCost = $unitCost;
        $stock->totalValue = $qty * $unitCost;
        $stock->bookValue = $qty * $unitCost;
        $stock->uomId = $unit->id;
        $stock->stockCondition = Stock::CONDITION_USED;
        $stock->stockPool = Stock::POOL_IN_CUSTODY;
        $stock->status = 'reserved';
        if ($qty > 0) {
            $stock->acquiredAt = $stock->acquiredAt ?? now()->toDateString();
            $stock->originalUnitCost = $stock->originalUnitCost ?? $unitCost;
        }
        $stock->lastMovementType = $movementType;
        $stock->lastMovementAt = now();
        $stock->save();

        // Per-serial registry: import serials are authoritative for this row.
        if (!empty($serialNo)) {
            app(\App\Services\ProductSerialService::class)->syncListToStock($stock, (string) $serialNo);
        }

        $this->syncSectorCustodyAssignment($stock, $unit, $qty);
    }

    private function syncSectorCustodyAssignment(Stock $stock, Unit $unit, float $qty): void
    {
        $assignedBy = $this->resolveDefaultAssignedBy();

        $identityScope = function ($query) use ($stock) {
            $query->where('custodyType', 'sector')
                ->where('custodyHolderId', $stock->sectorId)
                ->where('productId', $stock->productId)
                ->where('sectorId', $stock->sectorId)
                ->where('batchNo', $stock->batchNo)
                ->where('lotNo', $stock->lotNo)
                ->where('stockCondition', Stock::CONDITION_USED)
                ->whereIn('status', ['active', 'partially_returned'])
                ->whereNull('deleted_at');
        };

        $existing = StockCustodyAssignment::query()
            ->where($identityScope)
            ->where('sourceDocumentType', 'SectorStockImport')
            ->lockForUpdate()
            ->first();

        if (! $existing) {
            $existing = StockCustodyAssignment::query()
                ->where($identityScope)
                ->lockForUpdate()
                ->first();
        }

        if ($qty > 0) {
            $unitCost = (float) ($stock->unitCost ?? 0);

            if ($existing) {
                $returnedQty = (float) ($existing->returnedQty ?? 0);
                $existing->stockId = $stock->id;
                $existing->uomId = $unit->id;
                $existing->assignedQty = $qty + $returnedQty;
                $existing->unitCost = $unitCost;
                $existing->bookValue = $qty * $unitCost;
                $existing->status = $returnedQty > 0 ? 'partially_returned' : 'active';
                $existing->sourceDocumentType = 'SectorStockImport';
                $existing->sourceDocumentId = null;
                $existing->assignedBy = $existing->assignedBy ?? $assignedBy;
                $existing->save();

                return;
            }

            StockCustodyAssignment::query()->create([
                'companyId' => $stock->companyId,
                'custodyType' => 'sector',
                'custodyHolderId' => $stock->sectorId,
                'productId' => $stock->productId,
                'sectorId' => $stock->sectorId,
                'stockId' => $stock->id,
                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,
                'serialNo' => $stock->serialNo,
                'assignedQty' => $qty,
                'returnedQty' => 0,
                'uomId' => $unit->id,
                'unitCost' => $unitCost,
                'bookValue' => $qty * $unitCost,
                'stockCondition' => Stock::CONDITION_USED,
                'status' => 'active',
                'assignedAt' => now(),
                'sourceDocumentType' => 'SectorStockImport',
                'assignedBy' => $assignedBy,
                'remarks' => 'Auto-created from sector stock import (used = custody).',
            ]);

            return;
        }

        if ($existing) {
            $returnedQty = (float) ($existing->returnedQty ?? 0);
            $existing->assignedQty = $returnedQty;
            $existing->status = 'returned';
            $existing->returnedAt = $existing->returnedAt ?? now();
            $existing->save();
        }
    }

    private function resolveDefaultAssignedBy(): int
    {
        if ($this->defaultAssignedBy === null) {
            $id = DB::table('users')->orderBy('id')->value('id');
            if (! $id) {
                throw new \RuntimeException('No user found for custody assignment.');
            }
            $this->defaultAssignedBy = (int) $id;
        }

        return $this->defaultAssignedBy;
    }
}
