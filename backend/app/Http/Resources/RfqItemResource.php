<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RfqItemResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'prItemId' => $this->prItemId,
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
            'estimatedPrice' => $this->estimatedPrice,
            'estimatedAmount' => $this->estimatedAmount,
        ];
    }
}

