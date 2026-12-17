<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PoDeliveryScheduleResource extends JsonResource
{
    public function toArray($request)
    {
        return [
            'scheduleNo' => $this->scheduleNo,
            'sectorId' => $this->sectorId,
            'sector' => $this->sector ? [
                'id' => $this->sector->id ?? null,
                'name' => $this->sector->name ?? null,
            ] : null,
            'poItemId' => $this->poItemId,
            'poItem' => $this->when(
                $this->relationLoaded('poItem') && $this->poItem,
                fn () => [
                    'id' => $this->poItem->id,
                    'productId' => $this->poItem->productId,
                    'product' => $this->poItem->relationLoaded('product') && $this->poItem->product
                        ? [
                            'id' => $this->poItem->product->id,
                            'productId' => $this->poItem->product->productId ?? null,
                            'productName' => $this->poItem->product->productName ?? null,
                        ]
                        : null,
                ]
            ),
            'scheduledDate' => $this->scheduledDate,
            'scheduledQty' => $this->scheduledQty,
            'deliveredQty' => $this->deliveredQty,
            'deliveryNoteNo' => $this->deliveryNoteNo,
            'vehicleNo' => $this->vehicleNo,
            'driverName' => $this->driverName,
            'driverPhone' => $this->driverPhone,
            'status' => $this->status,
            'remarks' => $this->remarks,
            'isOverdue' => $this->isOverdue(),
        ];
    }
}
