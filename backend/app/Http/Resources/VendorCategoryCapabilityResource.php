<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;


class VendorCategoryCapabilityResource extends JsonResource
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
            // 'vendor_id' => $this->vendor_id,
             'vendor' => [
            'id' => $this->vendor->id ?? null,
            'name' => $this->vendor->display_name ?? null,
        ],
            'category_id' => $this->category_id,
            'product_id' => $this->product_id,
            'capability_level' => $this->capability_level,
            'default_lead_days' => $this->default_lead_days,
            'moq' => $this->moq,
            'audit' => [
                'created_by' => $this->createdBy->name ?? 'System',
                'created_at' => $this->created_at->format('Y-m-d H:i:s'),
            ]
        ];
    }
}
