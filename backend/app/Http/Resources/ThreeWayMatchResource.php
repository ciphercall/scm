<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ThreeWayMatchResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
         return [
            'status' => $this->status,
            'qtyMatched' => $this->qtyMatched,
            'priceMatched' => $this->priceMatched,
            'totalMatched' => $this->totalMatched,
            'variances' => [
                'qty' => $this->qtyVariance,
                'price' => $this->priceVariance,
                'total' => $this->totalVariance,
            ],
            'discrepancies' => $this->discrepancies,
        ];

    }
}
