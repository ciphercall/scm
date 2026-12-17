<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockTransferItemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;

        return [
            'id' => $this->id,
            'requestItemId' => $this->requestItemId,
            'requestNo' => $this->productRequest?->requestNo,

            'quarantineItemId' => $this->quarantineItemId,
            'quarantineNo'=>$this->quarantineEntry?->entryNo,
            'productId' => $this->productId,

            'product' => $product?->productName
                ?? $product?->name
                ?? null,

            'sku' => $product?->productId
                ?? $product?->sku
                ?? null,

            'requestedQty' => (float) $this->requestedQty,

            'dispatchedQty' => (float) $this->dispatchedQty,

            'receivedQty' => (float) $this->receivedQty,

            'varianceQty' => (float) $this->varianceQty,
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            

            'unitCost' => (float) $this->unitCost,

            'totalCost' => (float) $this->totalCost,

            'batchNo' => $this->batchNo,

            'lotNo' => $this->lotNo,

            'transferFor' => $this->transferFor,

            'status' => $this->status,
        ];
    }
}