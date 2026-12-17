<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GrnItemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;

        return [
            'id' => $this->id,
            'grnId' => $this->grnId,
            'poItemId' => $this->poItemId,
            'productId' => $this->productId,
            'product' => $product ? [
                'id' => $product->id,
                'productId' => $product->productId,
                'productName' => $product->productName,
                'isRawMaterial' => $product->isRawMaterial,
                'unitId' => $product->unitId,
                'categoryId' => $product->categoryId,
                // Add the category name here so the frontend can display it
                'categoryName' => $product->category?->name ?? $product->category?->categoryName ?? 'N/A',
                'subCategoryId' => $product->subCategoryId,
                'childCategoryId' => $product->childCategoryId,
            ] : null,
            'productName' => $product?->productName,
            // Expose the category name flatly at the item root level for easier frontend consumption
            'categoryName' => $product->category?->name ?? $product->category?->categoryName ?? 'N/A',
            
            'orderedQty' => $this->orderedQty,
            'previouslyReceivedQty' => $this->previouslyReceivedQty,
            'receivedQty' => $this->receivedQty,
            'acceptedQty' => $this->acceptedQty,
            'rejectedQty' => $this->rejectedQty,
            'pendingQcQty' => $this->pendingQcQty,
            'adjustedQty' => $this->adjustedQty,
            'stockPostedQty' => $this->stockPostedQty,
            ...\App\Support\UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unit' => \App\Support\UomResourceFields::nestedUnit(
                $this->relationLoaded('unit') ? $this->unit : null
            ),
            'unitPrice' => $this->unitPrice,
            'poPrice' => $this->when(
                $this->relationLoaded('poItem') && $this->poItem,
                fn () => (float) $this->poItem->unitPrice
            ),
            'totalAmount' => $this->totalAmount,
            
            // Ensure this matches exactly what the frontend uses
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
}