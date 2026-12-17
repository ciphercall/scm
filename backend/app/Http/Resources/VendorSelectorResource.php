<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorSelectorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $displayName = $this->display_name ?: $this->legal_name ?: $this->vendor_code;
        $profileCategory = $this->vendor_category ?: 'local';
        $businessType = $this->vendor_type ?: 'reseller';

        return [
            'id' => $this->id,
            'vendor_code' => $this->vendor_code,
            'vendorCode' => $this->vendor_code,
            'legal_name' => $this->legal_name,
            'legalName' => $this->legal_name,
            'display_name' => $displayName,
            'displayName' => $displayName,
            'label' => $displayName,
            'vendor_category' => $profileCategory,
            'profileCategory' => $profileCategory,
            'vendor_type' => $businessType,
            'businessType' => $businessType,
            'approval_status' => $this->approval_status,
            'approvalStatus' => $this->approval_status,
            'status' => $this->status,
            'company_id' => $this->company_id,
            'companyId' => $this->company_id,
        ];
    }
}