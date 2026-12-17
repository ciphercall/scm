<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QcFailedItemResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'qcInspectionId' => $this->qcInspectionId,
            'qcChunkLogId' => $this->qcChunkLogId,
            'grnItemId' => $this->grnItemId,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'vendorId' => $this->vendorId,
            'poId' => $this->poId,
            'poItemId' => $this->poItemId,
            'productId' => $this->productId,
            'failedQty' => (float) $this->failedQty,
            'returnedQty' => (float) $this->returnedQty,
            'remainingQty' => $this->remainingQty,
            'status' => $this->status,
            'vendorReturnId' => $this->vendorReturnId,
            'stockId' => $this->stockId,
            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'serialNo' => $this->serialNo,
            'expiryDate' => $this->expiryDate?->toDateString(),
            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'unitCost' => (float) $this->unitCost,
            'recordedAt' => $this->recordedAt?->toIso8601String(),
            'inspectionNo' => $this->relationLoaded('inspection') ? $this->inspection?->inspectionNo : null,
            'poRef' => $this->relationLoaded('purchaseOrder') ? $this->purchaseOrder?->poNo : null,
            'productName' => $this->relationLoaded('product') ? $this->product?->productName : null,
            'productCode' => $this->relationLoaded('product') ? $this->product?->productId : null,
            'vendorName' => $this->relationLoaded('vendor')
                ? ($this->vendor?->display_name ?? $this->vendor?->legal_name)
                : null,
            'sectorName' => $this->relationLoaded('sector')
                ? ($this->sector?->name ?? $this->sector?->salesPointName)
                : null,
            'companyName' => $this->relationLoaded('company') ? $this->company?->nameEn : null,
            'vendorReturnNo' => $this->relationLoaded('vendorReturn') ? $this->vendorReturn?->returnNo : null,
            'vendorReturnStatus' => $this->relationLoaded('vendorReturn') ? $this->vendorReturn?->status : null,
            'inspection' => $this->whenLoaded('inspection', fn () => [
                'id' => $this->inspection->id,
                'inspectionNo' => $this->inspection->inspectionNo,
                'status' => $this->inspection->status,
                'result' => $this->inspection->result,
                'failureReason' => $this->inspection->failureReason,
            ]),
            'purchaseOrder' => $this->whenLoaded('purchaseOrder', fn () => [
                'id' => $this->purchaseOrder->id,
                'poNo' => $this->purchaseOrder->poNo,
            ]),
            'product' => $this->whenLoaded('product', fn () => [
                'id' => $this->product->id,
                'productName' => $this->product->productName,
                'productId' => $this->product->productId,
            ]),
            'vendor' => $this->whenLoaded('vendor', fn () => [
                'id' => $this->vendor->id,
                'displayName' => $this->vendor->display_name ?? $this->vendor->legal_name,
            ]),
            'sector' => $this->whenLoaded('sector', fn () => [
                'id' => $this->sector->id,
                'name' => $this->sector->name ?? $this->sector->salesPointName,
            ]),
            'vendorReturn' => $this->whenLoaded('vendorReturn', fn () => [
                'id' => $this->vendorReturn->id,
                'returnNo' => $this->vendorReturn->returnNo,
                'status' => $this->vendorReturn->status,
                'expectedResolution' => $this->vendorReturn->expectedResolution,
            ]),
            'chunkLog' => $this->whenLoaded('chunkLog', fn () => [
                'id' => $this->chunkLog->id,
                'challanNo' => $this->chunkLog->challanNo,
                'remarks' => $this->chunkLog->remarks,
                'parameterResults' => $this->chunkLog->parameterResults,
            ]),
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'username' => $this->creator->username,
            ] : null),
            'updater' => $this->whenLoaded('updater', fn () => $this->updater ? [
                'id' => $this->updater->id,
                'name' => $this->updater->name,
                'username' => $this->updater->username,
            ] : null),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->submitter ? [
                'id' => $this->submitter->id,
                'name' => $this->submitter->name,
                'username' => $this->submitter->username,
            ] : null),
            'approver' => $this->whenLoaded('approver', fn () => $this->approver ? [
                'id' => $this->approver->id,
                'name' => $this->approver->name,
                'username' => $this->approver->username,
            ] : null),
            'createdAt' => $this->created_at?->toIso8601String(),
            'updatedAt' => $this->updated_at?->toIso8601String(),
        ];
    }
}
