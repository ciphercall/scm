<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SupplierInvoiceItemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->whenLoaded('product');

        return [
            'id' => $this->id,
            'invoiceId' => $this->invoiceId,
            'productId' => $this->productId,
            'poItemId' => $this->poItemId,
            'grnItemId' => $this->grnItemId,
            'product' => $this->relationLoaded('product') && $product ? [
                'id' => $product->id,
                'productId' => $product->productId,
                'productName' => $product->productName,
                'unitId' => $product->unitId,
                'categoryId' => $product->categoryId,
                'subCategoryId' => $product->subCategoryId,
                'childCategoryId' => $product->childCategoryId,
            ] : null,
            'productName' => $this->relationLoaded('product') && $product
                ? ($product->productName ?? $product->productId ?? null)
                : null,
            'quantity' => $this->quantity,
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unitPrice' => $this->unitPrice,
            'discount' => $this->discount,
            'discountPercent' => $this->discountPercent,
            'taxRate' => $this->taxRate,
            'taxAmount' => $this->taxAmount,
            'roundAmount' => $this->roundAmount,
            'amount' => $this->amount,
            'poQty' => $this->poQty,
            'poPrice' => $this->poPrice,
            'grnQty' => $this->grnQty,
            'qtyVariance' => (float) $this->qtyVariance,
            'priceVariance' => (float) $this->priceVariance,
            'remarks' => $this->remarks,
            'addQty' => $this->addQty,
            'deductQty' => $this->deductQty,
            'isRawMaterial' => $this->relationLoaded('product') && $product
                ? (bool) ($product->isRawMaterial ?? false)
                : false,
            'variance' => [
                'qty' => (float) $this->qtyVariance,
                'price' => (float) $this->priceVariance,
            ],
        ];

    }
}
