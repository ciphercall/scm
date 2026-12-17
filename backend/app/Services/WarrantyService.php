<?php

namespace App\Services;

use App\Models\GrnItem;
use App\Models\PurchaseOrderItem;
use App\Models\Warranty;
use App\Models\WarrantyClaim;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Warranty domain helpers. Controllers own HTTP validation; this service holds reusable queries.
 */
class WarrantyService
{
    /**
     * warrantyDays comes from the PO item (see PurchaseOrderItem::warrantyDays,
     * mirrored in GrnForm's line preview). warrantyMonths is kept only because
     * that's the column the Warranty record/UI reads.
     */
    public function createFromGrn(GrnItem $grnItem, int $warrantyDays): Warranty
    {
        // NOTE: GoodsReceiveNote's date column is `grnDate` (see GrnService.js /
        // normalizeRecord and GrnService::createOrAppendChunkFromQcChunk). The
        // previous `receiveDate` reference doesn't exist on the model and was
        // always resolving to null.
        $purchaseDate = $grnItem->grn->grnDate ?? now();

        $warranty = Warranty::query()->create([
            'companyId' => $grnItem->grn->companyId,
            'productId' => $grnItem->productId,
            'vendorId' => $grnItem->grn->vendorId,
            'grnId' => $grnItem->grnId,
            'batchNo' => $grnItem->batchNo,
            'serialNo' => $grnItem->serialNo,
            'purchaseDate' => $purchaseDate,
            'warrantyStartDate' => $purchaseDate,
            'warrantyEndDate' => Carbon::parse($purchaseDate)->addDays($warrantyDays),
            'warrantyMonths' => (int) round($warrantyDays / 30),
            'status' => 'active',
            'createdBy' => auth()->id() ?? $grnItem->grn->createdBy,
        ]);

        // Per-serial registry: warranty-documented serials stay discoverable
        // even if the units never restock through a stock row.
        if ($grnItem->productId && !empty($grnItem->serialNo)) {
            app(ProductSerialService::class)->register((int) $grnItem->productId, (string) $grnItem->serialNo, [
                'companyId' => $grnItem->grn->companyId,
                'sectorId' => $grnItem->grn->sectorId,
                'batchNo' => $grnItem->batchNo,
            ]);
        }

        return $warranty;
    }

    /**
     * Called both from GrnService::complete() (manual/single-GRN path) and
     * from GrnService::createOrAppendChunkFromQcChunk() (QC-first chunk
     * path — chunk GRNs are created already `completed` and never pass
     * through complete()). Only creates a warranty when the PO item
     * actually carries warrantyDays, and is idempotent per
     * (grnId, productId) so calling it more than once never duplicates.
     *
     * $poItem is optional: pass it when the caller already has it loaded
     * (e.g. from $inspection->purchaseOrderItem in the chunk path) to save
     * a query. Otherwise it's resolved directly via poItemId — GrnItem
     * isn't known to expose a purchaseOrderItem() relation itself, so we
     * don't rely on one existing.
     */
    public function autoCreateForGrnItem(GrnItem $grnItem, ?PurchaseOrderItem $poItem = null): ?Warranty
    {
        $poItem ??= $grnItem->poItemId ? PurchaseOrderItem::find($grnItem->poItemId) : null;

        $warrantyDays = (int) ($poItem->warrantyDays ?? 0);

        if ($warrantyDays <= 0 || (float) $grnItem->acceptedQty <= 0) {
            return null;
        }

        $alreadyExists = Warranty::query()
            ->where('grnId', $grnItem->grnId)
            ->where('productId', $grnItem->productId)
            ->exists();

        if ($alreadyExists) {
            return null;
        }

        return $this->createFromGrn($grnItem, $warrantyDays);
    }

    public function void(Warranty $warranty, string $reason): Warranty
    {
        $warranty->update(['status' => 'voided', 'remarks' => $reason]);

        return $warranty;
    }

    public function transfer(Warranty $warranty, array $newOwnerData): Warranty
    {
        $summaryParts = [
            'Transferred to: ' . trim((string) ($newOwnerData['name'] ?? 'New Owner')),
        ];

        if (! empty($newOwnerData['contact'])) {
            $summaryParts[] = 'Contact: ' . trim((string) $newOwnerData['contact']);
        }

        if (! empty($newOwnerData['remarks'])) {
            $summaryParts[] = 'Notes: ' . trim((string) $newOwnerData['remarks']);
        }

        $summary = implode(' | ', $summaryParts);
        $existingRemarks = trim((string) $warranty->remarks);

        $warranty->update([
            'status' => 'transferred',
            'remarks' => $existingRemarks === '' ? $summary : $existingRemarks . "\n" . $summary,
        ]);

        return $warranty->fresh();
    }

    public function getExpiringWarranties(int $days = 30): Collection
    {
        return Warranty::query()->where('status', 'active')
            ->whereBetween('warrantyEndDate', [now(), now()->addDays($days)])
            ->get();
    }

    public function getActiveWarranties(int $productId): Collection
    {
        return Warranty::query()->where('productId', $productId)->where('status', 'active')->get();
    }

    public function getWarrantyBySerial(string $serialNo): ?Warranty
    {
        return Warranty::query()->where('serialNo', $serialNo)->first();
    }

    public function getWarrantyAnalytics(array $filters): array
    {
        return [
            'active_count' => Warranty::where('status', 'active')->count(),
            'total_claims' => WarrantyClaim::count(),
        ];
    }

    public function getClaimHistory(int $warrantyId): Collection
    {
        return WarrantyClaim::query()->where('warrantyId', $warrantyId)->latest()->get();
    }
}