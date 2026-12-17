<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorContractResource extends JsonResource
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
            'contractNo' => $this->contract_no,
            'startDate' => $this->start_date->format('Y-m-d'),
            'endDate' => $this->end_date ? $this->end_date->format('Y-m-d') : null,
            'status' => $this->status,
            'company' => [
                'id' => $this->company->id ?? null,
                'name' => $this->company->nameEn ?? null,
            ],
            'vendor' => [
                'id' => $this->vendor->id ?? null,
                'name' => $this->vendor->display_name ?? null,
            ],
            
            // Handling the JSONB fields

            'terms' => $this->terms, 
            'sla' => $this->sla,
          
            // items 

            'items' => $this->whenLoaded('items', function() {
                return $this->items->map(function($item) {
                    return [
                        'productId' => $item->product_id,
                        'productName' => $item->product->name ?? 'Unknown',
                        'price' => $item->contract_price,
                        'rebateInfo' => $item->rebate
                    ];
                });
            }),
            'createdAt' => $this->created_at->format('Y-m-d H:i:s'),
        ];
    }
}