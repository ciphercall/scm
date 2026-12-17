<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class GoodsReceiveNoteResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $purchaseOrder = $this->relationLoaded('purchaseOrder') ? $this->purchaseOrder : null;
        $vendor = $this->relationLoaded('vendor') ? $this->vendor : null;
        $company = $this->relationLoaded('company') ? $this->company : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $receivedBy = $this->relationLoaded('receivedByUser') ? $this->receivedByUser : null;
        $verifiedBy = $this->relationLoaded('verifiedByUser') ? $this->verifiedByUser : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $updater = $this->relationLoaded('updater') ? $this->updater : null;
        // A parent GRN (QC-chunk flow) rarely owns items directly — they live
        // on its chunks — so `items_count`/`items` alone are 0 for parents
        // even when chunks have items. Sum across loaded chunks as well
        // before falling back to the stored totalItems column.
        $ownItemCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : 0);
        $chunkItemCount = $this->relationLoaded('chunks')
            ? $this->chunks->sum(function ($chunk) {
                return $chunk->relationLoaded('items')
                    ? $chunk->items->count()
                    : ($chunk->items_count ?? 0);
            })
            : 0;
        $itemCount = ($ownItemCount + $chunkItemCount) > 0
            ? $ownItemCount + $chunkItemCount
            : ($this->totalItems ?? 0);

        return [
            'id' => $this->id,
            'parentGrnId' => $this->parentGrnId,
            'qcChunkLogId' => $this->qcChunkLogId,
            'chunkSequence' => $this->chunkSequence,
            'chunksCount' => $this->chunks_count ?? null,
            'isParent' => is_null($this->parentGrnId),
            'grnNo' => $this->grnNo,
            'code' => $this->grnNo,
            'poId' => $this->poId,
            'unloadBy' => $this->unloadBy,
            'unloadById' => $this->unloadById,
            'unloadBill' => $this->unloadBill,
            'vendorId' => $this->vendorId,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'status' => $this->status,
            // QC result (fully_pass / partial_pass / pass_with_deduct /
            // pass_with_reject / legacy values) of the inspection this GRN
            // chunk came from. Needs qcChunkLog.inspection:id,inspectionNo,result
            // eager-loaded (done in GoodsReceiveNoteController).
            'qcResult' => $this->relationLoaded('qcChunkLog')
                && $this->qcChunkLog
                && $this->qcChunkLog->relationLoaded('inspection')
                    ? $this->qcChunkLog->inspection?->result
                    : null,
            'qcReference' => $this->qcReference
                ?? ($this->relationLoaded('qcChunkLog') && $this->qcChunkLog
                    ? $this->qcChunkLog->challanNo
                    : null)
                ?? ($this->relationLoaded('qcInspections') && $this->qcInspections->isNotEmpty()
                    ? $this->qcInspections->sortByDesc('id')->first()?->inspectionNo
                    : null),
            'grnDate' => $this->grnDate,
            'requiresQc' => $this->requiresQc,
            'directPutaway' => $this->directPutaway,
            'note' => $this->note,
            // Computed on the model from both invoice-linkage paths (direct
            // grnId FK, or the supplier_invoice_grns pivot for merged-chunk
            // invoices) — see GoodsReceiveNote::getIsInvoicedAttribute.
            // Requires supplierInvoices/supplierInvoicesViaPivot to be
            // eager-loaded by the controller for accuracy without N+1.
            'isInvoiced' => $this->isInvoiced,
            'invoicedInvoiceId' => $this->invoicedInvoiceId,
            'purchaseOrder' => $purchaseOrder ? [
            'id' => $purchaseOrder->id,
            'poNo' => $purchaseOrder->poNo,
            'code' => $purchaseOrder->poNo,
            'poDate' => $purchaseOrder->poDate,
            'expectedDeliveryDate' => $purchaseOrder->expectedDeliveryDate,
            'status' => $purchaseOrder->status,
            'grandTotal' => $purchaseOrder->grandTotal,

            'deliverySchedules' => $purchaseOrder->relationLoaded('deliverySchedules')
                ? PoDeliveryScheduleResource::collection($purchaseOrder->deliverySchedules)
                : [],
        ] : null,
            'poRef' => $purchaseOrder?->poNo,
            'previewItem' => $this->when(
    $this->relationLoaded('chunks'),
    function () {
        $item = $this->chunks->first()?->items?->first();
        return $item ? [
            'productName' => $item->product?->productName ?? $item->productName,
            'batchNo' => $item->batchNo,
            'categoryName' => $item->product?->category?->name ?? 'N/A', // Flatten category text here
        ] : null;
    }
),
            'vendor' => $vendor ? [
                'id' => $vendor->id,
                'display_name' => $vendor->display_name,
                'legal_name' => $vendor->legal_name,
                'vendor_code' => $vendor->vendor_code,
                'phone' => $vendor->phone,
                'email' => $vendor->email,
            ] : null,
            'vendorName' => $vendor?->display_name ?? $vendor?->legal_name ?? $vendor?->vendor_code,
            'company' => $company ? [
                'id' => $company->id,
                'name' => $company->nameEn,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ] : null,
            'companyName' => $company?->nameEn,
            'sector' => $sector ? [
                'id' => $sector->id,
                'name' => $sector->name,
            ] : null,
            'sectorName' => $sector?->name,
            'receivedBy' => $receivedBy ? [
                'id' => $receivedBy->id,
                'name' => $receivedBy->name ?? $receivedBy->username,
                'username' => $receivedBy->username,
            ] : null,
            'receivedByUser' => $receivedBy ? [
                'id' => $receivedBy->id,
                'name' => $receivedBy->name ?? $receivedBy->username,
                'username' => $receivedBy->username,
            ] : null,
            'verifiedBy' => $verifiedBy ? [
                'id' => $verifiedBy->id,
                'name' => $verifiedBy->name ?? $verifiedBy->username,
                'username' => $verifiedBy->username,
            ] : null,
            'verifiedByUser' => $verifiedBy ? [
                'id' => $verifiedBy->id,
                'name' => $verifiedBy->name ?? $verifiedBy->username,
                'username' => $verifiedBy->username,
            ] : null,
            'creator' => $creator ? [
                'id' => $creator->id,
                'name' => $creator->name ?? $creator->username,
                'username' => $creator->username,
            ] : null,
            'updater' => $updater ? [
                'id' => $updater->id,
                'name' => $updater->name ?? $updater->username,
                'username' => $updater->username,
            ] : null,
            'verifiedAt' => $this->verifiedAt,
            'adjustedAt' => $this->adjustedAt,
            'stockPostedAt' => $this->stockPostedAt,
            'totalItems' => $itemCount,
            'itemsCount' => $itemCount,
            'totalReceivedQty' => $this->totalReceivedQty,
            'totalAcceptedQty' => $this->totalAcceptedQty,
            'totalRejectedQty' => $this->totalRejectedQty,
            'totalPendingQcQty' => $this->totalPendingQcQty,
            'totals' => [
                'received' => $this->totalReceivedQty,
                'accepted' => $this->totalAcceptedQty,
                'rejected' => $this->totalRejectedQty,
                'pendingQc' => $this->totalPendingQcQty,
            ],
            'relatedCounts' => [
                'items' => $itemCount,
                'qcInspections' => $this->qc_inspections_count ?? null,
                'supplierInvoices' => $this->supplier_invoices_count ?? null,
            ],
            'items' => $this->when($this->relationLoaded('items'), fn () => GrnItemResource::collection($this->items)),
            'qcChunkLog' => $this->when(
                $this->relationLoaded('qcChunkLog') && $this->qcChunkLog,
                fn () => new QcChunkLogResource($this->qcChunkLog)
            ),
            'chunks' => $this->when(
                $this->relationLoaded('chunks'),
                fn () => self::collection($this->chunks)
            ),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}