<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockValuationResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $productName = $product?->productName ?? $product?->name ?? null;
        $productCode = $product?->productId ?? $product?->sku ?? null;
        $hasCostLayers = array_key_exists('costLayers', $this->resource->getAttributes());

        return [
            'id' => $this->id,
            'product' => [
                'id' => $product?->id,
                'name' => $productName,
                'sku' => $productCode,
            ],
            'sector' => [
                'id' => $sector?->id,
                'name' => $sector?->name,
            ],
            'valuationDate' => $this->valuationDate?->format('Y-m-d'),
            'method' => $this->method,
            'methodLabel' => ucwords(str_replace('_', ' ', $this->method)),
            'quantity' => (float) $this->quantity,
            'cost' => [
                'unitCost' => (float) $this->unitCost,
                'totalValue' => (float) $this->totalValue,
                'averageCost' => (float) $this->average_cost,
            ],
            'costLayers' => $this->when(
                $hasCostLayers && in_array($this->method, ['fifo', 'lifo']),
                $this->costLayers
            ),
            'standardCosting' => $this->when($this->method === 'standard', [
                'standardCost' => (float) $this->standardCost,
                'variance' => (float) $this->variance,
            ]),
            'period' => [
                'start' => $this->periodStart?->format('Y-m-d'),
                'end' => $this->periodEnd?->format('Y-m-d'),
                'isClosed' => (bool) $this->isPeriodClosed,
            ],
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