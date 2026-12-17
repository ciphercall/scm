<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorProductPriceResource extends JsonResource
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
            'vendor' => [
                'id' => $this->vendor?->id,
                'tradeName' => $this->vendor?->tradeName,
            ],
            'product' => [
                'id' => $this->product?->id,
                'productName' => $this->product?->productName,
            ],
            'unitPrice' => $this->unitPrice,
            'minOrderQty' => $this->minOrderQty,
            'currency' => $this->currency,
            'effectiveFrom' => $this->effectiveFrom,
            'effectiveTo' => $this->effectiveTo,
            'priceBreaks' => $this->priceBreaks,
            'isContractPrice' => $this->isContractPrice,
            'contractNo' => $this->contractNo,
            'isActive' => $this->isActive,
            'createdBy' => $this->creator?->name,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
