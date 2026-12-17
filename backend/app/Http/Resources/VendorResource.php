<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $profileCategory = $this->vendor_category ?: 'local';
        $businessType = $this->vendor_type ?: 'reseller';
        $primaryInfo = $this->relationLoaded('defaultVendorInfo')
            ? $this->defaultVendorInfo
            : ($this->relationLoaded('vendorInfo') ? $this->vendorInfo->first() : null);
        $hasDetailedProfile = ($this->relationLoaded('defaultVendorInfo') || $this->relationLoaded('vendorInfo'))
            && method_exists($this->resource, 'hasDetailedProfile')
            && $this->resource->hasDetailedProfile();
        $company = $this->relationLoaded('company') ? $this->company : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $updater = $this->relationLoaded('updater') ? $this->updater : null;
        $capabilities = $this->relationLoaded('categoryCapabilities') ? $this->categoryCapabilities : collect();
        $contracts = $this->relationLoaded('contracts') ? $this->contracts : collect();
        $contractItems = $this->relationLoaded('contractItems') ? $this->contractItems : collect();

        return [
            'id' => $this->id,
            'vendor_code' => $this->vendor_code,
            'vendorCode' => $this->vendor_code,
            'legal_name' => $this->legal_name,
            'legalName' => $this->legal_name,
            'display_name' => $this->display_name,
            'displayName' => $this->display_name,
            'approval_status' => $this->approval_status,
            'approvalStatus' => $this->approval_status,
            'vendor_category' => $profileCategory,
            'category' => $profileCategory,
            'profileCategory' => $profileCategory,
            'vendor_type' => $businessType,
            'type' => $businessType,
            'businessType' => $businessType,
            'status' => $this->status,
            'phone' => $this->phone,
            'email' => $this->email,
            'payment_term_days' => $this->payment_term_days,
            'paymentTermDays' => $this->payment_term_days,
            'credit_limit' => $this->credit_limit,
            'opening_balance' => $this->opening_balance,
            'openingBalance' => $this->opening_balance,
            'sales_ledger_id' => $this->sales_ledger_id,
            'sales_synced_at' => optional($this->sales_synced_at)->format('Y-m-d H:i:s'),
            'risk_level' => $this->risk_level,
            'default_currency' => $this->default_currency,
            'defaultCurrency' => $this->default_currency,
            'tin_no' => $this->tin_no,
            'vat_no' => $this->vat_no,
            'bin_no' => $this->bin_no,
            'trade_license_no' => $this->trade_license_no,
            'profile_state' => [
                'isLocal' => $profileCategory === 'local',
                'isFixed' => $profileCategory === 'fixed',
                'isManufacturer' => $businessType === 'manufacturer',
                'isReseller' => $businessType === 'reseller',
                'hasDetailedProfile' => $hasDetailedProfile,
            ],
            'contact' => [
                'phone' => $this->phone,
                'email' => $this->email,
            ],
            'compliance' => [
                'tin' => $this->tin_no,
                'bin' => $this->bin_no,
                'vat' => $this->vat_no,
                'tradeLicense' => $this->trade_license_no,
            ],
            'company' => [
                'id' => $company?->id,
                'name' => $company?->nameEn,
            ],
            'bankDetails' => $primaryInfo ? [
                'bank_name' => $primaryInfo->bank_name,
                'account_name' => $primaryInfo->account_name,
                'account_no' => $primaryInfo->account_no,
                'branch_name' => $primaryInfo->branch_name,
                'routing_no' => $primaryInfo->routing_no,
                'swift_code' => $primaryInfo->swift_code,
                'is_default' => (bool) $primaryInfo->is_default,
            ] : null,
            'defaultInfo' => $primaryInfo ? [
                'contact_name' => $primaryInfo->contact_name,
                'role' => $primaryInfo->role,
                'alt_phone' => $primaryInfo->alt_phone,
                'address_line1' => $primaryInfo->address_line1,
                'address_line2' => $primaryInfo->address_line2,
                'city' => $primaryInfo->city,
                'district' => $primaryInfo->district,
                'postal_code' => $primaryInfo->postal_code,
                'country_code' => $primaryInfo->country_code,
                'zone' => $primaryInfo->zone,
            ] : null,

            'contactInfos' => $this->whenLoaded('vendorInfo', function () {
    return $this->vendorInfo->map(function ($info) {
        return [
            'id' => $info->id,
            'vendor_id' => $info->vendor_id,

            // Contact
            'contact_name' => $info->contact_name,
            'role' => $info->role,
            'is_default' => (bool) $info->is_default,
            'status' => $info->status,

            // Phones & Email
            'phone' => $this->phone,
            'alt_phone' => $info->alt_phone,
            'email' => $this->email,

            // Address
            'address_line1' => $info->address_line1,
            'address_line2' => $info->address_line2,
            'city' => $info->city,
            'district' => $info->district,
            'postal_code' => $info->postal_code,
            'country_code' => $info->country_code,
            'zone' => $info->zone,

            // Bank
            'bank_name' => $info->bank_name,
            'branch_name' => $info->branch_name,
            'account_name' => $info->account_name,
            'account_no' => $info->account_no,
            'routing_no' => $info->routing_no,
            'swift_code' => $info->swift_code,

            // Audit
            'created_by' => $info->created_by,
            'updated_by' => $info->updated_by,
            'created_at' => optional($info->created_at)->format('Y-m-d H:i:s'),
            'updated_at' => optional($info->updated_at)->format('Y-m-d H:i:s'),
        ];
    })->values();
}),
            'counts' => [
                'vendorInfo' => $this->vendor_info_count ?? ($this->relationLoaded('vendorInfo') ? $this->vendorInfo->count() : null),
                'capabilities' => $this->category_capabilities_count ?? ($this->relationLoaded('categoryCapabilities') ? $this->categoryCapabilities->count() : null),
                'contracts' => $this->contracts_count ?? ($this->relationLoaded('contracts') ? $this->contracts->count() : null),
                'contractItems' => $this->contract_items_count ?? ($this->relationLoaded('contractItems') ? $this->contractItems->count() : null),
            ],
            'capability' => $this->when($capabilities->isNotEmpty(), function () use ($capabilities) {

                $capability = $capabilities->first();
                $categoryIds = $capabilities
                    ->pluck('category_id')
                    ->filter()
                    ->map(fn ($id) => (int) $id)
                    ->unique()
                    ->values()
                    ->all();
                $productIds = $capabilities
                    ->pluck('product_id')
                    ->filter()
                    ->map(fn ($id) => (int) $id)
                    ->unique()
                    ->values()
                    ->all();

                return [
                    'category_id' => $capability->category_id,
                    'category_ids' => $categoryIds,
                    'category' => [
                        'id' => $capability->category?->id,
                        'name' => $capability->category?->name,
                    ],

                    'product_id' => $capability->product_id,
                    'product_ids' => $productIds,
                    'product' => [
                        'id' => $capability->product?->id,
                        'name' => $capability->product?->productName,
                    ],

                    'vendor_group' => $capability->vendor_group,
                    'capability_level' => $capability->capability_level,
                    'default_lead_days' => $capability->default_lead_days,
                    'moq' => $capability->moq,
                ];
            }),
            'contracts' => $this->when($contracts->isNotEmpty(), function () use ($contracts) {
                $contract = $contracts->first();

                return [
                    'contract_no' => $contract->contract_no,
                    'start_date' => $contract->start_date,
                    'end_date' => $contract->end_date,
                    'status' => $contract->status,
                    'terms' => $contract->terms,
                ];
            }),
            'contractItems' => $this->when($contractItems->isNotEmpty(), function () use ($contractItems) {
                return $contractItems->map(function ($item) {
                    return [
                        'product_id' => $item->product_id,
                        'product_name' => $item->relationLoaded('product') ? ($item->product?->productName ?? null) : null,
                        'contract_price' => $item->contract_price,
                        'rebate' => $item->rebate,
                    ];
                });
            }),
            'latest_kpi' => $this->whenLoaded('latestKpi', function () {
                $kpi = $this->latestKpi;

                if (!$kpi) {
                    return null;
                }

                return [
                    'period' => [
                        'year' => $kpi->year,
                        'month' => $kpi->month,
                    ],
                    'volume' => [
                        'poCount' => $kpi->po_count,
                        'grnCount' => $kpi->grn_count,
                        'totalSpend' => (float) $kpi->total_spend,
                    ],
                    'performance' => [
                        'onTimeRate' => $kpi->ontime_delivery_rate . '%',
                        'avgLeadDays' => $kpi->avg_lead_days,
                        'qcPassRate' => $kpi->qc_pass_rate . '%',
                        'defectRate' => $kpi->defect_rate . '%',
                    ],
                ];
            }),
            'audit' => [
                'created_by' => $creator?->name ?? 'System',
                'updated_by' => $updater?->name,
                'created_at' => $this->created_at?->format('Y-m-d H:i:s'),
                'updated_at' => $this->updated_at?->format('Y-m-d H:i:s'),
            ],
            'created_by' => $creator?->name ?? 'System',
            'updated_by' => $updater?->name,
            'created_at' => $this->created_at?->format('Y-m-d H:i:s'),
            'updated_at' => $this->updated_at?->format('Y-m-d H:i:s'),
        ];
    }
}
