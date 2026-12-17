<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockAlertSnoozeResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $snoozedBy = $this->relationLoaded('snoozedByUser') ? $this->snoozedByUser : null;
        $endedBy = $this->relationLoaded('endedByUser') ? $this->endedByUser : null;
        $timelineState = 'active';

        if ($this->status === 'ended') {
            $timelineState = $this->endedBy ? 'manual_reenabled' : 'auto_restored';
        }

        return [
            'id' => $this->id,
            'startDate' => $this->startDate?->format('Y-m-d'),
            'reviewDate' => $this->reviewDate?->format('Y-m-d'),
            'endDate' => $this->endDate?->format('Y-m-d'),
            'reason' => $this->reason,
            'status' => $this->status,
            'timelineState' => $timelineState,
            'snoozedBy' => [
                'id' => $snoozedBy?->id,
                'name' => $snoozedBy?->name,
            ],
            'endedBy' => [
                'id' => $endedBy?->id,
                'name' => $endedBy?->name,
            ],
            'endedAt' => $this->endedAt?->format('Y-m-d H:i:s'),
            'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
            'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
        ];
    }
}