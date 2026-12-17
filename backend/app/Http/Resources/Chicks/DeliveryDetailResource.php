<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DeliveryDetailResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id'         => $this->id,
            'delivery' => [
                'id' => $this->delivery->id ?? null,
            ],
            'product' => [
                'id' => $this->product->id ?? null,
                'productName' => $this->product->productName ?? null,
                'sizeOrWeight' => $this->product->sizeOrWeight ?? null,
                'shortName' => $this->product->shortName ?? null,
                'batchNo' => $this->product->batchNo ?? null,
            ],
            'invoiceName'=> $this->invoiceName,
            'batchNo'    => $this->batchNo,
            'sQty'       => $this->sQty,
            'recQty'     => $this->recQty,
            'dQty'       => $this->dQty,
            'note'       => $this->note,
        ];
    }
}