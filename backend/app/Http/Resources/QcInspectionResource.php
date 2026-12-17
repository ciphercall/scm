<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QcInspectionResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
   public function toArray(Request $request): array
    {
        $detailsCount = $this->details_count ?? ($this->relationLoaded('details') ? $this->details->count() : null);
        $warningCount = $this->open_warning_logs_count ?? $this->warning_logs_count ?? ($this->relationLoaded('warningLogs') ? $this->warningLogs->whereIn('resolutionStatus', ['open', 'escalated', 'rejected'])->count() : null);

        return [
            'id' => $this->id,
            'inspectionNo' => $this->inspectionNo,
            'code' => $this->inspectionNo,
            'poId' => $this->poId,
            'poRef' => $this->relationLoaded('purchaseOrder') && $this->purchaseOrder ? ($this->purchaseOrder->poNo ?? null) : null,
            'vendorName' => $this->relationLoaded('purchaseOrder') && $this->purchaseOrder && $this->purchaseOrder->relationLoaded('vendor') && $this->purchaseOrder->vendor
                ? ($this->purchaseOrder->vendor->display_name ?? $this->purchaseOrder->vendor->legal_name ?? null)
                : null,
            'purchaseOrder' => $this->relationLoaded('purchaseOrder') && $this->purchaseOrder ? [
                'id' => $this->purchaseOrder->id,
                'poNo' => $this->purchaseOrder->poNo,
                'status' => $this->purchaseOrder->status,
                'vendorId' => $this->purchaseOrder->vendorId,
                'companyId' => $this->purchaseOrder->companyId,
                'sectorId' => $this->purchaseOrder->sectorId,
                'vendor' => $this->purchaseOrder->relationLoaded('vendor') && $this->purchaseOrder->vendor ? [
                    'id' => $this->purchaseOrder->vendor->id,
                    'display_name' => $this->purchaseOrder->vendor->display_name,
                    'legal_name' => $this->purchaseOrder->vendor->legal_name,
                ] : null,
            ] : null,
            'poItemId' => $this->poItemId,
            'purchaseOrderItem' => $this->relationLoaded('purchaseOrderItem') && $this->purchaseOrderItem ? [
                'id' => $this->purchaseOrderItem->id,
                'poId' => $this->purchaseOrderItem->poId,
                'productId' => $this->purchaseOrderItem->productId,
                'quantity' => $this->purchaseOrderItem->quantity,
                'receivedQty' => $this->purchaseOrderItem->receivedQty,
                'acceptedQty' => $this->purchaseOrderItem->acceptedQty,
                'rejectedQty' => $this->purchaseOrderItem->rejectedQty,
                'pendingQty' => $this->purchaseOrderItem->pendingQty,
                'uomId' => $this->purchaseOrderItem->uomId,
                'uomName' => $this->purchaseOrderItem->relationLoaded('unit') && $this->purchaseOrderItem->unit
                    ? $this->purchaseOrderItem->unit->name
                    : null,
                'warrantyDays' => $this->purchaseOrderItem->warrantyDays,
            ] : null,
            'grnId' => $this->grnId,
            'grnRef' => $this->relationLoaded('grn') && $this->grn ? ($this->grn->grnNo ?? null) : null,
            'grn' => $this->relationLoaded('grn') && $this->grn ? [
                'id' => $this->grn->id,
                'grnNo' => $this->grn->grnNo,
                'code' => $this->grn->grnNo,
                'status' => $this->grn->status,
                'grnDate' => $this->formatDate($this->grn->grnDate ?? null),
                'vendorId' => $this->grn->vendorId,
                'companyId' => $this->grn->companyId,
                'sectorId' => $this->grn->sectorId,
            ] : null,
            'grnItemId' => $this->grnItemId,
            'grnItem' => $this->relationLoaded('grnItem') && $this->grnItem ? [
                'id' => $this->grnItem->id,
                'grnId' => $this->grnItem->grnId,
                'productId' => $this->grnItem->productId,
                'receivedQty' => $this->grnItem->receivedQty,
                'acceptedQty' => $this->grnItem->acceptedQty,
                'rejectedQty' => $this->grnItem->rejectedQty,
                ...\App\Support\UomResourceFields::fromModel($this, 'uomId', 'unit'),
                'batchNo' => $this->grnItem->batchNo,
                'lotNo' => $this->grnItem->lotNo,
                'serialNo' => $this->grnItem->serialNo,
            ] : null,
            'productId' => $this->productId,
            // Whether this inspection's product needs serial numbers (products.hasSerialTracking).
            'hasSerialTracking' => $this->relationLoaded('product') && $this->product
                ? (bool) ($this->product->getAttributes()['hasSerialTracking'] ?? false)
                : false,
            'productName' => $this->relationLoaded('product') && $this->product ? ($this->product->productName ?? $this->product->productId ?? null) : null,
            'product' => $this->relationLoaded('product') && $this->product ? [
                'id' => $this->product->id,
                'productId' => $this->product->productId,
                'productName' => $this->product->productName,
                'isRawMaterial' => $this->product->isRawMaterial,
                'hasSerialTracking' => (bool) ($this->product->getAttributes()['hasSerialTracking'] ?? false),
                'unitId' => $this->product->unitId,
                'categoryId' => $this->product->categoryId,
                'subCategoryId' => $this->product->subCategoryId,
                'childCategoryId' => $this->product->childCategoryId,
            ] : null,
            'companyId' => $this->companyId,
            'companyName' => $this->relationLoaded('company') && $this->company ? ($this->company->nameEn ?? $this->company->nameBn ?? null) : null,
            'company' => $this->relationLoaded('company') && $this->company ? [
                'id' => $this->company->id,
                'nameEn' => $this->company->nameEn,
                'nameBn' => $this->company->nameBn,
            ] : null,
            'sectorId' => $this->sectorId,
            'sectorName' => $this->relationLoaded('sector') && $this->sector ? ($this->sector->name ?? null) : null,
            'sector' => $this->relationLoaded('sector') && $this->sector ? [
                'id' => $this->sector->id,
                'name' => $this->sector->name,
            ] : null,
            'qcDepartmentId' => $this->qcDepartmentId,
            'qcDepartment' => $this->relationLoaded('qcDepartment') && $this->qcDepartment ? [
                'id' => $this->qcDepartment->id,
                'code' => $this->qcDepartment->code,
                'name' => $this->qcDepartment->name,
                'color' => $this->qcDepartment->color,
                'icon' => $this->qcDepartment->icon,
            ] : null,
            'receivedQty' => $this->receivedQty,
            'challanQty' => $this->challanQty,
            'sampleQty' => $this->sampleQty,
            'passedQty' => $this->passedQty,
            'failedQty' => $this->failedQty,
            'pendingQty' => $this->pendingQty,
            'inspectedQty' => $this->inspectedQty,
            'progressPercent' => $this->progressPercent,
            ...\App\Support\UomResourceFields::fromModel($this, 'uomId', 'unit'),
            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'manufactureDate' => $this->formatDate($this->manufactureDate),
            'expiryDate' => $this->formatDate($this->expiryDate),
            'warrantyDays' => $this->warrantyDays,
            'parameterResults' => $this->when($this->relationLoaded('details'), $this->parameterResults),
            'checklistResults' => $this->when($this->relationLoaded('details'), $this->checklistResults),
            'overallScore' => $this->overallScore,
            'result' => $this->result,
            'resultSummary' => $this->resultSummary,
            'failureReason' => $this->failureReason,
            'defectsFound' => $this->defectsFound,
            'failedItemsDisposition' => $this->failedItemsDisposition,
            'photos' => $this->when($this->relationLoaded('details'), $this->photos),
            'documents' => $this->when($this->relationLoaded('details'), $this->documents),
            'remarks' => $this->remarks,
            'challanNo' => $this->challanNo,
            'status' => $this->status,
            'assignedTo' => $this->assignedTo,
            'assignedToUser' => $this->userArray('assignedToUser'),
            'inspectedById' => $this->inspectedBy,
            'inspectedBy' => $this->userArray('inspector'),
            'inspector' => $this->userArray('inspector'),
            'inspectorName' => $this->userName('inspector'),
            'inspectedAt' => $this->formatDateTime($this->inspectedAt),
            'approvedById' => $this->approvedBy,
            'approvedBy' => $this->userArray('approver'),
            'approver' => $this->userArray('approver'),
            'approverName' => $this->userName('approver'),
            'approvedAt' => $this->formatDateTime($this->approvedAt),
            'createdById' => $this->createdBy,
            'createdBy' => $this->userArray('creator'),
            'creator' => $this->userArray('creator'),
            'updatedById' => $this->updatedBy,
            'updatedBy' => $this->userArray('updater'),
            'updater' => $this->userArray('updater'),
            'submitter' => $this->userArray('inspector'),
            'detailsCount' => $detailsCount,
            'warningCount' => $warningCount,
            'warningLogsCount' => $this->warning_logs_count ?? ($this->relationLoaded('warningLogs') ? $this->warningLogs->count() : null),
            'openWarningCount' => $this->open_warning_logs_count ?? null,
            'relatedCounts' => [
                'details' => $detailsCount,
                'warnings' => $warningCount,
            ],
            'details' => $this->when(
                $this->relationLoaded('details'),
                fn () => QcInspectionDetailResource::collection($this->details)
            ),
            'warningLogs' => $this->when(
                $this->relationLoaded('warningLogs'),
                fn () => $this->warningLogs->map(fn ($warning) => $this->warningArray($warning))->values()
            ),
            'chunkLogs' => $this->when(
                $this->relationLoaded('chunkLogs'),
                fn () => QcChunkLogResource::collection($this->chunkLogs)
            ),
            'created_at' => $this->formatDateTime($this->created_at),
            'updated_at' => $this->formatDateTime($this->updated_at),
        ];
    }

    private function userArray(string $relation): ?array
    {
        if (!$this->relationLoaded($relation) || !$this->{$relation}) {
            return null;
        }

        $user = $this->{$relation};

        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
        ];
    }

    private function userName(string $relation): ?string
    {
        if (!$this->relationLoaded($relation) || !$this->{$relation}) {
            return null;
        }

        return $this->{$relation}->name
            ?? $this->{$relation}->username
            ?? null;
    }

    private function warningArray(object $warning): array
    {
        return [
            'id' => $warning->id,
            'inspectionId' => $warning->inspectionId,
            'inspectionDetailId' => $warning->inspectionDetailId,
            'standardId' => $warning->standardId,
            'standardDetailId' => $warning->standardDetailId,
            'parameterId' => $warning->parameterId,
            'actualValue' => $warning->actualValue,
            'expectedRange' => $warning->expectedRange,
            'warningType' => $warning->warningType,
            'resolutionStatus' => $warning->resolutionStatus,
            'warningMessage' => $warning->warningMessage,
            'resolutionNote' => $warning->resolutionNote,
            'resolvedBy' => $warning->resolvedBy,
            'resolver' => $warning->relationLoaded('resolver') && $warning->resolver ? [
                'id' => $warning->resolver->id,
                'name' => $warning->resolver->name,
                'username' => $warning->resolver->username,
                'email' => $warning->resolver->email,
            ] : null,
            'resolvedAt' => $this->formatDateTime($warning->resolvedAt),
            'inspectionDetail' => $warning->relationLoaded('inspectionDetail') && $warning->inspectionDetail ? [
                'id' => $warning->inspectionDetail->id,
                'parameterId' => $warning->inspectionDetail->parameterId,
                'parameterName' => $warning->inspectionDetail->parameterName,
                'actualValue' => $warning->inspectionDetail->actualValue,
                'minValue' => $warning->inspectionDetail->minValue,
                'maxValue' => $warning->inspectionDetail->maxValue,
                'isPassed' => $warning->inspectionDetail->isPassed,
            ] : null,
            'standardDetail' => $warning->relationLoaded('standardDetail') && $warning->standardDetail ? [
                'id' => $warning->standardDetail->id,
                'parameterId' => $warning->standardDetail->parameterId,
                'parameterName' => $warning->standardDetail->parameterName,
                'unit' => $warning->standardDetail->unit,
                'minValue' => $warning->standardDetail->minValue,
                'maxValue' => $warning->standardDetail->maxValue,
                'targetValue' => $warning->standardDetail->targetValue,
                'toleranceValue' => $warning->standardDetail->toleranceValue,
                'isMandatory' => $warning->standardDetail->isMandatory,
            ] : null,
            'created_at' => $this->formatDateTime($warning->created_at),
            'updated_at' => $this->formatDateTime($warning->updated_at),
        ];
    }

    private function formatDate(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return \Carbon\Carbon::parse($value)->format('Y-m-d');
    }

    private function formatDateTime(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return \Carbon\Carbon::parse($value)->toISOString();
    }
}