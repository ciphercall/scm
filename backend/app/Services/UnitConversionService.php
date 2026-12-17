<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductAllowedUom;
use App\Models\UomGroupUnit;
use App\Models\Unit;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class UnitConversionService
{
    public function __construct(
        private readonly UomResolverService $uomResolver
    ) {}

    /**
     * Convert quantity from operational UOM to product base (stock) UOM.
     *
     * @return array{baseQuantity: float, conversionFactor: float, baseUomId: int|null, uomId: int|null}
     */
    public function convert(
        int $productId,
        int $fromUomId,
        float $quantity,
        ?int $vendorId = null,
        string $usage = 'purchase'
    ): array {
        $product = Product::query()->with(['allowedUoms'])->findOrFail($productId);
        $baseUomId = (int) ($product->unitId ?? 0);

        if ($fromUomId === $baseUomId || $baseUomId === 0) {
            return [
                'uomId' => $fromUomId ?: null,
                'baseUomId' => $baseUomId ?: $fromUomId,
                'conversionFactor' => 1.0,
                'baseQuantity' => $quantity,
            ];
        }

        $factor = $this->resolveFactor($product, $fromUomId, $baseUomId, $vendorId, $usage);

        return [
            'uomId' => $fromUomId,
            'baseUomId' => $baseUomId,
            'conversionFactor' => $factor,
            'baseQuantity' => round($quantity * $factor, 4),
        ];
    }

    public function operationalToBase(
        int $productId,
        int $fromUomId,
        float $quantity,
        string $usage = 'issue',
        ?int $vendorId = null
    ): array {
        return $this->convert($productId, $fromUomId, $quantity, $vendorId, $usage);
    }

    /**
     * Convert operational quantity to base using line metadata when possible.
     *
     * @param  array<string, mixed>  $item
     */
    public function operationalToBaseForLine(
        array $item,
        int $productId,
        string $usage = 'issue',
        ?int $vendorId = null
    ): float {
        $quantity = $this->uomResolver->resolveLineQuantity($item);
        $uomId = isset($item['uomId']) && is_numeric($item['uomId']) ? (int) $item['uomId'] : null;

        if ($quantity <= 0) {
            return 0.0;
        }

        if ($uomId) {
            return (float) $this->operationalToBase($productId, $uomId, $quantity, $usage, $vendorId)['baseQuantity'];
        }

        $factor = (float) ($item['conversionFactor'] ?? 1);

        return round($quantity * $factor, 4);
    }

    /**
     * @param  array<string, mixed>  $item
     * @return array<string, mixed>
     */
    public function normalizeLineItem(array $item, ?int $productId = null, ?int $companyId = null, ?int $vendorId = null, string $usage = 'purchase'): array
    {
        $normalized = $this->uomResolver->normalizeLineItem($item, $productId, $companyId);
        $resolvedProductId = $productId ?? (isset($item['productId']) ? (int) $item['productId'] : null);
        $uomId = $normalized['uomId'] ?? null;

        if ($resolvedProductId && $uomId) {
            $quantity = $this->uomResolver->resolveLineQuantity($item);
            $converted = $this->convert($resolvedProductId, (int) $uomId, $quantity, $vendorId, $usage);
            $normalized['conversionFactor'] = $converted['conversionFactor'];
            $normalized['baseQuantity'] = $converted['baseQuantity'];
        }

        return $normalized;
    }

    public function factorBetween(int $fromUomId, int $toUomId, ?int $uomGroupId = null): float
    {
        if ($fromUomId === $toUomId) {
            return 1.0;
        }

        if (!$uomGroupId) {
            return 1.0;
        }

        $from = UomGroupUnit::query()
            ->where('uomGroupId', $uomGroupId)
            ->where('unitId', $fromUomId)
            ->where('isActive', true)
            ->value('conversionFactorToReference');

        $to = UomGroupUnit::query()
            ->where('uomGroupId', $uomGroupId)
            ->where('unitId', $toUomId)
            ->where('isActive', true)
            ->value('conversionFactorToReference');

        if (!$from || !$to || (float) $to === 0.0) {
            return 1.0;
        }

        return (float) $from / (float) $to;
    }

    /**
     * Allowed units for a product in a given usage context.
     */
    public function unitOptions(int $productId, string $usage = 'purchase', ?int $vendorId = null): Collection
    {
        $product = Product::query()
            ->with(['allowedUoms.unit', 'unit'])
            ->findOrFail($productId);

        if (!$product->uomGroupId) {
            $unit = $product->unit;

            return collect($unit ? [[
                'id' => $unit->id,
                'name' => $unit->name,
                'conversionFactor' => 1.0,
                'isDefault' => true,
            ]] : []);
        }

        $allowedIds = $product->allowedUoms->pluck('unitId')->filter()->all();

        if (empty($allowedIds)) {
            $allowedIds = UomGroupUnit::query()
                ->where('uomGroupId', $product->uomGroupId)
                ->where('isActive', true)
                ->pluck('unitId')
                ->all();
        }

        $defaultUomId = match ($usage) {
            'purchase' => $product->defaultPurchaseUomId ?? $product->unitId,
            'issue' => $product->defaultIssueUomId ?? $product->unitId,
            'transfer' => $product->defaultTransferUomId ?? $product->unitId,
            'sale' => $product->defaultSaleUomId ?? $product->unitId,
            default => $product->unitId,
        };

        return UomGroupUnit::query()
            ->with('unit')
            ->where('uomGroupId', $product->uomGroupId)
            ->whereIn('unitId', $allowedIds)
            ->where('isActive', true)
            ->get()
            ->map(function (UomGroupUnit $row) use ($product, $defaultUomId) {
                $factor = $this->factorBetween((int) $row->unitId, (int) $product->unitId, (int) $product->uomGroupId);

                return [
                    'id' => $row->unitId,
                    'name' => $row->unit?->name,
                    'conversionFactor' => $factor,
                    'isDefault' => (int) $row->unitId === (int) $defaultUomId,
                ];
            })
            ->values();
    }

    private function resolveFactor(Product $product, int $fromUomId, int $baseUomId, ?int $vendorId, string $usage): float
    {
        if ($vendorId && $usage === 'purchase' && class_exists(\App\Models\VendorProductPrice::class)) {
            $vendorPrice = \App\Models\VendorProductPrice::query()
                ->where('vendorId', $vendorId)
                ->where('productId', $product->id)
                ->where('purchaseUomId', $fromUomId)
                ->whereNotNull('conversionFactorToBase')
                ->first();

            if ($vendorPrice) {
                return (float) $vendorPrice->conversionFactorToBase;
            }
        }

        if ($product->uomGroupId) {
            return $this->factorBetween($fromUomId, $baseUomId, (int) $product->uomGroupId);
        }

        return 1.0;
    }

    public function assertUnitAllowedForProduct(int $productId, int $uomId): void
    {
        $product = Product::query()->with('allowedUoms')->findOrFail($productId);

        if (!$product->isScaleable) {
            return;
        }

        $allowed = $product->allowedUoms->pluck('unitId')->map(fn ($id) => (int) $id);

        if ($allowed->isEmpty()) {
            return;
        }

        if (!$allowed->contains($uomId)) {
            throw ValidationException::withMessages([
                'uomId' => 'Selected unit is not allowed for this product.',
            ]);
        }
    }
}
