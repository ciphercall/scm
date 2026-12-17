<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RfqResource extends JsonResource
{
    public function toArray($request): array
    {
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null);
        $vendorsCount = $this->rfq_vendors_count ?? ($this->relationLoaded('rfqVendors') ? $this->rfqVendors->count() : $this->vendorsInvited);
        $quotationsCount = $this->quotations_count ?? ($this->relationLoaded('quotations') ? $this->quotations->count() : $this->quotationsReceived);

        return [
            'id' => $this->id,
            'rfqNo' => $this->rfqNo,
            'prId' => $this->prId,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'title' => $this->title,
            'description' => $this->description,
            'status' => $this->status,
            'issueDate' => $this->issueDate,
            'dueDate' => $this->dueDate,
            'validityDate' => $this->validityDate,
            'currency' => $this->currency,
            'estimatedTotal' => $this->estimatedTotal,
            'termsConditions' => $this->termsConditions,
            'deliveryTerms' => $this->deliveryTerms,
            'paymentTerms' => $this->paymentTerms,
            'attachments' => $this->attachments,
            'instructions' => $this->instructions,
            'targetVendorCategory' => $this->targetVendorCategory ?? 'all',
            'targetVendorType' => $this->targetVendorType ?? 'all',
            'vendorsInvited' => $vendorsCount,
            'quotationsReceived' => $quotationsCount,
            'itemsCount' => $itemsCount,
            'vendorsCount' => $vendorsCount,
            'quotationsCount' => $quotationsCount,
            'sentAt' => $this->sentAt,
            'company' => $this->whenLoaded('company', fn () => [
                'id' => $this->company?->id,
                'nameEn' => $this->company?->nameEn,
            ]),
            'sector' => $this->whenLoaded('sector', fn () => [
                'id' => $this->sector?->id,
                'name' => $this->sector?->name,
                'sectorType' => $this->sector?->sectorType,
                'isFarm' => $this->sector?->isFarm,
            ]),
            'purchaseRequisition' => $this->whenLoaded('purchaseRequisition', fn () => $this->purchaseRequisition ? [
                'id' => $this->purchaseRequisition->id,
                'prNo' => $this->purchaseRequisition->prNo,
                'title' => $this->purchaseRequisition->title,
                'status' => $this->purchaseRequisition->status,
                'productRequestReferences' => $this->purchaseRequisition->productRequestReferences,
                'productRequests' => $this->purchaseRequisition->relationLoaded('productRequests')
                    ? $this->purchaseRequisition->productRequests->map(fn ($request) => [
                        'id' => $request->id,
                        'requestNo' => $request->requestNo,
                    ])->values()->all()
                    : null,
            ] : null),

            'items' => RfqItemResource::collection($this->whenLoaded('items')),
            'vendors' => RfqVendorResource::collection($this->whenLoaded('rfqVendors')),
            'quotations' => VendorQuotationResource::collection($this->whenLoaded('quotations')),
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
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}

