<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use App\Models\VendorContracts;

class VendorContractItemResource extends JsonResource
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
            'contract' => [
                'id' => $this->contract_id,
                'contractNo' => $this->VendorContract->contractNo ?? 'Unknown',
            ],
            'product' => [
                'id' => $this->product_id,
                'name' => $this->product->productName ?? 'Unknown',
            ],
            'contractPrice' => (float) $this->contract_price,
            'rebateInfo' => $this->rebate, 
        ];
    }
}
