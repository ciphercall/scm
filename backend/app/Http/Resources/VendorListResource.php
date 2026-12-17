<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorListResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $profileCategory = $this->vendor_category ?: 'local';
        $businessType = $this->vendor_type ?: 'reseller';
        $primaryInfo = $this->relationLoaded('defaultVendorInfo')
            ? $this->defaultVendorInfo
            : null;
        $capability = $this->relationLoaded('categoryCapabilities')
            ? $this->categoryCapabilities->first()
            : null;
        $contract = $this->relationLoaded('contracts')
            ? $this->contracts->first()
            : null;
        $contractItem = $this->relationLoaded('contractItems')
            ? $this->contractItems->first()
            : null;
        $kpi = $this->relationLoaded('latestKpi') ? $this->latestKpi : null;

        return [
            'id' => $this->id,
            'vendor_code' => $this->vendor_code,
            'legal_name' => $this->legal_name,
            'display_name' => $this->display_name,
            'vendor_category' => $profileCategory,
            'vendor_type' => $businessType,
            'status' => $this->status,
            'risk_level' => $this->risk_level,
            'profile_state' => [
                'hasDetailedProfile' => method_exists($this->resource, 'hasDetailedProfile')
                    && $this->resource->hasDetailedProfile(),
            ],
            'contact' => [
                'phone' => $this->phone,
                'email' => $this->email,
            ],
            'tin_no' => $this->tin_no,
            'vat_no' => $this->vat_no,
            'bin_no' => $this->bin_no,
            'trade_license_no' => $this->trade_license_no,
            'compliance' => [
                'tin' => $this->tin_no,
                'bin' => $this->bin_no,
                'vat' => $this->vat_no,
                'tradeLicense' => $this->trade_license_no,
            ],
            'bankDetails' => $primaryInfo ? [
                'bank_name' => $primaryInfo->bank_name,
                'account_no' => $primaryInfo->account_no,
            ] : null,
            'capability' => $capability ? [
                'vendor_group' => $capability->vendor_group,
                'capability_level' => $capability->capability_level,
                'default_lead_days' => $capability->default_lead_days,
                'moq' => $capability->moq,
            ] : null,
            'contracts' => $contract ? [
                'contract_no' => $contract->contract_no,
                'start_date' => $contract->start_date,
                'terms' => $contract->terms,
            ] : null,
            'contractItems' => $contractItem ? [
                'product_id' => $contractItem->product_id,
                'product_name' => $contractItem->relationLoaded('product')
                    ? ($contractItem->product?->productName ?? null)
                    : null,
                'contract_price' => $contractItem->contract_price,
                'rebate' => $contractItem->rebate,
            ] : null,
            'latestKpi' => $kpi ? [
                'period' => [
                    'year' => $kpi->year,
                    'month' => $kpi->month,
                ],
            ] : null,
            'latest_kpi' => $kpi ? [
                'period' => [
                    'year' => $kpi->year,
                    'month' => $kpi->month,
                ],
            ] : null,
        ];
    }
}
