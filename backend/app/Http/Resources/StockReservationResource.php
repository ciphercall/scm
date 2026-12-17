<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockReservationResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $stock = $this->relationLoaded('stock') ? $this->stock : null;
        $product = $this->relationLoaded('product') ? $this->product : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $productName = $product?->productName ?? $product?->name ?? null;
        $productCode = $product?->productId ?? $product?->sku ?? null;
        $remainingQty = (float) ($this->remainingQty ?? $this->pendingQty ?? max(0, (float) $this->reservedQty - (float) $this->issuedQty));
        $isExpired = method_exists($this->resource, 'getIsExpiredAttribute')
            ? (bool) $this->resource->getIsExpiredAttribute()
            : false;
        $isCancelled = $this->status === 'cancelled';
        $isFulfilled = $this->status === 'fulfilled';
        $isActive = in_array($this->status, ['active', 'partially_issued'], true) && !$isExpired;

        $stockUomName = $stock?->relationLoaded('unit') && $stock?->unit
            ? $stock->unit->name
            : null;
        $uomName = $stockUomName ?? ($this->uomId ? \App\Models\Unit::query()->whereKey($this->uomId)->value('name') : null);

        return [
            'id' => $this->id,
            'stock' => [
                'id' => $stock?->id ?? $this->stockId,
            ],
            'product' => [
                'id' => $product?->id ?? $this->productId,
                'name' => $productName,
                'sku' => $productCode,
            ],
            'sector' => [
                'id' => $sector?->id ?? $this->sectorId,
                'name' => $sector?->name,
            ],
            'document' => [
                'type' => $this->documentType,
                'id' => $this->documentId,
                'no' => $this->documentNo,
            ],
            'quantities' => [
                'reserved' => (float) $this->reservedQty,
                'issued' => (float) $this->issuedQty,
                'remaining' => $remainingQty,
                'percentageIssued' => (float) $this->reservedQty > 0
                    ? round(((float) $this->issuedQty / (float) $this->reservedQty) * 100, 2)
                    : 0,
            ],
            'uom' => $uomName ?? '',
            'uomId' => $stock?->uomId ?? null,
            'uomName' => $uomName ?? '',
            'batch' => [
                'batchNo' => $this->batchNo ?? $stock?->batchNo,
                'lotNo' => $this->lotNo ?? $stock?->lotNo,
            ],
            'dates' => [
                'reservation' => $this->created_at?->format('Y-m-d'),
                'required' => $this->requiredDate?->format('Y-m-d'),
                'expiry' => $this->expiresAt?->format('Y-m-d'),
            ],
            'status' => $this->status,
            'flags' => [
                'isActive' => $isActive,
                'isExpired' => $isExpired,
                'isFulfilled' => $isFulfilled,
                'isCancelled' => $isCancelled,
                'isPartiallyIssued' => $this->isPartiallyIssued(),
            ],
            'actions' => [
                'canRelease' => $isActive && $remainingQty > 0,
            ],
            'remarks' => $this->remarks,
            'additionalOverheadCost' => $this->additionalOverheadCost,
            'createdBy' => $creator ? [
                'id' => $creator->id,
                'name' => $creator->name ?? null,
            ] : null,
            'timestamps' => [
                'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
                'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
            ],
        ];
    }
}