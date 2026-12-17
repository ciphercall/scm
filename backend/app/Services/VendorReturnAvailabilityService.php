<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\Sector;
use App\Models\Stock;

/**
 * Stock lookup for the Vendor Return form.
 *
 * Returns every batch of a product that still has stock in the sector, each row
 * flagged with `isVendorBatch` when that batch came in on a GRN of the chosen
 * vendor. The form uses it to (1) show available stock for the picked batch,
 * (2) top up from the same vendor's other batches, (3) offer "auto return".
 */
class VendorReturnAvailabilityService
{
    public function forProduct(
        int $sectorId,
        int $productId,
        ?int $vendorId,
        ?string $returnReason
    ): array {
        $sector = Sector::findOrFail($sectorId);

        // Same pool order the approve step uses (VendorReturnService::deductStock).
        $usesQcFailed = strcasecmp((string) $returnReason, 'quality_issue') === 0;
        $primaryPool = $usesQcFailed ? Stock::POOL_QC_FAILED : Stock::POOL_AVAILABLE;
        $alternatePool = $usesQcFailed ? Stock::POOL_AVAILABLE : Stock::POOL_QC_FAILED;

        $stocks = Stock::query()
            ->where('companyId', $sector->companyId)
            ->where('sectorId', $sectorId)
            ->where('productId', $productId)
            ->whereIn('stockPool', [$primaryPool, $alternatePool])
            ->orderByRaw('"expiryDate" ASC NULLS LAST')
            ->orderBy('id')
            ->get();

        $vendorBatchNos = $this->vendorBatchNos($sectorId, $productId, $vendorId);

        // One row per batch+lot; prefer the primary pool, fall back to the alternate.
        $rows = [];
        foreach ($stocks as $stock) {
            $available = (float) $stock->getAvailableQty();
            if ($available <= 0) {
                continue;
            }

            $key = ($stock->batchNo ?? '') . '|' . ($stock->lotNo ?? '');
            $isPrimary = $stock->stockPool === $primaryPool;

            if (isset($rows[$key]) && ! ($isPrimary && $rows[$key]['stockPool'] !== $primaryPool)) {
                continue;
            }

            $rows[$key] = [
                'stockId' => $stock->id,
                'batchNo' => $stock->batchNo,
                'lotNo' => $stock->lotNo,
                'expiryDate' => $stock->expiryDate,
                'availableQty' => round($available, 4),
                'stockPool' => $stock->stockPool,
                'isVendorBatch' => $stock->batchNo !== null
                    && in_array((string) $stock->batchNo, $vendorBatchNos, true),
            ];
        }

        return array_values($rows);
    }

    /** Batch numbers received on this vendor's GRNs for the product in this sector. */
    private function vendorBatchNos(int $sectorId, int $productId, ?int $vendorId): array
    {
        if (! $vendorId) {
            return [];
        }

        return GoodsReceiveNote::query()
            ->where('sectorId', $sectorId)
            ->where('vendorId', $vendorId)
            ->whereHas('items', fn ($q) => $q->where('productId', $productId)->whereNotNull('batchNo'))
            ->with(['items' => fn ($q) => $q->where('productId', $productId)->whereNotNull('batchNo')])
            ->get()
            ->flatMap(fn ($grn) => $grn->items->pluck('batchNo'))
            ->map(fn ($b) => (string) $b)
            ->unique()
            ->values()
            ->all();
    }
}
