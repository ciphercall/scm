<?php

namespace App\Http\Resources\Integration;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransportProductResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'sku' => $this->productId,
            'name' => $this->productName,
            'companyId' => $this->companyId,
            'categoryId' => $this->categoryId,
            'subCategoryId' => $this->subCategoryId,
            'childCategoryId' => $this->childCategoryId,
            'brandId' => $this->brandId,
            'unitId' => $this->unitId,
            'uomGroupId' => $this->uomGroupId,
            'status' => $this->status,
        ];
    }
}
