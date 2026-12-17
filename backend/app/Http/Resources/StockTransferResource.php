<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockTransferResource extends JsonResource
{
    // Labour groups are a fixed, static list (not a DB-backed table/model),
    // matching the options in the transfer form: 1 Outside Labour,
    // 2 Employee, 3 Inside Labour.
    private const LABOUR_GROUP_LABELS = [
        1 => 'Outside Labour',
        2 => 'Employee',
        3 => 'Inside Labour',
    ];

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $fromSector = $this->relationLoaded('fromSector')
            ? $this->fromSector
            : null;

        $toSector = $this->relationLoaded('toSector')
            ? $this->toSector
            : null;

        $requester = $this->relationLoaded('requester')
            ? $this->requester
            : null;

        $creator = $this->relationLoaded('creator')
            ? $this->creator
            : null;

        $approver = $this->relationLoaded('approver')
            ? $this->approver
            : null;

            $updater = $this->relationLoaded('updater') ? $this->updater : null;

        return [
            'id' => $this->id,

            'transferNo' => $this->transferNo,

            'status' => $this->status,

            'fromSectorId' => $this->fromSectorId,

            'toSectorId' => $this->toSectorId,

            'fromSector' => $fromSector?->name,

            'toSector' => $toSector?->name,

            // IMPORTANT FOR FRONTEND
            'fromSectorName' => $fromSector?->name,

            'toSectorName' => $toSector?->name,

            'requestedByName' => $requester?->name ?? 'N/A',

            'transferDate' => optional($this->transferDate)->format('Y-m-d'),
            'loadBy' => $this->loadBy,

            // 'loaderName' => $this->loader?->name,

            'labourBill' => (float) $this->labourBill,

            'labourGroupId' => $this->labourGroupId,

            'labourGroupName' => self::LABOUR_GROUP_LABELS[(int) $this->labourGroupId] ?? null,

            'transportType' => $this->transportType,
            'remarks' => $this->remarks,

            'vehicleNo' => $this->vehicleNo,

            'driverName' => $this->driverName,

            'accountHeadId' => $this->accountHeadId,

            'accountHeadName' => $this->accountHead?->name,

            'requestId' => $this->requestId,

            'requestNo' => $this->productRequest?->requestNo,
            'quarantineId' => $this->quarantineId,
            'quarantineNo'=>$this->quarantineEntry?->entryNo,
            
            'totals' => [
                'items' => (int) $this->totalItems,
                'qty' => (float) $this->totalQty,
                'value' => (float) $this->totalValue,
            ],

            'items' => StockTransferItemResource::collection(
                $this->whenLoaded('items')
            ),

            'audit' => [
                'createdBy'    => $creator?->name,
                'createdAt'    => $this->created_at,
                'updatedBy'    => $updater?->name,
                'updatedAt'    => $this->updated_at,
                'approvedBy'   => $approver?->name,
                'approvedAt'   => $this->approvedAt,
                'dispatchedAt' => $this->dispatchedAt,
            ],
        ];
    }
}