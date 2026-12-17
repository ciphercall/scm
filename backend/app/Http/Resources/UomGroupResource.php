<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UomGroupResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'code' => $this->code,
            'referenceUnitId' => $this->referenceUnitId,
            'companyId' => $this->companyId,
            'status' => $this->status,
            'note' => $this->note,
            'referenceUnit' => $this->whenLoaded('referenceUnit', fn () => [
                'id' => $this->referenceUnit->id,
                'name' => $this->referenceUnit->name,
            ]),
            'company' => $this->whenLoaded('company', fn () => [
                'id' => $this->company->id,
                'nameEn' => $this->company->nameEn,
            ]),
            'units' => UomGroupUnitResource::collection($this->whenLoaded('groupUnits')),
            'products' => $this->whenLoaded('products', fn () => $this->products->map(fn ($product) => [
                'id' => $product->id,
                'name' => $product->productName, 
            ])->values()),
            'productsCount' => $this->whenCounted('products'),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
