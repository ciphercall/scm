<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RfqVendorResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'vendorId' => $this->vendorId,
            'vendor' => $this->whenLoaded('vendor', fn () => $this->vendor ? [
                'id' => $this->vendor->id,
                'vendorCode' => $this->vendor->vendor_code,
                'displayName' => $this->vendor->display_name ?: $this->vendor->legal_name ?: $this->vendor->vendor_code,
                'legalName' => $this->vendor->legal_name,
                'profileCategory' => $this->vendor->vendor_category ?: 'local',
                'businessType' => $this->vendor->vendor_type ?: 'reseller',
                'approvalStatus' => $this->vendor->approval_status,
                'status' => $this->vendor->status,
            ] : null),
            'status' => $this->status,
            'invitedAt' => $this->invitedAt,
            'sentAt' => $this->sentAt,
            'viewedAt' => $this->viewedAt,
            'respondedAt' => $this->respondedAt,
            'invitationExpiresAt' => $this->invitationExpiresAt,
            'emailSentTo' => $this->emailSentTo,
            'emailSentAt' => $this->emailSentAt,
        ];
    }
}
