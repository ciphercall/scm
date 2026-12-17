<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicPurchaseOrderResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $vendor = $this->relationLoaded('vendor') ? $this->vendor : null;
        $company = $this->relationLoaded('company') ? $this->company : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : 0);

        return [
            'id' => $this->id,
            'poNo' => $this->poNo,
            'poDate' => $this->poDate,
            'expectedDeliveryDate' => $this->expectedDeliveryDate,
            'validUntil' => $this->validUntil,
            'status' => $this->status,
            'purchaseType' => $this->purchaseType,
            'currency' => $this->currency,
            'exchangeRate' => (float) $this->exchangeRate,
            'subtotal' => (float) $this->subtotal,
            'taxAmount' => (float) $this->taxAmount,
            'discountAmount' => (float) $this->discountAmount,
            'discountPercent' => (float) $this->discountPercent,
            'freightCharges' => (float) $this->freightCharges,
            'otherCharges' => (float) $this->otherCharges,
            'additionalExpense' => (float) ($this->additionalExpense ?? 0),
            'grandTotal' => (float) $this->grandTotal,
            'receivedPercentage' => (float) $this->receivedPercentage,
            'partialDeliveryAllowed' => (bool) $this->partialDeliveryAllowed,
            'isMultiDelivery' => (bool) $this->isMultiDelivery,
            'paymentTerms' => $this->paymentTerms,
            'paymentTermDays' => $this->paymentTermDays,
            'deliveryTerms' => $this->deliveryTerms,
            'deliveryMethod' => $this->deliveryMethod,
            'deliveryAddress' => $this->deliveryAddress,
            'billingAddress' => $this->billingAddress,
            'note' => $this->note,
            'vendor' => $vendor ? [
                'id' => $vendor->id,
                'display_name' => $vendor->display_name,
                'legal_name' => $vendor->legal_name,
                'vendor_code' => $vendor->vendor_code,
            ] : null,
            'company' => $company ? [
                'id' => $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ] : null,
            'sector' => $sector ? [
                'id' => $sector->id,
                'name' => $sector->name,
            ] : null,
            'itemsCount' => $itemsCount,
            'items' => $this->when(
                $this->relationLoaded('items'),
                fn () => PublicPurchaseOrderItemResource::collection($this->items)
            ),
        ];
    }
}
