<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorQuotationItemResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'rfqItemId' => $this->rfqItemId,
            'prItemId' => $this->prItemId,
            'productId' => $this->productId,
            'product' => $this->whenLoaded('product', fn () => $this->product ? [
                'id' => $this->product->id,
                'productId' => $this->product->productId,
                'productName' => $this->product->productName,
                'unitId' => $this->product->unitId,
                'categoryId' => $this->product->categoryId,
                'subCategoryId' => $this->product->subCategoryId,
                'childCategoryId' => $this->product->childCategoryId,
            ] : null),
            'quantity' => $this->quantity,
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unitPrice' => $this->unitPrice,
            'discount' => $this->discount,
            'discountPercent' => $this->discountPercent,
            'taxRate' => $this->taxRate,
            'taxAmount' => $this->taxAmount,
            'amount' => $this->amount,
            'leadTimeDays' => $this->leadTimeDays,
            'warrantyDays' => $this->warrantyDays,   
            'warrantyTerms' => $this->warrantyTerms,
            'brand' => $this->brand,
            'origin' => $this->origin,
            'specifications' => $this->specifications,
            'remarks' => $this->remarks,
            'isAwarded' => (bool) ($this->isAwarded ?? true),
            'awardedQty' => $this->awardedQty !== null ? (float) $this->awardedQty : null,
        ];
    }
}

