<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicVendorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'company_id' => $this->company_id,
            'vendor_code' => $this->vendor_code,
            'display_name' => $this->display_name,
            'legal_name' => $this->legal_name,
            'vendor_category' => $this->vendor_category,
            'vendor_type' => $this->vendor_type,
            'status' => $this->status,
        ];
    }
}
