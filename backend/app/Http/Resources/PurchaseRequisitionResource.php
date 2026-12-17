<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PurchaseRequisitionResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
   public function toArray($request): array
{
    $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null);
    $productRequestsCount = $this->product_requests_count
        ?? ($this->relationLoaded('productRequests') ? $this->productRequests->count() : $this->linkedRequestsCount);
    $pendingApproval = $this->relationLoaded('approvals')
        ? $this->approvals->where('status', 'pending')->sortBy('stepOrder')->first()
        : null;
    $authUser = auth()->user();
    $authUserId = $authUser?->id;
    $canApprove = $this->status === 'submitted' && $pendingApproval && $authUserId
        ? ((int) $pendingApproval->assignedToUserId === (int) $authUserId || (bool) ($authUser?->isSuperAdmin || $authUser?->isAdmin))
        : false;

    return [
        'id' => $this->id,
        'prNo' => $this->prNo,
        'prType' => $this->prType,
        'priority' => $this->priority,
        'prDate' => $this->prDate,
        'requiredDate' => $this->requiredDate,
        'validUntil' => $this->validUntil,
        'status' => $this->status,
        'title' => $this->title,
        'justification' => $this->justification,
        'note' => $this->note,
        'termsConditions' => $this->termsConditions,

        // Amounts
        'totalAmount' => $this->totalAmount,
        'taxAmount' => $this->taxAmount,
        'grandTotal' => $this->grandTotal,
        'currency' => $this->currency,
        
        // Progress
        'orderedPercentage' => $this->orderedPercentage,
        'procurementProgressPercentage' => $this->procurementProgressPercentage ?? 0,
        'isFromRequests' => $this->isFromRequests,
        'isFromRecheck' => (bool) $this->isFromRecheck,
        'linkedRequestsCount' => $this->linkedRequestsCount,
        'productRequestReferences' => $this->productRequestReferences,
        'itemsCount' => $itemsCount,
        'productRequestsCount' => $productRequestsCount,
        'purchaseOrders' => $this->whenLoaded('purchaseOrders', fn () => $this->purchaseOrders
            ->reject(fn ($po) => in_array($po->status, ['rejected', 'cancelled'], true))
            ->map(fn ($po) => [
                'id' => $po->id,
                'poNo' => $po->poNo,
                'status' => $po->status,
            ])
            ->values()),
        
        // Relationships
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
        'department' => $this->whenLoaded('department', fn () => [
            'id' => $this->department?->id,
            'name' => $this->department?->name,
        ]),
        'project' => $this->whenLoaded('project', fn () => $this->project ? [
            'id' => $this->project->id,
            'projectName' => $this->project->projectName ?? null,
            'projectCode' => $this->project->projectCode ?? null,
        ] : null),
        'items' => PurchaseRequisitionItemResource::collection($this->whenLoaded('items')),
        'productRequests' => ProductRequestResource::collection($this->whenLoaded('productRequests')),
        'approvals' => PrApprovalResource::collection($this->whenLoaded('approvals')),
        'creator' => $this->whenLoaded('creator', fn () => [
            'id' => $this->creator?->id,
            'name' => $this->creator?->name,
            'username' => $this->creator?->username,
        ]),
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
        'cancelledBy' => $this->status === 'cancelled' && $this->relationLoaded('updater')
    ? ($this->updater ? [
        'id' => $this->updater->id,
        'name' => $this->updater->name,
        'username' => $this->updater->username,
    ] : null)
    : null,

        'cancelledAt' => $this->status === 'cancelled'
            ? $this->updated_at
            : null,
        
        // Actions
        'canEdit' => $this->canEdit(),
        'canSubmit' => $this->status === 'draft' && ($itemsCount ?? 0) > 0,
        'canApprove' => $canApprove,
        'canCreateRfq' => $this->status === 'approved',
        'canCreatePo' => in_array($this->status, ['approved', 'rfq_created', 'partially_ordered'], true),
        
        // Timestamps
        'submittedAt' => $this->submittedAt,
        'approvedAt' => $this->approvedAt,
        'rejectedAt' => $this->rejectedAt,
        'rejectionReason' => $this->rejectionReason,
        'createdAt' => $this->created_at,
        'updatedAt' => $this->updated_at,
    ];
}

}
