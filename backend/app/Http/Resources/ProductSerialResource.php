<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductSerialResource extends JsonResource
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

        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'companyId' => $this->companyId,
            'serialNo' => $this->serialNo,
            'status' => $this->status,
            'isTerminal' => $this->isTerminal(),
            'stockId' => $this->stockId,
            'stockCondition' => $this->stockCondition,
            'sectorId' => $this->sectorId,
            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'product' => [
                'id' => $this->product->id ?? null,
                'name' => $productName,
                'sku' => $productCode,
            ],
            'sector' => [
                'id' => $this->sector->id ?? null,
                'name' => $this->sector->name ?? null,
            ],
            'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
            'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
        ];
    }
}
