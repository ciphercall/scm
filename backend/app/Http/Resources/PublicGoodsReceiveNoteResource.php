<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PublicGoodsReceiveNoteResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $purchaseOrder = $this->relationLoaded('purchaseOrder') ? $this->purchaseOrder : null;
        $vendor = $this->relationLoaded('vendor') ? $this->vendor : null;
        $company = $this->relationLoaded('company') ? $this->company : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $itemCount = ($this->totalItems ?: $this->items_count) ?? ($this->relationLoaded('items') ? $this->items->count() : 0);

        return [
            'id' => $this->id,
            'parentGrnId' => $this->parentGrnId,
            'isParent' => is_null($this->parentGrnId),
            'grnNo' => $this->grnNo,
            'poId' => $this->poId,
            'vendorId' => $this->vendorId,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'grnDate' => $this->grnDate,
            'status' => $this->status,
            'requiresQc' => (bool) $this->requiresQc,
            'note' => $this->note,
            'totalItems' => $itemCount,
            'totalReceivedQty' => (float) $this->totalReceivedQty,
            'totalAcceptedQty' => (float) $this->totalAcceptedQty,
            'totalRejectedQty' => (float) $this->totalRejectedQty,
            'totalPendingQcQty' => (float) $this->totalPendingQcQty,
            'purchaseOrder' => $purchaseOrder ? [
                'id' => $purchaseOrder->id,
                'poNo' => $purchaseOrder->poNo,
                'poDate' => $purchaseOrder->poDate,
                'status' => $purchaseOrder->status,
                'grandTotal' => (float) $purchaseOrder->grandTotal,
            ] : null,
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
            'items' => $this->when(
                $this->relationLoaded('items'),
                fn () => PublicGrnItemResource::collection($this->items)
            ),
            'chunks' => $this->when(
                $this->relationLoaded('chunks'),
                fn () => self::collection($this->chunks)
            ),
        ];
    }
}
