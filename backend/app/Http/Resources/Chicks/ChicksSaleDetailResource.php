<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChicksSaleDetailResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $sizeOrWeight = $this->product->sizeOrWeight ?? 0;
        $saleQty = $this->saleQty;
        $boxQty = ($sizeOrWeight > 0) ? round($saleQty / $sizeOrWeight, 2) : null;
        return [
            'id' => $this->id,
            'chicks' => [
                'id' => $this->chicks->id ?? null,
                'chicksId' => $this->chicks->chicksId ?? null,
            ],
            'product' => [
                'id' => $this->product->id ?? null,
                'productName' => $this->product->productName ?? null,
                'sizeOrWeight' => $this->product->sizeOrWeight ?? null,
                'shortName' => $this->product->shortName ?? null,
            ],
            'category' => [
                'id' => $this->category->id ?? null,
                'name' => $this->category->name ?? null,
                'companyId' => $this->category->companyId ?? null,
            ],
            'subCategory' => [
                'id' => $this->subCategory->id ?? null,
                'subCategoryName' => $this->subCategory->subCategoryName ?? null,
            ],
            'childCategory' => [
                'id' => $this->childCategory->id ?? null,
                'childCategoryName' => $this->childCategory->childCategoryName ?? null,
            ],
            'invoiceName' => $this->invoiceName,
            'boxQty' => $boxQty,
            'saleQty' => $this->saleQty,
            'dQty' => $this->dQty,
            'zonePrice' => $this->zonePrice,
            'salePrice' => $this->salePrice,
            'batchNo' => $this->batchNo,
            'note' => $this->note,
        ];
    }
}