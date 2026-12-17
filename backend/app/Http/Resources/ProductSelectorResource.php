<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductSelectorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
    'id' => $this->id,
    'productId' => $this->productId,
    'productName' => $this->productName,
    'label' => $this->productName ?: $this->productId,

    'shortName' => $this->shortName,

    'unitId' => $this->unitId,

    'categoryId' => $this->categoryId,
    'categoryName' => $this->category?->name,   // ✅ ADD THIS

    'subCategoryId' => $this->subCategoryId,
    'subCategoryName' => $this->subCategory?->name, // ✅ ADD THIS

    'brandId' => $this->brandId,
    'brandName' => $this->brand,

    'brand' => $this->brand,
    'companyId' => $this->companyId,

    'productType' => $this->productType,
    'status' => $this->status,
];
    }
}