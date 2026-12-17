<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicGrnItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $poItem = $this->relationLoaded('poItem') ? $this->poItem : null;

        return [
            'id' => $this->id,
            'grnId' => $this->grnId,
            'poItemId' => $this->poItemId,
            'productId' => $this->productId,
            'product' => $this->productArray($product),
            'orderedQty' => (float) ($this->orderedQty ?? 0),
            'previouslyReceivedQty' => (float) ($this->previouslyReceivedQty ?? 0),
            'receivedQty' => (float) ($this->receivedQty ?? 0),
            'acceptedQty' => (float) ($this->acceptedQty ?? 0),
            'rejectedQty' => (float) ($this->rejectedQty ?? 0),
            'pendingQcQty' => (float) ($this->pendingQcQty ?? 0),
            'adjustedQty' => (float) ($this->adjustedQty ?? 0),
            'stockPostedQty' => (float) ($this->stockPostedQty ?? 0),
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unitPrice' => (float) ($this->unitPrice ?? 0),
            'poPrice' => $poItem ? (float) $poItem->unitPrice : null,
            'totalAmount' => (float) ($this->totalAmount ?? 0),
            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'serialNo' => $this->serialNo,
            'manufactureDate' => $this->manufactureDate,
            'expiryDate' => $this->expiryDate,
            'rejectionReason' => $this->rejectionReason,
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
