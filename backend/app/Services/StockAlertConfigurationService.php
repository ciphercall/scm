<?php

namespace App\Services;

use App\Models\SectorStockPolicy;
use App\Models\Stock;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;

class StockAlertConfigurationService
{
    public function paginate(array $filters = [], int $perPage = 25): LengthAwarePaginator
    {
        $query = SectorStockPolicy::query()
            ->with([
                'product:id,productName,productId,reorderLevel,minQuantity,maxQuantity',
                'sector:id,name,salesPointName',
                'company:id,nameEn,nameBn',
                'updatedByUser:id,name,username',
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ]);

        if (!empty($filters['companyId'])) {
            $query->where('companyId', (int) $filters['companyId']);
        }

        if (array_key_exists('sectorIds', $filters) && is_array($filters['sectorIds'])) {
            if (count($filters['sectorIds']) === 0) {
                $query->whereRaw('1 = 0');
            } else {
                $query->whereIn('sectorId', $filters['sectorIds']);
            }
        } elseif (!empty($filters['sectorId'])) {
            $query->where('sectorId', (int) $filters['sectorId']);
        }

        if (!empty($filters['productId'])) {
            $query->where('productId', (int) $filters['productId']);
        }

        if (array_key_exists('isActive', $filters) && $filters['isActive'] !== null && $filters['isActive'] !== '') {
            $query->where('isActive', filter_var($filters['isActive'], FILTER_VALIDATE_BOOLEAN));
        }

        if (!empty($filters['search'])) {
            $search = trim((string) $filters['search']);
            $query->where(function ($builder) use ($search) {
                $builder->whereHas('product', function ($productQuery) use ($search) {
                    $productQuery->where('productName', 'ilike', "%{$search}%")
                        ->orWhere('productId', 'ilike', "%{$search}%");
                })->orWhereHas('sector', function ($sectorQuery) use ($search) {
                    $sectorQuery->where('name', 'ilike', "%{$search}%")
                        ->orWhere('salesPointName', 'ilike', "%{$search}%");
                });
            });
        }

        return $query->orderByDesc('updated_at')->orderByDesc('id')->paginate($perPage);
    }

    public function summary(?int $companyId = null, ?array $sectorIds = null): array
    {
        $base = SectorStockPolicy::query()
            ->when($companyId !== null, fn ($query) => $query->where('companyId', $companyId));

        if ($sectorIds !== null) {
            if (count($sectorIds) === 0) {
                $base->whereRaw('1 = 0');
            } else {
                $base->whereIn('sectorId', $sectorIds);
            }
        }

        $total = (clone $base)->count();
        $active = (clone $base)->where('isActive', true)->count();
        $inactive = (clone $base)->where('isActive', false)->count();

        $lowStockCount = 0;
        $activePolicies = (clone $base)
            ->where('isActive', true)
            ->get(['id', 'sectorId', 'productId', 'minQty', 'reorderLevel']);

        foreach ($activePolicies as $policy) {
            $qty = (float) Stock::query()
                ->where('sectorId', $policy->sectorId)
                ->where('productId', $policy->productId)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->sum('availableQty');

            $min = $policy->minQty ?? $policy->reorderLevel;
            if ($min !== null && $qty < (float) $min) {
                $lowStockCount++;
            }
        }

        return [
            'total' => $total,
            'active' => $active,
            'inactive' => $inactive,
            'lowStock' => $lowStockCount,
        ];
    }

    public function find(int $id): SectorStockPolicy
    {
        return SectorStockPolicy::query()
            ->with([
                'product:id,productName,productId,reorderLevel,minQuantity,maxQuantity',
                'sector:id,name,salesPointName',
                'company:id,nameEn,nameBn',
                'updatedByUser:id,name,username',
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->findOrFail($id);
    }

    public function create(array $data, int $userId): SectorStockPolicy
    {
        $payload = $this->normalizePayload($data);

        $policy = SectorStockPolicy::query()->updateOrCreate(
            [
                'sectorId' => $payload['sectorId'],
                'productId' => $payload['productId'],
            ],
            array_merge($payload, [
                'createdBy' => $userId,
                'updatedBy' => $userId,
            ])
        );

        return $policy->load([
            'product:id,productName,productId,reorderLevel,minQuantity,maxQuantity',
            'sector:id,name,salesPointName',
            'company:id,nameEn,nameBn',
            'updatedByUser:id,name,username',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ]);
    }

    public function update(SectorStockPolicy $policy, array $data, int $userId): SectorStockPolicy
    {
        $payload = $this->normalizePayload($data, forUpdate: true);
        $policy->update(array_merge($payload, ['updatedBy' => $userId]));

        return $policy->fresh([
            'product:id,productName,productId,reorderLevel,minQuantity,maxQuantity',
            'sector:id,name,salesPointName',
            'company:id,nameEn,nameBn',
            'updatedByUser:id,name,username',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ]);
    }

    public function deactivate(SectorStockPolicy $policy, int $userId): SectorStockPolicy
    {
        $policy->update([
            'isActive' => false,
            'updatedBy' => $userId,
        ]);

        return $policy->fresh([
            'product:id,productName,productId,reorderLevel,minQuantity,maxQuantity',
            'sector:id,name,salesPointName',
            'company:id,nameEn,nameBn',
            'updatedByUser:id,name,username',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ]);
    }

    /**
     * @param  array<int>  $productIds
     * @return array{configured: list<int>, missing: list<int>}
     */
    public function check(int $sectorId, array $productIds): array
    {
        $productIds = array_values(array_unique(array_map('intval', array_filter($productIds))));

        if ($productIds === []) {
            return ['configured' => [], 'missing' => []];
        }

        $configured = SectorStockPolicy::query()
            ->where('sectorId', $sectorId)
            ->whereIn('productId', $productIds)
            ->pluck('productId')
            ->map(fn ($id) => (int) $id)
            ->all();

        $configuredSet = array_fill_keys($configured, true);
        $missing = array_values(array_filter(
            $productIds,
            fn (int $id) => !isset($configuredSet[$id])
        ));

        return [
            'configured' => array_values($configured),
            'missing' => $missing,
        ];
    }

    private function normalizePayload(array $data, bool $forUpdate = false): array
    {
        $payload = [];

        if (!$forUpdate || array_key_exists('companyId', $data)) {
            if (isset($data['companyId'])) {
                $payload['companyId'] = (int) $data['companyId'];
            }
        }

        if (!$forUpdate || array_key_exists('sectorId', $data)) {
            if (isset($data['sectorId'])) {
                $payload['sectorId'] = (int) $data['sectorId'];
            }
        }

        if (!$forUpdate || array_key_exists('productId', $data)) {
            if (isset($data['productId'])) {
                $payload['productId'] = (int) $data['productId'];
            }
        }

        foreach (['minQty', 'maxQty', 'reorderLevel', 'safetyStock'] as $field) {
            if (array_key_exists($field, $data)) {
                $payload[$field] = $data[$field] === null || $data[$field] === ''
                    ? null
                    : (float) $data[$field];
            }
        }

        if (array_key_exists('isActive', $data)) {
            $payload['isActive'] = filter_var($data['isActive'], FILTER_VALIDATE_BOOLEAN);
        } elseif (!$forUpdate) {
            $payload['isActive'] = true;
        }

        if (array_key_exists('remarks', $data)) {
            $payload['remarks'] = $data['remarks'] ?: null;
        }

        // When reorderLevel is omitted but minQty is set, mirror minQty for alert compatibility.
        if (
            array_key_exists('minQty', $payload)
            && (!array_key_exists('reorderLevel', $payload) || $payload['reorderLevel'] === null)
            && $payload['minQty'] !== null
        ) {
            $payload['reorderLevel'] = $payload['minQty'];
        }

        return $payload;
    }
}
