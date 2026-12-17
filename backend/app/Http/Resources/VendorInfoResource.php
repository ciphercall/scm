<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorInfoResource extends JsonResource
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
            'contact_name' => $this->contact_name,
            'vendor' => [
            'id'   => $this->vendor?->id,
            'name' => $this->vendor?->legal_name,
        ],
            'role' => $this->role,
            'is_default' => (bool) $this->is_default,
            'bank' => [
                'name' => $this->bank_name,
                'branch' => $this->branch_name,
                'accountName' => $this->account_name,
                'accountNo' => $this->account_no,
                'routingNo' => $this->routing_no,
                'swiftCode' => $this->swift_code,
            ],
            'address' => [
                'line1' => $this->address_line1,
                'line2' => $this->address_line2,
                'city' => $this->city,
                'district' => $this->district,
                'postalCode' => $this->postal_code,
                'country' => $this->country_code,
            ],
            'status' => $this->status,
        ];
    }
}