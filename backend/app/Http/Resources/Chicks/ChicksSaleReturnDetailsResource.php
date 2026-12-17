<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChicksSaleReturnDetailsResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $sizeOrWeight = $this->product->sizeOrWeight ?? 0;
        $sQty = $this->sQty;
        $rQty = $this->rQty;

        $sBoxQty = ($sizeOrWeight > 0) ? round($sQty / $sizeOrWeight, 2) : null;
        $rBoxQty = ($sizeOrWeight > 0) ? round($rQty / $sizeOrWeight, 2) : null;
        return [
            'id' => $this->id,
            'saleReturn' => [
                'id' => $this->saleReturn->id ?? null,
                'saleReturnId' => $this->saleReturn->saleReturnId ?? null,
            ],
            'product' => [
                'id' => $this->product->id ?? null,
                'productName' => $this->product->productName ?? null,
                'sizeOrWeight' => $this->product->sizeOrWeight ?? null,
                'shortName' => $this->product->shortName ?? null,
                'batchNo' => $this->product->batchNo ?? null,
            ],
            'unit' => [
                'id' => $this->unit->id ?? null,
                'name' => $this->unit->name ?? null,
            ],
            'batchNo' => $this->batchNo,
            'sBoxQty' => $sBoxQty,
            'rBoxQty' => $rBoxQty,
            'salePrice' => $this->salePrice,
            'sQty' => $this->sQty,
            'rQty' => $this->rQty,
            'unitPrice' => $this->unitPrice,
            'remarks' => $this->remarks,
        ];
      }
}
