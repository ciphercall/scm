<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicPurchaseOrderItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $brand = $this->relationLoaded('brand') ? $this->brand : null;

        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'product' => $this->productArray($product),
            'quantity' => (float) $this->quantity,
            'receivedQty' => (float) ($this->receivedQty ?? 0),
            'acceptedQty' => (float) ($this->acceptedQty ?? 0),
            'rejectedQty' => (float) ($this->rejectedQty ?? 0),
            'pendingQty' => (float) $this->getPendingQty(),
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unitPrice' => (float) $this->unitPrice,
            'discount' => (float) ($this->discount ?? 0),
            'discountPercent' => (float) ($this->discountPercent ?? 0),
            'taxRate' => (float) ($this->taxRate ?? 0),
            'vatRate' => (float) ($this->vatRate ?? 0),
            'vatAmount' => (float) ($this->vatAmount ?? 0),
            'amount' => (float) $this->amount,
            'taxAmount' => (float) $this->taxAmount,
            'totalAmount' => (float) $this->totalAmount,
            'brand' => $brand ? [
                'id' => $brand->id,
                'name' => $brand->name,
            ] : null,
            'origin' => $this->origin,
            'specifications' => $this->specifications,
            'packagingType' => $this->packagingType,
            'withPackaging' => (bool) $this->withPackaging,
            'expectedDeliveryDate' => $this->expectedDeliveryDate,
            'leadTimeDays' => $this->leadTimeDays,
            'warrantyDays' => $this->warrantyDays,
            'warrantyTerms' => $this->warrantyTerms,
            'remarks' => $this->remarks,
            'status' => $this->status,
        ];
    }

    private function productArray(?\App\Models\Product $product): ?array
    {
        if (!$product) {
            return null;
        }

        return [
            'id' => $product->id,
            'productId' => $product->productId,
            'productName' => $product->productName,
            'isRawMaterial' => (bool) $product->isRawMaterial,
            'unitId' => $product->unitId,
            'categoryId' => $product->categoryId,
            'categoryName' => $product->category?->name ?? null,
            'subCategoryId' => $product->subCategoryId,
            'subCategoryName' => $product->subCategory?->subCategoryName ?? null,
            'childCategoryId' => $product->childCategoryId,
            'childCategoryName' => $product->childCategory?->childCategoryName ?? null,
        ];
    }
}
