<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $productName = $this->product->productName ?? $this->product->name ?? null;
        $productCode = $this->product->productId ?? $this->product->sku ?? null;

        $uomFields = \App\Support\UomResourceFields::fromModel($this, 'uomId', 'unit');

        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'sectorId' => $this->sectorId,
            'companyId' => $this->companyId,
            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'serialNo' => $this->serialNo,
            'availableQty' => (float) $this->availableQty,
            'stockPool' => $this->stockPool,
            'stockCondition' => $this->stockCondition,
            'product' => [
                'id' => $this->product->id ?? null,
                'name' => $productName,
                'sku' => $productCode,
            ],
            'sector' => [
                'id' => $this->sector->id ?? null,
                'name' => $this->sector->name ?? null,
                'code' => $this->sector->code ?? null,
            ],
            'quantities' => [
                'total' => (float) $this->quantity,
                'reserved' => (float) $this->reservedQty,
                'available' => (float) $this->availableQty,
                'inTransit' => (float) $this->inTransitQty,
                'onOrder' => (float) $this->onOrderQty,
            ],
            'uom' => $uomFields['uomName'],
            ...$uomFields,
            'batch' => [
                'batchNo' => $this->batchNo,
                'lotNo' => $this->lotNo,
                'serialNo' => $this->serialNo,
            ],

            'dates' => [
                'manufactureDate' => $this->manufactureDate instanceof \Carbon\Carbon 
                    ? $this->manufactureDate->format('Y-m-d') 
                    : $this->manufactureDate,
                'expiryDate' => $this->expiryDate instanceof \Carbon\Carbon 
                    ? $this->expiryDate->format('Y-m-d') 
                    : $this->expiryDate,
                'daysToExpiry' => $this->daysToExpiry(),
            ],
            'cost' => [
                'unitCost' => (float) $this->unitCost,
                'totalValue' => (float) $this->totalValue,
            ],
            'status' => $this->status,
            'flags' => [
                'isExpired' => $this->isExpired(),
                'isExpiringSoon' => $this->isExpiringSoon(),
            ],
            'lastMovement' => [
                'at' => $this->lastMovementAt?->format('Y-m-d H:i:s'),
                'type' => $this->lastMovementType,
            ],
            'custodyAssignments' => $this->whenLoaded(
                'custodyAssignments',
                fn () => $this->custodyAssignments->map(fn ($a) => [
                    'id' => $a->id,
                    'custodyType' => $a->custodyType,
                    'custodyHolderId' => $a->custodyHolderId,
                    'assignedQty' => (float) $a->assignedQty,
                    'returnedQty' => (float) $a->returnedQty,
                    'status' => $a->status,
                    'assignedAt' => $a->assignedAt?->toDateTimeString(),
                    'returnedAt' => $a->returnedAt?->toDateTimeString(),
                ])
            ),
            'timestamps' => [
                'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
                'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
            ],
        ];
    }
}