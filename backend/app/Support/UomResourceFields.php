<?php

namespace App\Support;

use App\Models\Unit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Resources\Json\JsonResource;
use InvalidArgumentException;

/**
 * Standard API fields for UOM on transaction line resources.
 */
final class UomResourceFields
{
    public static function fromModel(Model|JsonResource $source, string $idColumn = 'uomId', ?string $relationName = 'unit'): array
    {
        $model = $source instanceof JsonResource ? $source->resource : $source;

        if (!$model instanceof Model) {
            throw new InvalidArgumentException(
                'UomResourceFields::fromModel() expects an Eloquent model or JsonResource wrapping a model.'
            );
        }

        $uomId = $model->{$idColumn} ?? null;
        $unit = null;

        if ($relationName && $model->relationLoaded($relationName)) {
            $unit = $model->{$relationName};
        }

        $uomName = $unit?->name ?? null;

        if (!$uomName && $uomId) {
            $uomName = Unit::query()->whereKey($uomId)->value('name');
        }

        // Fallback to product default unit when line uomId was never persisted.
        if ((!$uomId || !$uomName) && $model->relationLoaded('product')) {
            $product = $model->product;
            $productUnit = null;
            if ($product && $product->relationLoaded('unit')) {
                $productUnit = $product->unit;
            }
            if (!$uomId && ($product?->unitId || $productUnit?->id)) {
                $uomId = (int) ($product->unitId ?? $productUnit->id);
            }
            if (!$uomName) {
                $uomName = $productUnit?->name
                    ?? ($uomId ? Unit::query()->whereKey($uomId)->value('name') : null);
            }
        }

        $quantity = (float) (
            $model->quantity
            ?? $model->requestedQty
            ?? $model->receivedQty
            ?? $model->orderedQty
            ?? 0
        );
        $baseQuantity = $model->baseQuantity ?? null;
        $conversionFactor = $model->conversionFactor ?? null;

        if ($baseQuantity === null && $quantity > 0) {
            $baseQuantity = $quantity;
        }
        if ($conversionFactor === null) {
            $conversionFactor = 1;
        }

        return [
            'uomId' => $uomId ? (int) $uomId : null,
            'uomName' => $uomName,
            'baseQuantity' => $baseQuantity !== null ? (float) $baseQuantity : null,
            'conversionFactor' => (float) $conversionFactor,
        ];
    }

    public static function nestedUnit(?Unit $unit): ?array
    {
        if (!$unit) {
            return null;
        }

        return [
            'id' => $unit->id,
            'name' => $unit->name,
        ];
    }
}
