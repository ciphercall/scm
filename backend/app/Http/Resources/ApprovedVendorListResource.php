<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApprovedVendorListResource extends JsonResource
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
            'vendor' => [
                'id' => $this->vendor?->id,
                'tradeName' => $this->vendor?->tradeName,
                'supplierCode' => $this->vendor?->supplierCode,
            ],
            'category' => [
                'id' => $this->category?->id,
                'name' => $this->category?->name,
            ],
            'product' => [
                'id' => $this->product?->id,
                'productName' => $this->product?->productName,
            ],
            'company' => [
                'id' => $this->company?->id,
                'nameEn' => $this->company?->nameEn,
            ],
            'approvalDate' => $this->approvalDate,
            'expiryDate' => $this->expiryDate,
            'status' => $this->status,
            'reason' => $this->reason,
            'approvedBy' => $this->approver?->name,
            'createdBy' => $this->creator?->name,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
