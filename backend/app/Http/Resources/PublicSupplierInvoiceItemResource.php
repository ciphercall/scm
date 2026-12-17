<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicSupplierInvoiceItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;

        return [
            'id' => $this->id,
            'invoiceId' => $this->invoiceId,
            'productId' => $this->productId,
            'poItemId' => $this->poItemId,
            'grnItemId' => $this->grnItemId,
            'product' => $this->productArray($product),
            'productName' => $product?->productName ?? $product?->productId ?? null,
            'quantity' => (float) $this->quantity,
            'addQty' => (float) ($this->addQty ?? 0),
            'deductQty' => (float) ($this->deductQty ?? 0),
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unitPrice' => (float) $this->unitPrice,
            'discount' => (float) ($this->discount ?? 0),
            'discountPercent' => (float) ($this->discountPercent ?? 0),
            'taxRate' => (float) ($this->taxRate ?? 0),
            'taxAmount' => (float) $this->taxAmount,
            'roundAmount' => (float) ($this->roundAmount ?? 0),
            'amount' => (float) $this->amount,
            'poQty' => $this->poQty !== null ? (float) $this->poQty : null,
            'poPrice' => $this->poPrice !== null ? (float) $this->poPrice : null,
            'grnQty' => $this->grnQty !== null ? (float) $this->grnQty : null,
            'qtyVariance' => $this->qtyVariance !== null ? (float) $this->qtyVariance : null,
            'priceVariance' => $this->priceVariance !== null ? (float) $this->priceVariance : null,
            'remarks' => $this->remarks,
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
