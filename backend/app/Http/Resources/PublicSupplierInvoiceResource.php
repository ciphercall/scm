<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicSupplierInvoiceResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $vendor = $this->relationLoaded('vendor') ? $this->vendor : null;
        $company = $this->relationLoaded('company') ? $this->company : null;
        $purchaseOrder = $this->relationLoaded('purchaseOrder') ? $this->purchaseOrder : null;
        $grn = $this->relationLoaded('grn') ? $this->grn : null;
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : 0);

        return [
            'id' => $this->id,
            'invoiceNo' => $this->invoiceNo,
            'vendorInvoiceNo' => $this->vendorInvoiceNo,
            'poId' => $this->poId,
            'grnId' => $this->grnId,
            'invoiceDate' => $this->invoiceDate,
            'dueDate' => $this->dueDate,
            'receivedDate' => $this->receivedDate,
            'status' => $this->status,
            'paymentType' => $this->paymentType,
            'paymentStatus' => $this->paymentStatus,
            'currency' => $this->currency,
            'exchangeRate' => (float) $this->exchangeRate,
            'subtotal' => (float) $this->subtotal,
            'taxRate' => $this->taxRate !== null ? (float) $this->taxRate : null,
            'taxAmount' => (float) $this->taxAmount,
            'vatAmount' => (float) $this->vatAmount,
            'aitAmount' => (float) $this->aitAmount,
            'discountAmount' => (float) $this->discountAmount,
            'roundAmount' => $this->roundAmount !== null ? (float) $this->roundAmount : null,
            'freightCharges' => (float) $this->freightCharges,
            'otherCharges' => (float) $this->otherCharges,
            'unloadBill' => (float) ($this->unloadBill ?? 0),
            'grandTotal' => (float) $this->grandTotal,
            'paidAmount' => (float) $this->paidAmount,
            'balanceAmount' => (float) $this->balanceAmount,
            'advanceAdjusted' => (float) $this->advanceAdjusted,
            'creditNoteAdjusted' => (float) $this->creditNoteAdjusted,
            'debitNoteAmount' => (float) $this->debitNoteAmount,
            'isPoMatched' => (bool) $this->isPoMatched,
            'isGrnMatched' => (bool) $this->isGrnMatched,
            'isQtyMatched' => (bool) $this->isQtyMatched,
            'isPriceMatched' => (bool) $this->isPriceMatched,
            'matchDiscrepancies' => $this->matchDiscrepancies,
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
            'purchaseOrder' => $purchaseOrder ? [
                'id' => $purchaseOrder->id,
                'poNo' => $purchaseOrder->poNo,
                'poDate' => $purchaseOrder->poDate,
                'status' => $purchaseOrder->status,
                'grandTotal' => (float) $purchaseOrder->grandTotal,
            ] : null,
            'grn' => $grn ? [
                'id' => $grn->id,
                'grnNo' => $grn->grnNo,
                'grnDate' => $grn->grnDate,
                'status' => $grn->status,
            ] : null,
            'itemsCount' => $itemsCount,
            'items' => $this->when(
                $this->relationLoaded('items'),
                fn () => PublicSupplierInvoiceItemResource::collection($this->items)
            ),
        ];
    }
}
