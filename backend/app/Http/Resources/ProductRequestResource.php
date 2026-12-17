<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ProductRequestResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray($request): array
{
$itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null);
$pendingApproval = $this->relationLoaded('approvals')
    ? $this->approvals->where('status', 'pending')->sortBy('stepOrder')->first()
    : null;
$currentApprovalStep = $pendingApproval?->stepName ?? ($this->currentApprovalStep ?? null);
$authUser = auth()->user();
$authUserId = $authUser?->id;
$canApprove = $pendingApproval && $authUserId
    ? ((int) $pendingApproval->assignedToUserId === (int) $authUserId || (bool) ($authUser?->isSuperAdmin || $authUser?->isAdmin))
    : false;

return [
    'id' => $this->id,
    'requestNo' => $this->requestNo,
    'requestType' => $this->requestType,
    'vehicleId' => $this->vehicleId !== null ? (int) $this->vehicleId : null,
    'priority' => $this->priority,
    'requiredDate' => $this->requiredDate,
    'status' => $this->status,
    'totalAmount' => (float) $this->totalAmount,
    'budgetLimit' => $this->budgetLimit ? (float) $this->budgetLimit : null,
    'budgetExceeded' => (bool) $this->budgetExceeded,
    'itemsCount' => $itemsCount,
    'itemPreview' => $this->itemPreview ?? [],
    'itemPreviewOverflow' => (int) ($this->itemPreviewOverflow ?? 0),

    'reason' => $this->reason,
    'justification' => $this->justification,
    'rejectionReason' => $this->rejectionReason,
    'attachments' => $this->attachments,

'company' => $this->whenLoaded('company', function () use ($request) {
        $normalizedImage = ltrim((string) ($this->company?->image ?? ''), '/');
        $imagePath = trim(config('imagepath.company'), '/') . '/' . $normalizedImage;
        $imageUrl = $normalizedImage
            ? rtrim($request->root(), '/') . '/' . ltrim($imagePath, '/')
            : null;

        return [
            'id' => $this->company?->id,
            'nameEn' => $this->company?->nameEn,
            'nameBn' => $this->company?->nameBn,
            'image' => $imageUrl,
        ];
    }),

    'sector' => $this->whenLoaded('sector', function () {
        return [
            'id' => $this->sector?->id,
            'name' => $this->sector?->name,
            'salesPointName' => $this->sector?->salesPointName,
            'sectorType' => $this->sector?->sectorType,
            'storeType' => $this->sector?->storeType,
            'isFarm' => $this->sector?->isFarm,
        ];

    }),

    'toSector' => $this->whenLoaded('toSector', function () {
        return $this->toSector ? [
            'id' => (int) $this->toSector->id,
            'name' => $this->toSector->name,
            'salesPointName' => $this->toSector->salesPointName,
            'sectorType' => $this->toSector->sectorType,
            'isFarm' => (bool) $this->toSector->isFarm,
        ] : null;
    }),

    'department' => $this->whenLoaded('department', function () {
        return [
            'id' => $this->department?->id,
            'name' => $this->department?->name,
        ];
    }),

    'project' => $this->whenLoaded('project', function () {
        return $this->project ? [
            'id' => $this->project->id,
            'projectName' => $this->project->projectName ?? null,
            'projectCode' => $this->project->projectCode ?? null,
        ] : null;
    }),

    'items' => ProductRequestItemResource::collection(
        $this->whenLoaded('items')
    ),

    'approvals' => RequestApprovalResource::collection(
        $this->whenLoaded('approvals')
    ),

    'creator' => $this->whenLoaded('creator', function () {
        return [
            'id' => $this->creator?->id,
            'name' => $this->creator?->name,
            'username' => $this->creator?->username,
        ];
    }),

    'submitter' => $this->whenLoaded('submitter', function () {
        return [
            'id' => $this->submitter?->id,
            'name' => $this->submitter?->name,
            'username' => $this->submitter?->username,
        ];
    }),

    'approver' => $this->whenLoaded('approver', function () {
        return $this->approver ? [
            'id' => $this->approver->id,
            'name' => $this->approver->name,
            'username' => $this->approver->username,
        ] : null;
    }),

    'submittedAt' => $this->submittedAt,
    'approvedAt' => $this->approvedAt,
    'rejectedAt' => $this->rejectedAt,
    'createdAt' => $this->created_at,
    'updatedAt' => $this->updated_at,

    'canEdit' => $this->canEdit(),
    'canSubmit' => $this->status === 'draft' && ($itemsCount ?? 0) > 0,
    'canApprove' => $canApprove,
    'currentApprovalStep' => $currentApprovalStep,
];

}

}