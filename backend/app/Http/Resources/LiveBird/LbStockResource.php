<?php

namespace App\Http\Resources\LiveBird;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LbStockResource extends JsonResource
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
            'sector' => [
                'id' => $this->sector->id ?? null,
                'name' => $this->sector->name ?? null,
                'salesPointName' => $this->sector->salesPointName ?? null,
            ],
            'product' => [
                'id' => $this->product->id ?? null,
                'productName' => $this->product->productName ?? null,
                'sizeOrWeight' => $this->product->sizeOrWeight ?? null,
            ],
            'closing' => $this->closing,
            'lockQty' => $this->lockQty,
            'trDate' => $this->trDate,
            'category' => [
                'id' => $this->category->id ?? null,
                'name' => $this->category->name ?? null,
            ],
            'subCategory' => [
                'id' => $this->subCategory->id ?? null,
                'subCategoryName' => $this->subCategory->subCategoryName ?? null,
            ],
            'childCategoryF' => [
                'id' => $this->childCategoryF->id ?? null,
                'childCategoryName' => $this->childCategoryF->childCategoryName ?? null,
            ],
            'bag' => $this->bag,
        ];
    }
}