<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockReceiveDetailResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $unit = $this->relationLoaded('unit') ? $this->unit : null;

        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'productName' => $product?->productName ?? 'N/A',
            'productCode' => $product?->productId ?? 'N/A',
            'transferQty' => round((float) $this->transferQty, 4),
            'receiveQty' => round((float) $this->receiveQty, 4),
            'deviationQty' => round((float) $this->deviationQty, 4),
            'quantities' => [
                'transferred' => round((float) $this->transferQty, 4),
                'deviation' => round((float) $this->deviationQty, 4),
                'received' => round((float) $this->receiveQty, 4),
                'unit' => $unit?->name ?? 'N/A',
            ],
            'productInfo' => [
                'expiredDate' => $this->expiredDate?->format('Y-m-d'),
                'batchNo' => $this->batchNo,
                'lotNo' => $this->lotNo,
                'note' => $this->note,
            ],
            'valuation' => [
                'unitCost' => round((float) $this->unitCost, 2),
                'totalCost' => round((float) $this->totalCost, 2),
            ],
            'status' => $this->status,
        ];
    }
}