<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PutawayResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $assignedTo = $this->relationLoaded('assignedToUser') ? $this->assignedToUser : null;
        $completedBy = $this->relationLoaded('completedByUser') ? $this->completedByUser : null;
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null);
        $completedItemsCount = $this->completed_items_count ?? ($this->relationLoaded('items') ? $this->items->where('status', 'completed')->count() : null);
        $skippedItemsCount = $this->skipped_items_count ?? ($this->relationLoaded('items') ? $this->items->where('status', 'skipped')->count() : null);
        $releasedQty = $this->released_qty ?? ($this->relationLoaded('items') ? $this->items->sum('putawayQty') : null);

        return [
            'id' => $this->id,
            'putawayNo' => $this->putawayNo,
            'code' => $this->putawayNo,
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
            'putawayDate' => $this->formatDate($this->putawayDate),
            'totalItems' => $this->totalItems ?: $itemsCount,
            'itemsCount' => $itemsCount,
            'totalQty' => $this->totalQty,
            'releasedQty' => $releasedQty,
            'completedItemsCount' => $completedItemsCount,
            'skippedItemsCount' => $skippedItemsCount,
            'pendingItemsCount' => $itemsCount !== null ? max($itemsCount - (int) $completedItemsCount - (int) $skippedItemsCount, 0) : null,
            'relatedCounts' => [
                'items' => $itemsCount,
                'completedItems' => $completedItemsCount,
                'skippedItems' => $skippedItemsCount,
            ],
            'status' => $this->status,
            'remarks' => $this->remarks,
            'assignedTo' => $assignedTo ? [
                'id' => $assignedTo->id,
                'name' => $assignedTo->name ?? $assignedTo->username,
            ] : null,
            'completedBy' => $completedBy ? [
                'id' => $completedBy->id,
                'name' => $completedBy->name ?? $completedBy->username,
            ] : null,
            'completedAt' => $this->formatDateTime($this->completedAt),
            'createdBy' => $this->relationLoaded('creator') && $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name ?? $this->creator->username,
                'username' => $this->creator->username,
            ] : null,
            'items' => $this->when(
                $this->relationLoaded('items'),
                fn () => PutawayItemResource::collection($this->items)
            ),
            'created_at' => $this->formatDateTime($this->created_at),
            'updated_at' => $this->formatDateTime($this->updated_at),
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