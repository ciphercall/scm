<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockAlertResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $lastSnoozedBy = $this->relationLoaded('lastSnoozedByUser') ? $this->lastSnoozedByUser : null;
        $acknowledgedBy = $this->relationLoaded('acknowledgedBy') ? $this->acknowledgedBy : null;
        $resolvedBy = $this->relationLoaded('resolvedBy') ? $this->resolvedBy : null;
        $productName = $product?->productName ?? $product?->name;
        $productCode = $product?->productId ?? $product?->sku;
        $isLowStock = $this->alertType === 'low_stock';
        $isActive = (bool) $this->is_active;
        $isAcknowledged = (bool) $this->is_acknowledged;
        $isResolved = (bool) $this->is_resolved;
        $isSnoozed = (bool) $this->is_snoozed;

        return [
            'id' => $this->id,
            'product' => [
                'id' => $product?->id,
                'name' => $productName,
                'sku' => $productCode,
            ],
            'sector' => $this->when($sector !== null, [
                'id' => $sector?->id,
                'name' => $sector?->name,
            ]),
            'alert' => [
                'type' => $this->alertType,
                'typeLabel' => ucwords(str_replace('_', ' ', $this->alertType)),
                'severity' => $this->severity,
                'message' => $this->message,
            ],
            'quantities' => [
                'current' => (float) $this->currentQty,
                'threshold' => (float) $this->thresholdQty,
                'reorder' => (float) $this->reorderQty,
            ],
            'expiry' => $this->when(
                in_array($this->alertType, ['expiring_soon', 'expired']),
                [
                    'date' => $this->expiryDate?->format('Y-m-d'),
                    'daysToExpiry' => $this->daysToExpiry,
                ]
            ),
            'status' => $this->status,
            'flags' => [
                'isActive' => $isActive,
                'isAcknowledged' => $isAcknowledged,
                'isResolved' => $isResolved,
                'isSnoozed' => $isSnoozed,
            ],
            'actions' => [
                'canAcknowledge' => $isActive && !$isSnoozed,
                'canResolve' => ($isActive || $isAcknowledged) && !$isSnoozed && !$isResolved,
                'canSnooze' => $isLowStock && $isActive,
                'canReEnable' => $isLowStock && $isSnoozed,
            ],
            'snooze' => $this->when($this->is_snoozed, [
                'until' => $this->snoozedUntil?->format('Y-m-d H:i:s'),
                'reason' => $this->snoozeReason,
                'by' => [
                    'id' => $lastSnoozedBy?->id,
                    'name' => $lastSnoozedBy?->name,
                ],
            ]),
            'history' => StockAlertSnoozeResource::collection($this->whenLoaded('snoozes')),
            'acknowledgement' => $this->when($acknowledgedBy !== null, [
                'by' => [
                    'id' => $acknowledgedBy?->id,
                    'name' => $acknowledgedBy?->name,
                ],
                'at' => $this->acknowledgedAt?->format('Y-m-d H:i:s'),
            ]),
            'resolution' => $this->when($resolvedBy !== null, [
                'by' => [
                    'id' => $resolvedBy?->id,
                    'name' => $resolvedBy?->name,
                ],
                'at' => $this->resolvedAt?->format('Y-m-d H:i:s'),
            ]),
            'timestamps' => [
                'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
                'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
            ],
        ];
    }
}