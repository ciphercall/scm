<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductRequestItemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
   public function toArray(Request $request): array
    {
        $imagePath = $this->image
            ? trim(config('imagepath.product_request_item'), '/') . $this->image
            : null;

        $imageUrl = $imagePath
            ? rtrim($request->root(), '/') . '/' . ltrim($imagePath, '/')
            : null;

        $imageMissing = filled($this->image)
            && ! \App\Support\StorageGuard::publicFileExists(config('imagepath.product_request_item'), $this->image);

        $multiImageUrls = collect($this->multiImage ?? [])
            ->map(function ($image) use ($request) {
                return rtrim($request->root(), '/') . '/'
                    . ltrim(trim(config('imagepath.product_request_item'), '/') . $image, '/');
            })
            ->values();

        return [
            'id' => $this->id,
            'requestId' => $this->requestId,
            'productId' => $this->productId,
            'departmentId' => $this->departmentId,

            'requestedQty' => (float) $this->requestedQty,
            'approvedQty' => $this->approvedQty !== null ? (float) $this->approvedQty : null,
            'issuedQty' => (float) $this->issuedQty,
            'pendingQty' => (float) $this->pendingQty,

            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'estimatedUnitPrice' => (float) $this->estimatedUnitPrice,
            'estimatedAmount' => (float) $this->estimatedAmount,

            'status' => $this->status,
            'fulfillmentSource' => $this->fulfillmentSource,
            'remarks' => $this->remarks,

            // Single image
            'image' => $this->image,
            'imageUrl' => $imageUrl,
            'imageMissing' => $imageMissing,

            // Multiple images
            'multiImage' => $this->multiImage ?? [],
            'multiImageUrls' => $multiImageUrls,

            'rejectionReason' => $this->rejectionReason,

            'product' => $this->whenLoaded('product', function () {
                return [
                    'id' => $this->product?->id,
                    'productId' => $this->product?->productId,
                    'productName' => $this->product?->productName,
                    'isSecretCode' => (bool) ($this->product?->isSecretCode ?? false),
                    'secretCode' => $this->product?->secretCode,
                    'basePrice' => $this->product?->basePrice
                        ? (float) $this->product->basePrice
                        : 0,
                    'sizeOrWeight' => $this->product?->sizeOrWeight
                        ? (float) $this->product->sizeOrWeight
                        : null,
                    'status' => $this->product?->status,

                    'unit' => $this->product?->relationLoaded('unit') ? [
                        'id' => $this->product?->unit?->id,
                        'name' => $this->product?->unit?->name,
                    ] : null,

                    'category' => $this->product?->relationLoaded('category') ? [
                        'id' => $this->product?->category?->id,
                        'name' => $this->product?->category?->name,
                    ] : null,

                    'subCategory' => $this->product?->relationLoaded('subCategory') ? [
                        'id' => $this->product?->subCategory?->id,
                        'subCategoryName' => $this->product?->subCategory?->subCategoryName,
                    ] : null,

                    'childCategory' => $this->product?->relationLoaded('childCategory') ? [
                        'id' => $this->product?->childCategory?->id,
                        'childCategoryName' => $this->product?->childCategory?->childCategoryName,
                    ] : null,
                ];
            }),

            'department' => $this->whenLoaded('department', function () {
                return [
                    'id' => $this->department?->id,
                    'name' => $this->department?->name,
                ];
            }),
            'withSample' => (bool) $this->withSample,

            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
