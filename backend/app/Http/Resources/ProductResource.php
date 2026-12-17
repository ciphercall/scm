<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductResource extends JsonResource
{
    use ExposesUserAttribution;
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $brand = $this->resolveBrand();
        // $imagePath = trim(config('imagepath.product'), '/') . $this->image;
        // $imageUrl = $this->image
        //     ? rtrim($request->root(), '/') . '/' . ltrim($imagePath, '/')
        //     : asset('images/blank-image.png');

        $basePath = trim(config('imagepath.product'), '/');
        $baseUrl = rtrim($request->root(), '/');

        // Single image (existing)
        $imageUrl = $this->image
            ? $baseUrl . '/' . $basePath . '/' . ltrim($this->image, '/')
            : asset('images/blank-image.png');

        // True when a stored file name is recorded but the file is gone from disk
        // (failed upload, deleted file, wrong permissions) — lets the UI say
        // "image missing" instead of rendering a broken image.
        $imageMissing = filled($this->image)
            && ! \App\Support\StorageGuard::publicFileExists(config('imagepath.product'), $this->image);

        // Multiple images
        $multiImages = collect($this->multiImage ?? [])
            ->filter()
            ->map(function ($image) use ($baseUrl, $basePath) {
                return $baseUrl . '/' . $basePath . '/' . ltrim($image, '/');
            })
            ->values()
            ->toArray();

        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'oldProductId' => $this->oldProductId,
            'productName' => $this->productName,
            'isSecretCode' => (bool) $this->isSecretCode,   
            'secretCode' => $this->secretCode, 
            'productType' => $this->productType,
            'sn' => $this->sn,
            'qrCode' => $this->qrCode,
            'batchNo' => $this->batchNo,
            'brandId' => $brand['id'] ?? $this->brandId,
            'brand' => $brand,
            'brandName' => $brand['name'] ?? null,
            'variant' => $this->variant,
            'barcode' => $this->barcode,
            'defaultBatchNo' => $this->defaultBatchNo,
            'hasBatchTracking' => $this->hasBatchTracking,
            'hasExpiryTracking' => $this->hasExpiryTracking,
            'hasSerialTracking' => $this->hasSerialTracking,
            'shelfLifeDays' => $this->shelfLifeDays,
            'reorderLevel' => $this->reorderLevel,
            'minQuantity' => $this->minQuantity,
            'maxQuantity' => $this->maxQuantity,
            'overHeadCost' => $this->overHeadCost,
            'safetyStock' => $this->safetyStock,
            'leadTimeDays' => $this->leadTimeDays,
            'qcRequired' => $this->qcRequired,
            'qcParameters' => $this->qcParameters,
            'qcSamplingMethod' => $this->qcSamplingMethod,
            'storageCondition' => $this->storageCondition,
            'storageTemp' => $this->storageTemp,
            'handlingInstructions' => $this->handlingInstructions,
            'warrantyMonths' => $this->warrantyMonths,
            'warrantyPolicy' => $this->warrantyPolicy,
            'hasWarranty' => $this->hasWarranty,
            'weight' => $this->weight,
            'weightUnit' => $this->weightUnit,
            'length' => $this->length,
            'width' => $this->width,
            'height' => $this->height,
            'dimensionUnit' => $this->dimensionUnit,
            'costingMethod' => $this->costingMethod,
            'lastPurchasePrice' => $this->lastPurchasePrice,
            'averagePurchasePrice' => $this->averagePurchasePrice,
            'abcClass' => $this->abcClass,
            'isConsumable' => $this->isConsumable,
            'isAsset' => $this->isAsset,
            'isService' => $this->isService,
            'isRawMaterial' => $this->isRawMaterial,
            'isScaleable' => $this->isScaleable,
            'isPersonal' => $this->isPersonal,
            'isForeign' => $this->isForeign,
            'preferredVendor' => $this->relationLoaded('preferredVendor') && $this->preferredVendor ? [
                'id' => $this->preferredVendor->id,
                'tradeName' => $this->preferredVendor->tradeName,
            ] : null,
            'company' => [
                'id' => $this->relationLoaded('company') ? $this->company?->id : null,
                'nameEn' => $this->relationLoaded('company') ? $this->company?->nameEn : null,
            ],
            'category' => [
                'id' => $this->relationLoaded('category') ? $this->category?->id : null,
                'name' => $this->relationLoaded('category') ? $this->category?->name : null,
            ],
            'subCategory' => [
                'id' => $this->relationLoaded('subCategory') ? $this->subCategory?->id : null,
                'subCategoryName' => $this->relationLoaded('subCategory') ? $this->subCategory?->subCategoryName : null,
            ],
            'childCategory' => [
                'id' => $this->relationLoaded('childCategory') ? $this->childCategory?->id : null,
                'childCategoryName' => $this->relationLoaded('childCategory') ? $this->childCategory?->childCategoryName : null,
            ],
            'unit' => [
                'id' => $this->relationLoaded('unit') ? $this->unit?->id : null,
                'name' => $this->relationLoaded('unit') ? $this->unit?->name : null,
            ],
            'uomGroupId' => $this->uomGroupId,
            'uomGroup' => $this->whenLoaded('uomGroup', fn () => [
                'id' => $this->uomGroup?->id,
                'name' => $this->uomGroup?->name,
            ]),
            'defaultPurchaseUomId' => $this->defaultPurchaseUomId,
            'defaultIssueUomId' => $this->defaultIssueUomId,
            'defaultTransferUomId' => $this->defaultTransferUomId,
            'defaultSaleUomId' => $this->defaultSaleUomId,
            'allowedUoms' => $this->whenLoaded('allowedUoms', fn () => $this->allowedUoms->map(fn ($row) => [
                'id' => $row->unitId,
                'unitId' => $row->unitId,
                'name' => $row->unit?->name,
            ])->values()),
            'image' => $imageUrl,
            'imageMissing' => $imageMissing,
            'multiImage' => $multiImages,
            'basePrice' => $this->basePrice,
            'sizeOrWeight' => $this->sizeOrWeight,
            'shortName' => $this->shortName,
            'productForm' => $this->productForm,
            'warranty' => $this->warranty,
            'minStock' => $this->minStock,
            'description' => $this->description,
            // 'crBy' => $this->createdBy ? $this->createdBy->name : null,
            // 'appBy' => $this->approvedBy ? $this->approvedBy->name : null,
            'crBy' => $this->relationLoaded('createdBy') ? optional($this->getRelation('createdBy'))->name : null,
            'appBy' => $this->relationLoaded('approvedBy') ? optional($this->getRelation('approvedBy'))->name : null,
            'status' => $this->status,
            'currentStock' => $this->currentStock ?? null,
            'isLowStock' => $this->isLowStock ?? null,
            ...$this->legacyAttributionPayload(),

        ];
    }

    private function resolveBrand(): ?array
    {
        if ($this->relationLoaded('brandRecord') && $this->brandRecord) {
            return [
                'id' => $this->brandRecord->id,
                'name' => $this->brandRecord->name,
                'categoryId' => $this->brandRecord->categoryId,
                'category' => $this->brandRecord->category ? [
                    'id' => $this->brandRecord->category->id,
                    'name' => $this->brandRecord->category->name,
                ] : null,
                'contactNumber' => $this->brandRecord->contactNumber,
                'description' => $this->brandRecord->description,
            ];
        }

        $brandName = trim((string) ($this->brand ?? ''));

        if ($brandName === '') {
            return null;
        }

        return [
            'id' => $this->brandId,
            'name' => $brandName,
        ];
    }
}