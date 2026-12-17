<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Unit;
use Illuminate\Support\Facades\Log;

class UomResolverService
{
    /**
     * Resolve a unit id from payload, product default, or legacy string name.
     */
    public function resolveUomId(
        mixed $uomId,
        mixed $uomOrUnit = null,
        ?int $productId = null,
        ?int $companyId = null
    ): ?int {
        if ($uomId !== null && $uomId !== '') {
            $id = (int) $uomId;
            if ($id > 0) {
                return $id;
            }
        }

        if (is_numeric($uomOrUnit) && (int) $uomOrUnit > 0) {
            return (int) $uomOrUnit;
        }

        if (is_string($uomOrUnit) && trim($uomOrUnit) !== '') {
            $resolved = $this->resolveByName(trim($uomOrUnit), $companyId);
            if ($resolved) {
                return $resolved;
            }
        }

        if ($productId) {
            $product = Product::query()->find($productId);
            if ($product?->unitId) {
                return (int) $product->unitId;
            }
        }

        return null;
    }

    public function resolveByName(string $name, ?int $companyId = null): ?int
    {
        $query = Unit::query()->whereRaw('LOWER(TRIM(name)) = ?', [strtolower(trim($name))]);

        if ($companyId) {
            $scoped = (clone $query)->where('companyId', $companyId)->value('id');
            if ($scoped) {
                return (int) $scoped;
            }
        }

        $id = $query->value('id');

        return $id ? (int) $id : null;
    }

    /**
     * Resolve the operational quantity from a line payload.
     *
     * @param  array<string, mixed>  $item
     */
    public function resolveLineQuantity(array $item): float
    {
        foreach ([
            'quantity',
            'requestedQty',
            'approvedQty',
            'issuedQty',
            'returnedQty',
            'returnQty',
            'acceptedQty',
            'rejectedQty',
            'receivedQty',
            'receiveQty',
            'orderedQty',
            'dispatchedQty',
            'transferQty',
        ] as $field) {
            if (array_key_exists($field, $item) && $item[$field] !== null && $item[$field] !== '') {
                return (float) $item[$field];
            }
        }

        return 0.0;
    }

    /**
     * Apply uomId + baseQuantity (factor 1 until UnitConversionService) on line payload.
     *
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    public function normalizeLineItem(array $item, ?int $productId = null, ?int $companyId = null): array
    {
        $uomOrUnit = $item['uom'] ?? $item['unit'] ?? $item['uomName'] ?? null;
        $uomId = $this->resolveUomId(
            $item['uomId'] ?? null,
            $uomOrUnit,
            $productId ?? (isset($item['productId']) ? (int) $item['productId'] : null),
            $companyId
        );

        if (!$uomId) {
            Log::warning('UOM could not be resolved for line item', [
                'productId' => $productId ?? ($item['productId'] ?? null),
                'uom' => $uomOrUnit,
            ]);
        }

        $quantity = $this->resolveLineQuantity($item);
        $conversionFactor = (float) ($item['conversionFactor'] ?? 1);
        $baseQuantity = $item['baseQuantity'] ?? ($quantity * $conversionFactor);

        $normalized = $item;
        $normalized['uomId'] = $uomId;
        unset($normalized['uom'], $normalized['unit']);
        $normalized['conversionFactor'] = $conversionFactor;
        $normalized['baseQuantity'] = $baseQuantity;

        return $normalized;
    }

    public function uomName(?int $uomId): ?string
    {
        if (!$uomId) {
            return null;
        }

        return Unit::query()->whereKey($uomId)->value('name');
    }
}
