<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PurchasePriceHistoryResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'vendorId' => $this->vendorId,
            'poId' => $this->poId,
            'unitPrice' => $this->unitPrice,
            'quantity' => $this->quantity,
            'currency' => $this->currency,
            'priceDate' => $this->priceDate,
            'remarks' => $this->remarks,
            'createdBy' => $this->createdBy,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
