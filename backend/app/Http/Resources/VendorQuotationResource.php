<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorQuotationResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null);

        $normalizeCompanyImage = function ($image) use ($request): ?string {
            $normalizedImage = ltrim((string) ($image ?? ''), '/');

            if ($normalizedImage === '') {
                return null;
            }

            $imagePath = trim(config('imagepath.company'), '/') . '/' . $normalizedImage;

            return rtrim($request->root(), '/') . '/' . ltrim($imagePath, '/');
        };

        return [
            'id' => $this->id,
            'quotationNo' => $this->quotationNo,
            'vendorQuotationNo' => $this->vendorQuotationNo,
            'rfqId' => $this->rfqId,
            'prId' => $this->prId,
            'vendorId' => $this->vendorId,
            'rfqVendorId' => $this->rfqVendorId,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'quotationDate' => $this->quotationDate,
            'validUntil' => $this->validUntil,
            'subtotal' => $this->subtotal,
            'taxAmount' => $this->taxAmount,
            'discountAmount' => $this->discountAmount,
            'discountPercent' => $this->discountPercent,
            'freightCharges' => $this->freightCharges,
            'otherCharges' => $this->otherCharges,
            'grandTotal' => $this->grandTotal,
            'totalAmount' => $this->grandTotal,
            'currency' => $this->currency,
            'deliveryDays' => $this->deliveryDays,
            'expectedDeliveryDate' => $this->expectedDeliveryDate,
            'paymentTerms' => $this->paymentTerms,
            'paymentTermDays' => $this->paymentTermDays,
            'deliveryTerms' => $this->deliveryTerms,
            'warrantyMonths' => $this->warrantyMonths,
            'warrantyTerms' => $this->warrantyTerms,
            'status' => $this->status,
            'submissionSource' => $this->submissionSource,
            'captureSource' => $this->captureSource,
            'quotationGroupId' => $this->quotationGroupId,
            'submittedByName' => $this->submittedByName,
            'submittedByEmail' => $this->submittedByEmail,
            'isRecommended' => (bool) $this->isRecommended,
            'priceScore' => $this->priceScore,
            'deliveryScore' => $this->deliveryScore,
            'qualityScore' => $this->qualityScore,
            'totalScore' => $this->totalScore,
            'rank' => $this->rank,
            'evaluationRemarks' => $this->evaluationRemarks,
            'remarks' => $this->remarks,
            'itemsCount' => $itemsCount,
            'rfq' => $this->whenLoaded('rfq', fn () => $this->rfq ? [
                'id' => $this->rfq->id,
                'rfqNo' => $this->rfq->rfqNo,
                'prId' => $this->rfq->prId,
                'companyId' => $this->rfq->companyId,
                'company' => $this->rfq->relationLoaded('company') && $this->rfq->company ? [
                    'id' => $this->rfq->company->id,
                    'nameEn' => $this->rfq->company->nameEn,
                    'nameBn' => $this->rfq->company->nameBn,
                    'image' => $normalizeCompanyImage($this->rfq->company->image),
                ] : null,
                'sectorId' => $this->rfq->sectorId,
                'title' => $this->rfq->title,
                'status' => $this->rfq->status,
                'dueDate' => $this->rfq->dueDate,
                'currency' => $this->rfq->currency,
            ] : null),
            'purchaseRequisition' => $this->whenLoaded('purchaseRequisition', fn () => $this->purchaseRequisition ? [
                'id' => $this->purchaseRequisition->id,
                'prNo' => $this->purchaseRequisition->prNo,
                'status' => $this->purchaseRequisition->status,
                'sector' => $this->purchaseRequisition->relationLoaded('sector') && $this->purchaseRequisition->sector ? [
                    'id' => $this->purchaseRequisition->sector->id,
                    'name' => $this->purchaseRequisition->sector->name,
                    'salesPointName' => $this->purchaseRequisition->sector->salesPointName,
                ] : null,
                'project' => $this->purchaseRequisition->relationLoaded('project') && $this->purchaseRequisition->project ? [
                    'id' => $this->purchaseRequisition->project->id,
                    'projectName' => $this->purchaseRequisition->project->projectName,
                    'projectCode' => $this->purchaseRequisition->project->projectCode,
                ] : null,
            ] : null),
            'company' => $this->when($this->relationLoaded('rfq') || $this->relationLoaded('company'), function () use ($normalizeCompanyImage) {
                if ($this->relationLoaded('rfq') && $this->rfq?->company) {
                    return [
                        'id' => $this->rfq->company->id,
                        'nameEn' => $this->rfq->company->nameEn,
                        'nameBn' => $this->rfq->company->nameBn,
                        'image' => $normalizeCompanyImage($this->rfq->company->image),
                    ];
                }
                if ($this->relationLoaded('company') && $this->company) {
                    return [
                        'id' => $this->company->id,
                        'nameEn' => $this->company->nameEn,
                        'nameBn' => $this->company->nameBn,
                        'image' => $normalizeCompanyImage($this->company->image),
                    ];
                }

                return null;
            }),
            'sector' => $this->whenLoaded('sector', fn () => $this->sector ? [
                'id' => $this->sector->id,
                'name' => $this->sector->name,
                'salesPointName' => $this->sector->salesPointName,
            ] : null),
            'project' => $this->when(
                $this->relationLoaded('purchaseRequisition')
                    && $this->purchaseRequisition?->relationLoaded('project'),
                fn () => $this->purchaseRequisition?->project ? [
                    'id' => $this->purchaseRequisition->project->id,
                    'projectName' => $this->purchaseRequisition->project->projectName,
                    'projectCode' => $this->purchaseRequisition->project->projectCode,
                ] : null,
            ),

            // Relationships
            'vendor' => $this->whenLoaded('vendor', fn () => $this->vendor ? [
                'id' => $this->vendor->id,
                'vendorCode' => $this->vendor->vendor_code,
                'vendor_code' => $this->vendor->vendor_code,
                'displayName' => $this->vendor->display_name ?: $this->vendor->legal_name ?: $this->vendor->vendor_code,
                'display_name' => $this->vendor->display_name ?: $this->vendor->legal_name ?: $this->vendor->vendor_code,
                'legalName' => $this->vendor->legal_name,
                'legal_name' => $this->vendor->legal_name,
                'profileCategory' => $this->vendor->vendor_category ?: 'local',
                'vendor_category' => $this->vendor->vendor_category ?: 'local',
                'businessType' => $this->vendor->vendor_type ?: 'reseller',
                'vendor_type' => $this->vendor->vendor_type ?: 'reseller',
                'approvalStatus' => $this->vendor->approval_status,
                'status' => $this->vendor->status,
            ] : null),
            'rfqVendor' => new RfqVendorResource($this->whenLoaded('rfqVendor')),
            'items' => VendorQuotationItemResource::collection($this->whenLoaded('items')),
            'approvals' => VendorQuotationApprovalResource::collection($this->whenLoaded('approvals')),

            // Timestamps
            'evaluatedAt' => $this->evaluatedAt,
            'selectedAt' => $this->selectedAt,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
