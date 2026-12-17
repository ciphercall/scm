<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorQuotationIndexResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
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
            'quotationGroupId' => $this->quotationGroupId,
            'quotationDate' => $this->quotationDate,
            'validUntil' => $this->validUntil,
            'currency' => $this->currency,
            'grandTotal' => $this->grandTotal,
            'totalAmount' => $this->grandTotal,
            'status' => $this->status,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
            'captureSource' => $this->captureSource,
            'deliveryDays' => $this->deliveryDays,
            'itemsCount' => $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null),
            'rfq' => $this->whenLoaded('rfq', fn () => $this->rfq ? [
                'id' => $this->rfq->id,
                'rfqNo' => $this->rfq->rfqNo,
                'prId' => $this->rfq->prId,
                'companyId' => $this->rfq->companyId,
                'company' => $this->rfq->company ? [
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
                'creator' => $this->rfq->relationLoaded('creator') && $this->rfq->creator ? [
                    'id' => $this->rfq->creator->id,
                    'name' => $this->rfq->creator->name,
                    'username' => $this->rfq->creator->username,
                ] : null,
                'updater' => $this->rfq->relationLoaded('updater') && $this->rfq->updater ? [
                    'id' => $this->rfq->updater->id,
                    'name' => $this->rfq->updater->name,
                    'username' => $this->rfq->updater->username,
                ] : null,
                'submitter' => $this->rfq->relationLoaded('submitter') && $this->rfq->submitter ? [
                    'id' => $this->rfq->submitter->id,
                    'name' => $this->rfq->submitter->name,
                    'username' => $this->rfq->submitter->username,
                ] : null,
                'approver' => $this->rfq->relationLoaded('approver') && $this->rfq->approver ? [
                    'id' => $this->rfq->approver->id,
                    'name' => $this->rfq->approver->name,
                    'username' => $this->rfq->approver->username,
                ] : null,
            ] : null),
            'purchaseRequisition' => $this->whenLoaded('purchaseRequisition', fn () => $this->purchaseRequisition ? [
                'id' => $this->purchaseRequisition->id,
                'prNo' => $this->purchaseRequisition->prNo,
                'status' => $this->purchaseRequisition->status,
                'requiredDate' => $this->purchaseRequisition->requiredDate,
                'createdAt' => $this->purchaseRequisition->created_at,
                'sector' => $this->purchaseRequisition->relationLoaded('sector') && $this->purchaseRequisition->sector ? [
                    'id' => $this->purchaseRequisition->sector->id,
                    'name' => $this->purchaseRequisition->sector->name,
                    'salesPointName' => $this->purchaseRequisition->sector->salesPointName,
                ] : null,
                'department' => $this->purchaseRequisition->relationLoaded('department') && $this->purchaseRequisition->department ? [
                    'id' => $this->purchaseRequisition->department->id,
                    'name' => $this->purchaseRequisition->department->name,
                ] : null,
                'project' => $this->purchaseRequisition->relationLoaded('project') && $this->purchaseRequisition->project ? [
                    'id' => $this->purchaseRequisition->project->id,
                    'projectName' => $this->purchaseRequisition->project->projectName,
                    'projectCode' => $this->purchaseRequisition->project->projectCode,
                ] : null,
                'productRequestReferences' => $this->purchaseRequisition->productRequestReferences,
                'productRequests' => $this->purchaseRequisition->relationLoaded('productRequests')
                    ? $this->purchaseRequisition->productRequests->map(fn ($request) => [
                        'id' => $request->id,
                        'requestNo' => $request->requestNo,
                    ])->values()->all()
                    : null,
                'creator' => $this->purchaseRequisition->relationLoaded('creator') && $this->purchaseRequisition->creator ? [
                    'id' => $this->purchaseRequisition->creator->id,
                    'name' => $this->purchaseRequisition->creator->name,
                    'username' => $this->purchaseRequisition->creator->username,
                ] : null,
                'updater' => $this->purchaseRequisition->relationLoaded('updater') && $this->purchaseRequisition->updater ? [
                    'id' => $this->purchaseRequisition->updater->id,
                    'name' => $this->purchaseRequisition->updater->name,
                    'username' => $this->purchaseRequisition->updater->username,
                ] : null,
                'submitter' => $this->purchaseRequisition->relationLoaded('submitter') && $this->purchaseRequisition->submitter ? [
                    'id' => $this->purchaseRequisition->submitter->id,
                    'name' => $this->purchaseRequisition->submitter->name,
                    'username' => $this->purchaseRequisition->submitter->username,
                ] : null,
                'approver' => $this->purchaseRequisition->relationLoaded('approver') && $this->purchaseRequisition->approver ? [
                    'id' => $this->purchaseRequisition->approver->id,
                    'name' => $this->purchaseRequisition->approver->name,
                    'username' => $this->purchaseRequisition->approver->username,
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
            'vendor' => $this->whenLoaded('vendor', fn () => $this->vendor ? [
                'id' => $this->vendor->id,
                'vendorCode' => $this->vendor->vendor_code,
                'vendor_code' => $this->vendor->vendor_code,
                'displayName' => $this->vendor->display_name ?: $this->vendor->legal_name ?: $this->vendor->vendor_code,
                'display_name' => $this->vendor->display_name ?: $this->vendor->legal_name ?: $this->vendor->vendor_code,
                'legalName' => $this->vendor->legal_name,
                'legal_name' => $this->vendor->legal_name,
                'vendorCategory' => $this->vendor->vendor_category,
                'vendor_type' => $this->vendor->vendor_type,
                'approvalStatus' => $this->vendor->approval_status,
                'status' => $this->vendor->status,
            ] : null),
            'items' => $this->whenLoaded('items', function () {
                return $this->items->map(function ($item) {
                    return [
                        'id' => $item->id,
                        'rfqItemId' => $item->rfqItemId,
                        'prItemId' => $item->prItemId,
                        'productId' => $item->productId,
                        'quantity' => $item->quantity,
                        'uom' => $item->uom,
                        'unitPrice' => $item->unitPrice,
                        'discount' => $item->discount,
                        'discountPercent' => $item->discountPercent,
                        'taxRate' => $item->taxRate,
                        'taxAmount' => $item->taxAmount,
                        'amount' => $item->amount,
                        'leadTimeDays' => $item->leadTimeDays,
                        'warrantyDays' => $item->warrantyDays,  
                        'warrantyTerms' => $item->warrantyTerms,
                        'brand' => $item->brand,
                        'origin' => $item->origin,
                        'specifications' => $item->specifications,
                        'remarks' => $item->remarks,
                        'isAwarded' => (bool) ($item->isAwarded ?? true),
                        'awardedQty' => $item->awardedQty !== null ? (float) $item->awardedQty : null,
                        'prItem' => $item->relationLoaded('prItem') && $item->prItem ? [
                            'id' => $item->prItem->id,
                            'prId' => $item->prItem->prId,
                            'productId' => $item->prItem->productId,
                            'quantity' => (float) $item->prItem->quantity,
                            'pendingQty' => $item->prItem->pendingQty !== null ? (float) $item->prItem->pendingQty : null,
                        ] : null,
                        'product' => $item->product ? [
                            'id' => $item->product->id,
                            'productId' => $item->product->productId,
                            'productName' => $item->product->productName,
                            'category' => $item->product->relationLoaded('category') && $item->product->category ? [
                                'id' => $item->product->category->id,
                                'name' => $item->product->category->name,
                            ] : null,
                        ] : null,
                    ];
                });
            }),
        ];
    }
}
