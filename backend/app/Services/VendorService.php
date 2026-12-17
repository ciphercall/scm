<?php

namespace App\Services;

use App\Models\Vendor;
use App\Models\VendorKpiMonthly;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class VendorService
{
    public function createVendor(array $data): Vendor
    {
        return DB::transaction(function () use ($data) {
            [$attributes, $vendorInfoRows, $capabilityRows, $contractRows] = $this->splitPayload($data);

            if (!isset($attributes['vendor_code'])) {

                $attributes['vendor_code'] = $this->generateUniqueVendorCode();
            }
             $attributes['status'] = $attributes['status'] ?? 'active';
        $attributes['approval_status'] = $attributes['approval_status'] ?? 'draft';

            $vendor = new Vendor();
            $vendor->fill($attributes);
            $vendor->created_by = auth()->id();
            $vendor->updated_by = auth()->id();
            $vendor->save();

            $this->syncVendorInfo($vendor, $vendorInfoRows ?? []);
            $this->syncVendorCapabilities($vendor, $capabilityRows ?? []);
            $this->syncVendorContracts($vendor, $contractRows ?? []);

            return $this->freshVendor($vendor);
        });
    }

    public function updateVendor(Vendor $vendor, array $data): Vendor
    {
        return DB::transaction(function () use ($vendor, $data) {
            [$attributes, $vendorInfoRows, $capabilityRows, $contractRows] = $this->splitPayload($data);

            // opening_balance is set-once: editable only while the stored
            // value is 0. A non-zero stored balance silently keeps its
            // value; the rest of the vendor still updates normally.
            if ((float) ($vendor->opening_balance ?? 0) !== 0.0) {
                unset($attributes['opening_balance']);
            }

            $vendor->fill($attributes);
            $vendor->updated_by = auth()->id();
            $vendor->save();

            if ($vendorInfoRows !== null) {
                $this->syncVendorInfo($vendor, $vendorInfoRows);
            }

            if ($capabilityRows !== null) {
                $this->syncVendorCapabilities($vendor, $capabilityRows);
            }

            if ($contractRows !== null) {
                $this->syncVendorContracts($vendor, $contractRows, true);
            }

            return $this->freshVendor($vendor);
        });
    }

    /**
     * Check whether a legal_name or display_name already exists on another vendor.
     *
     * @param  string      $field       'legal_name' | 'display_name'
     * @param  string      $name        The value to look up (trimmed by the caller)
     * @param  int|null    $excludeId   Current vendor ID to ignore (for update mode)
     * @return array{exists: bool, vendor: array|null}
     */
    public function checkNameUniqueness(string $field, string $name, ?int $excludeId = null): array
    {
        $allowedFields = ['legal_name', 'display_name'];

        if (!in_array($field, $allowedFields, true)) {
            return ['exists' => false, 'vendor' => null];
        }

        $vendor = Vendor::query()
            ->where($field, trim($name))
            ->when($excludeId, fn ($q) => $q->where('id', '!=', $excludeId))
            ->with([
                'company:id,nameEn',
                'defaultVendorInfo:id,vendor_id,city,district,country_code,bank_name,branch_name',
            ])
            ->select([
                'id',
                'vendor_code',
                'legal_name',
                'display_name',
                'vendor_category',
                'vendor_type',
                'status',
                'risk_level',
                'phone',
                'email',
                'company_id',
            ])
            ->first();

        if (!$vendor) {
            return ['exists' => false, 'vendor' => null];
        }

        return [
            'exists' => true,
            'vendor' => [
                'id'             => $vendor->id,
                'vendor_code'    => $vendor->vendor_code,
                'legal_name'     => $vendor->legal_name,
                'display_name'   => $vendor->display_name,
                'vendor_category'=> $vendor->vendor_category,
                'vendor_type'    => $vendor->vendor_type,
                'status'         => $vendor->status,
                'risk_level'     => $vendor->risk_level,
                'phone'          => $vendor->phone,
                'email'          => $vendor->email,
                'company'        => $vendor->company ? [
                    'name' => $vendor->company->nameEn,
                ] : null,
                'defaultVendorInfo' => $vendor->defaultVendorInfo ? [
                    'city'        => $vendor->defaultVendorInfo->city,
                    'district'    => $vendor->defaultVendorInfo->district,
                    'country_code'=> $vendor->defaultVendorInfo->country_code,
                    'bank_name'   => $vendor->defaultVendorInfo->bank_name,
                    'branch_name' => $vendor->defaultVendorInfo->branch_name,
                ] : null,
            ],
        ];
    }


    public function checkFieldUniqueness(string $field, string $value, ?int $excludeId = null): array
{
    $allowedFields = [
        'legal_name', 'display_name', 'phone', 'email',
        'tin_no', 'vat_no', 'bin_no', 'trade_license_no',
    ];

    if (!in_array($field, $allowedFields, true)) {
        return ['exists' => false, 'vendor' => null];
    }

    $vendor = Vendor::query()
        ->where($field, trim($value))
        ->when($excludeId, fn ($q) => $q->where('id', '!=', $excludeId))
        ->with([
            'company:id,nameEn',
            'defaultVendorInfo:id,vendor_id,city,district,country_code,bank_name,branch_name',
        ])
        ->select([
            'id', 'vendor_code', 'legal_name', 'display_name',
            'vendor_category', 'vendor_type', 'status', 'risk_level',
            'phone', 'email', 'tin_no', 'vat_no', 'bin_no', 'trade_license_no',
            'company_id',
        ])
        ->first();

    if (!$vendor) {
        return ['exists' => false, 'vendor' => null];
    }

    return [
        'exists' => true,
        'vendor' => [
            'id'              => $vendor->id,
            'vendor_code'     => $vendor->vendor_code,
            'legal_name'      => $vendor->legal_name,
            'display_name'    => $vendor->display_name,
            'vendor_category' => $vendor->vendor_category,
            'vendor_type'     => $vendor->vendor_type,
            'status'          => $vendor->status,
            'risk_level'      => $vendor->risk_level,
            'phone'           => $vendor->phone,
            'email'           => $vendor->email,
            'tin_no'          => $vendor->tin_no,
            'vat_no'          => $vendor->vat_no,
            'bin_no'          => $vendor->bin_no,
            'trade_license_no'=> $vendor->trade_license_no,
            'company'         => $vendor->company ? ['name' => $vendor->company->nameEn] : null,
            'defaultVendorInfo' => $vendor->defaultVendorInfo ? [
                'city'         => $vendor->defaultVendorInfo->city,
                'district'     => $vendor->defaultVendorInfo->district,
                'country_code' => $vendor->defaultVendorInfo->country_code,
                'bank_name'    => $vendor->defaultVendorInfo->bank_name,
                'branch_name'  => $vendor->defaultVendorInfo->branch_name,
            ] : null,
        ],
    ];
}

    public function getNextVendorId()
    {
        return DB::select("SELECT COALESCE(MAX(id),0)+1 as next_vendor_id FROM vendors");
    }

    public function update($id, array $data)
    {
        $vendor = Vendor::find($id);
        if (!$vendor) {
            return false;
        }

        if (isset($data['status'])) {
            $vendor->status = $data['status'];
            // if status = Approved, set appBy from authenticated user if you have auth
            // e.g., $vendor->appBy = auth()->id();
            $vendor->save();
        }

        return $this->freshVendor($vendor);
    }

    public function approveVendor(int $id, int $userId)
    {
        $vendor = Vendor::find($id);

        if (!$vendor) {
            return null;
        }

        $vendor->approval_status = 'approved';
        $vendor->updated_by = $userId;
        $vendor->save();

        return $vendor->fresh(['company', 'vendorInfo']);
    }

    public function suspendVendor(int $id, ?string $reason = null)
    {
        $vendor = Vendor::find($id);

        if (!$vendor) {
            return null;
        }

        $vendor->status = 'suspended';
        $vendor->updated_by = auth()->id();
        $vendor->save();

        Log::info("Vendor {$id} suspended", [
            'vendor_code' => $vendor->vendor_code,
            'reason' => $reason,
            'suspended_by' => auth()->id()
        ]);

        return $vendor;
    }

    public function blacklistVendor(int $id, ?string $reason = null)
    {
        $vendor = Vendor::find($id);

        if (!$vendor) {
            return null;
        }

        $vendor->status = 'blacklisted';
        $vendor->updated_by = auth()->id();
        $vendor->save();

        Log::warning("Vendor {$id} blacklisted", [
            'vendor_code' => $vendor->vendor_code,
            'reason' => $reason,
            'blacklisted_by' => auth()->id()
        ]);

        return $vendor;
    }

    public function updateRiskLevel(int $id, string $level)
    {
        $vendor = Vendor::find($id);

        if (!$vendor) {
            return null;
        }

        $vendor->risk_level = $level;
        $vendor->updated_by = auth()->id();
        $vendor->save();

        return $vendor;
    }

    public function getPerformanceReport(int $id)
    {
        $vendor = Vendor::with(['kpiMonthly', 'contracts'])->find($id);

        if (!$vendor) {
            return null;
        }

        // Get last 12 months KPI
        $kpiData = VendorKpiMonthly::where('vendor_id', $id)
            ->orderBy('year', 'desc')
            ->orderBy('month', 'desc')
            ->limit(12)
            ->get()
            ->reverse()
            ->values();

        // Calculate averages
        $avgOntimeDelivery = $kpiData->avg('ontime_delivery_rate');
        $avgQcPassRate = $kpiData->avg('qc_pass_rate');
        $avgDefectRate = $kpiData->avg('defect_rate');
        $avgLeadDays = $kpiData->avg('avg_lead_days');
        $totalSpend = $kpiData->sum('total_spend');

        // Get active contracts
        $activeContracts = $vendor->contracts()
            ->where('status', 'active')
            ->count();

        return [
            'vendor_id' => $vendor->id,
            'vendor_code' => $vendor->vendor_code,
            'display_name' => $vendor->display_name,
            'risk_level' => $vendor->risk_level,
            'status' => $vendor->status,
            'approval_status' => $vendor->approval_status,
            'performance_summary' => [
                'avg_ontime_delivery_rate' => round($avgOntimeDelivery, 2),
                'avg_qc_pass_rate' => round($avgQcPassRate, 2),
                'avg_defect_rate' => round($avgDefectRate, 2),
                'avg_lead_days' => round($avgLeadDays, 2),
                'total_spend_12m' => round($totalSpend, 2),
                'active_contracts' => $activeContracts,
            ],
            'monthly_kpi' => $kpiData,
        ];
    }

    public function calculateVendorScore(int $id): ?float
    {
        $vendor = Vendor::find($id);

        if (!$vendor) {
            return null;
        }

        // Get latest KPI
        $latestKpi = VendorKpiMonthly::where('vendor_id', $id)
            ->orderBy('year', 'desc')
            ->orderBy('month', 'desc')
            ->first();

        if (!$latestKpi) {
            return 0.0;
        }

        // Weighted scoring:
        // On-time delivery: 40%
        // QC pass rate: 30%
        // Defect rate (inverted): 20%
        // Lead time performance: 10%

        $ontimeScore = ($latestKpi->ontime_delivery_rate / 100) * 0.40;
        $qcScore = ($latestKpi->qc_pass_rate / 100) * 0.30;
        $defectScore = (1 - ($latestKpi->defect_rate / 100)) * 0.20;

        // Lead time score (assuming target is <= 7 days)
        $leadTimeScore = 0.10;
        if ($latestKpi->avg_lead_days > 0) {
            $leadTimeScore = max(0, min(0.10, (7 / $latestKpi->avg_lead_days) * 0.10));
        }

        $totalScore = ($ontimeScore + $qcScore + $defectScore + $leadTimeScore) * 100;

        return round($totalScore, 2);
    }

    public function getVendorsByCategory(int $categoryId, ?string $capabilityLevel = null)
    {
        $query = Vendor::whereHas('categoryCapabilities', function ($q) use ($categoryId, $capabilityLevel) {
            $q->where('category_id', $categoryId);

            if ($capabilityLevel) {
                $q->where('capability_level', $capabilityLevel);
            }
        })
            ->where('status', 'active')
            ->where('approval_status', 'approved')
            ->with(['vendorInfo', 'categoryCapabilities' => function ($q) use ($categoryId) {
                $q->where('category_id', $categoryId);
            }]);

        return $query->get();
    }

    public function getVendorsByProduct(int $productId)
    {
        return Vendor::whereHas('categoryCapabilities', function ($q) use ($productId) {
            $q->where('product_id', $productId);
        })
            ->where('status', 'active')
            ->where('approval_status', 'approved')
            ->with(['vendorInfo', 'categoryCapabilities' => function ($q) use ($productId) {
                $q->where('product_id', $productId);
            }])
            ->get();
    }

    
    private function splitPayload(array $data): array
    {
        $vendorInfoRows = array_key_exists('vendor_info', $data)
            ? $this->normalizeRows($data['vendor_info'])
            : null;
        $capabilityRows = array_key_exists('vendor_categories', $data)
            ? $this->normalizeRows($data['vendor_categories'])
            : null;
        $contractRows = array_key_exists('vendor_contracts', $data)
            ? $this->normalizeRows($data['vendor_contracts'])
            : null;

        unset($data['vendor_info'], $data['vendor_categories'], $data['vendor_contracts']);

        if (array_key_exists('vendor_category', $data) && filled($data['vendor_category'])) {
            $data['vendor_category'] = strtolower((string) $data['vendor_category']);
        }

        if (array_key_exists('vendor_type', $data) && filled($data['vendor_type'])) {
            $data['vendor_type'] = strtolower((string) $data['vendor_type']);
        }

        return [$data, $vendorInfoRows, $capabilityRows, $contractRows];
    }

    private function normalizeRows(mixed $value): array
    {
        if (!is_array($value) || $value === []) {
            return [];
        }

        if (is_array($value[0] ?? null)) {
            return array_values(array_filter($value, 'is_array'));
        }

        return [$value];
    }

    
 private function syncVendorInfo(Vendor $vendor, array $rows): void
{
    if ($rows === []) {
        return;
    }

    $row = $rows[0];

    $hasBankData = filled($row['bank_name'] ?? null)
        && filled($row['account_name'] ?? null)
        && filled($row['account_no'] ?? null);

    if (!$hasBankData) {
        return;
    }

    $payload = [
        'contact_name'  => $row['contact_name'] ?? null,
        'role'          => $row['role'] ?? 'sales',
        'alt_phone'     => $row['alt_phone'] ?? null,
        'bank_name'     => $row['bank_name'],
        'branch_name'   => $row['branch_name'] ?? null,
        'account_name'  => $row['account_name'],
        'account_no'    => $row['account_no'],
        'routing_no'    => $row['routing_no'] ?? null,
        'swift_code'    => $row['swift_code'] ?? null,
        'address_line1' => $row['address_line1'] ?? null,
        'address_line2' => $row['address_line2'] ?? null,
        'city'          => $row['city'] ?? null,
        'district'      => $row['district'] ?? null,
        'postal_code'   => $row['postal_code'] ?? null,
        'country_code'  => $row['country_code'] ?? 'BD',
        'zone'          => $row['zone'] ?? null,
        'status'        => $row['status'] ?? 'active',
        'is_default'    => true,
        'updated_by'    => auth()->id(),
    ];

    $defaultInfo = $vendor->defaultVendorInfo()->first();

    if ($defaultInfo) {
        $defaultInfo->update($payload);
        return;
    }

    $vendor->vendorInfo()->create($payload + ['created_by' => auth()->id()]);
}
    // private function syncVendorCapabilities(Vendor $vendor, array $rows): void
    // {
    //     foreach ($rows as $row) {
    //         $categoryId = isset($row['category_id']) ? (int) $row['category_id'] : null;

    //         if (!$categoryId) {
    //             continue;
    //         }

    //         $vendor->categoryCapabilities()->updateOrCreate(
    //             ['category_id' => $categoryId],
    //             [
    //                 'product_id' => isset($row['product_id']) ? (int) $row['product_id'] : null,
    //                 'vendor_group' => strtolower((string) ($row['vendor_group'] ?? $vendor->vendor_type ?? 'reseller')),
    //                 'capability_level' => $row['capability_level'] ?? 'standard',
    //                 'default_lead_days' => (int) ($row['default_lead_days'] ?? 0),
    //                 'moq' => (float) ($row['moq'] ?? 0),
    //             ]
    //         );
    //     }
    // }

    private function syncVendorCapabilities(Vendor $vendor, array $rows): void
{
    $touchedCategoryIds = [];

    foreach ($rows as $row) {
        // ✅ category_id may be a single value OR an array from the multi-select
        $categoryIds = isset($row['category_id'])
            ? (array) $row['category_id']
            : [];

        // ✅ product_id may also be an array
        $productIds = isset($row['product_id'])
            ? (array) $row['product_id']
            : [null];

        $categoryIds = array_filter(array_map('intval', $categoryIds));

        if (empty($categoryIds)) {
            continue;
        }

        $touchedCategoryIds = array_merge($touchedCategoryIds, $categoryIds);

        foreach (array_values($categoryIds) as $index => $categoryId) {
            $resolvedProductId = null;
            if (!empty($productIds)) {
                $candidateProduct = $productIds[$index] ?? $productIds[0] ?? null;
                $resolvedProductId = $candidateProduct !== null && $candidateProduct !== ''
                    ? (int) $candidateProduct
                    : null;
            }

            $vendor->categoryCapabilities()->updateOrCreate(
                ['category_id' => $categoryId],
                [
                    'product_id'        => $resolvedProductId,
                    'vendor_group'      => strtolower((string) ($row['vendor_group'] ?? $vendor->vendor_type ?? 'reseller')),
                    'capability_level'  => $row['capability_level'] ?? 'standard',
                    'default_lead_days' => (int) ($row['default_lead_days'] ?? 0),
                    'moq'               => (float) ($row['moq'] ?? 0),
                ]
            );
        }
    }

    $touchedCategoryIds = array_values(array_unique(array_filter(array_map('intval', $touchedCategoryIds))));
    if ($rows === []) {
        $vendor->categoryCapabilities()->delete();
        return;
    }
    if ($touchedCategoryIds === []) {
        return;
    }

    $vendor->categoryCapabilities()
        ->whereNotIn('category_id', $touchedCategoryIds)
        ->delete();
}

    private function syncVendorContracts(Vendor $vendor, array $rows, bool $replaceExisting = false): void
    {
        if ($replaceExisting) {
            $vendor->contracts()->delete();
        }

        foreach ($rows as $row) {
            $items = $this->normalizeRows($row['items'] ?? []);

            $contract = $vendor->contracts()->create([
                'company_id' => (int) ($row['company_id'] ?? $vendor->company_id),
                'contract_no' => $row['contract_no'] ?? ('CTR-' . now()->format('YmdHis')),
                'start_date' => $row['start_date'] ?? null,
                'end_date' => $row['end_date'] ?? null,
                'terms' => $row['terms'] ?? null,
                'sla' => $row['sla'] ?? null,
                'status' => $row['status'] ?? 'active',
                'created_by' => auth()->id(),
                'updated_by' => auth()->id(),
            ]);

            if ($items === []) {
                continue;
            }

            $contract->contractItems()->createMany(
                collect($items)
                    ->filter(fn ($item) => is_array($item) && !empty($item['product_id']))
                    ->map(fn ($item) => [
                        'product_id' => (int) $item['product_id'],
                        'contract_price' => (float) ($item['contract_price'] ?? 0),
                        'rebate' => (float) ($item['rebate'] ?? 0),
                    ])
                    ->values()
                    ->all()
            );
        }
    }

    private function freshVendor(Vendor $vendor): Vendor
    {
        return $vendor->fresh([
            'company',
            'vendorInfo',
            'defaultVendorInfo',
            'categoryCapabilities',
            'contracts',
            'contractItems',
            'latestKpi',
            'creator',
            'updater',
        ]);
    }

    private function generateUniqueVendorCode(): string
{
    return DB::transaction(function () {
        $year = now()->format('y');
        $month = now()->format('m');
        $prefix = "VN-{$year}{$month}";
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = Vendor::withTrashed()
            ->where('vendor_code', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $nextSequence = $last
            ? ((int) substr($last->vendor_code, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
    });
}
}