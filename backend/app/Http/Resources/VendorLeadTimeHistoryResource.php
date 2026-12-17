<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorLeadTimeHistoryResource extends JsonResource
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
            'vendorId' => $this->vendorId,
            'poId' => $this->poId,
            'productId' => $this->productId,
            'orderDate' => $this->orderDate,
            'expectedDate' => $this->expectedDate,
            'actualDeliveryDate' => $this->actualDeliveryDate,
            'expectedLeadDays' => $this->expectedLeadDays,
            'actualLeadDays' => $this->actualLeadDays,
            'varianceDays' => $this->varianceDays,
            'remarks' => $this->remarks,
            'createdBy' => $this->createdBy,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
