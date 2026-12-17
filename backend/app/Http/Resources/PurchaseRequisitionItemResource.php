<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PurchaseRequisitionItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,

            // Product
            'productId' => $this->productId,
            'product' => new ProductResource($this->whenLoaded('product')),

            // Vendor
            'preferredVendorId' => $this->preferredVendorId,
            'preferredVendor' => $this->whenLoaded('preferredVendor', fn () => $this->preferredVendor ? [
                'id' => $this->preferredVendor->id,
                'vendorCode' => $this->preferredVendor->vendor_code,
                'displayName' => $this->preferredVendor->display_name,
                'legalName' => $this->preferredVendor->legal_name,
            ] : null),

            // Quantities
            'quantity' => $this->quantity,
            'orderedQty' => $this->orderedQty,
            'pendingQty' => $this->getPendingQty(),
            'quotedQty' => $this->when(
                array_key_exists('quotedQty', $this->resource->getAttributes()),
                fn () => $this->quotedQty,
            ),
            'availableSectorStocks' => $this->when(
                array_key_exists('availableSectorStocks', $this->resource->getAttributes()),
                fn () => $this->availableSectorStocks,
            ),
            'lastPoPrice' => $this->lastPoPrice,
            'remainingQuoteQty' => $this->when(
                array_key_exists('remainingQuoteQty', $this->resource->getAttributes()),
                fn () => $this->remainingQuoteQty,
            ),
            'isQuoteComplete' => $this->when(
                array_key_exists('isQuoteComplete', $this->resource->getAttributes()),
                fn () => (bool) $this->isQuoteComplete,
            ),
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),

            // Pricing
            'estimatedPrice' => $this->estimatedPrice,
            'amount' => $this->amount,
            'taxRate' => $this->taxRate,
            'taxAmount' => $this->taxAmount,
            'totalAmount' => $this->totalAmount,

            // Meta
            'status' => $this->status,
            'specifications' => $this->specifications,
            'remarks' => $this->remarks,

            // Links
            'requestItemId' => $this->requestItemId,

            // Timestamps
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
