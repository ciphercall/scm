<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorPerformanceResource extends JsonResource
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
            'tradeName' => $this->tradeName,
            'supplierCode' => $this->supplierCode,
            'rating' => $this->rating,
            'overallRating' => $this->overall_rating ?? $this->overallRating ?? $this->calculateRating(),
            'totalOrders' => $this->totalOrders,
            'totalDeliveries' => $this->totalDeliveries,
            'onTimeDeliveryRate' => $this->onTimeDeliveryRate,
            'qualityRating' => $this->qualityRating,
            'defectRate' => $this->defectRate,
            'averageLeadTime' => $this->averageLeadTime,
            'minLeadTime' => $this->minLeadTime,
            'maxLeadTime' => $this->maxLeadTime,
            'isApprovedVendor' => $this->isApprovedVendor,
        ];
    }
}
