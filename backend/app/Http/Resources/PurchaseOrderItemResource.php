<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PurchaseOrderItemResource extends JsonResource
{
    public function toArray($request)
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $unit    = $this->relationLoaded('unit') ? $this->unit : null;
        $brand   = $this->relationLoaded('brand') ? $this->brand : null;
        return [
            'id' => $this->id,
            'productId' => $this->productId,
            'prItemId' => $this->prItemId,
            'quotationItemId' => $this->quotationItemId,
            'product' => $product ? [
                'id' => $product->id,
                'productId' => $product->productId,
                'productName' => $product->productName,
                'isRawMaterial' => $product->isRawMaterial,
                'unitId' => $product->unitId,
                 'unit' => $product->relationLoaded('unit') && $product->unit
                ? [
                    'id' => $product->unit->id,
                    'name' => $product->unit->name,
                ]
                : null,

                'categoryId' => $product->categoryId,
                'category' => $product->relationLoaded('category') && $product->category
                    ? [
                        'id' => $product->category->id,
                        'name' => $product->category->name ?? null,
                        'categoryName' => $product->category->name ?? null,
                    ]
                    : null,

                'subCategoryId' => $product->subCategoryId,
                'subCategory' => $product->relationLoaded('subCategory') && $product->subCategory
                    ? [
                        'id' => $product->subCategory->id,
                        'name' => $product->subCategory->subCategoryName ?? null,
                        'subCategoryName' => $product->subCategory->subCategoryName ?? null,
                    ]
                    : null,



                                'childCategoryId' => $product->childCategoryId,
                                'childCategory' => $product->relationLoaded('childCategory') && $product->childCategory
                    ? [
                        'id' => $product->childCategory->id,
                        'name' => $product->childCategory->childCategoryName ?? null,
                        'childCategoryName' => $product->childCategory->childCategoryName ?? null,
                    ]
                    : null,
                            ] : null,
                            'quantity' => $this->quantity,
                            'receivedQty' => $this->receivedQty,
                            'acceptedQty' => $this->acceptedQty,
                            'rejectedQty' => $this->rejectedQty,
                            'pendingQty' => $this->getPendingQty(),
                            'uomId' => $this->uomId,
                        'unit' => $unit ? [
                            'id' => $unit->id,
                            'name' => $unit->name,
                        ] : null,

               
            'unitPrice' => $this->unitPrice,
            'discount' => $this->discount,
            'discountPercent' => $this->discountPercent,
            'taxRate' => $this->taxRate,
            'vatRate' => $this->vatRate,
            'vatAmount' => $this->vatAmount,
            'amount' => $this->amount,
            'taxAmount' => $this->taxAmount,
            'totalAmount' => $this->totalAmount,
            

            'brand' => $brand ? [
            'id' => $brand->id,
            'name' => $brand->name,
        ] : null,
            'origin' => $this->origin,
            'specifications' => $this->specifications,
            'focType' => $this->focType,
            'warrantyDays' => $this->warrantyDays,
            'warrantyTerms' => $this->warrantyTerms,
            'packagingType' => $this->packagingType,
            'withPackaging' => (bool) $this->withPackaging,
            'transportInclude' => (bool) $this->transportInclude,
            'remarks' => $this->remarks,
            'expectedDeliveryDate' => $this->expectedDeliveryDate,
            'leadTimeDays' => $this->leadTimeDays,
            'status' => $this->status,
        ];
    }
}

