<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockReceiveResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     */
    public function toArray(Request $request): array
    {
        $transfer = $this->relationLoaded('transfer') ? $this->transfer : null;
        $sourceSector = $this->relationLoaded('sourceSector') ? $this->sourceSector : null;
        $receiverHead = $this->relationLoaded('receiverHead') ? $this->receiverHead : null;
        $store = $this->relationLoaded('store') ? $this->store : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $approver = $this->relationLoaded('approver') ? $this->approver : null;

        return [
            'id' => $this->id,
            'status' => $this->status,
            'transfer' => [
                'id' => $this->transferId,
                'transferNo' => $transfer?->transferNo,
            ],
            'sourceSector' => [
                'id' => $this->transferFrom,
                'name' => $sourceSector?->name ?? 'N/A',
            ],
            'destinationStore' => [
                'id' => $this->receiveStore,
                'name' => $store?->name ?? 'N/A',
            ],
        
                'invoiceNo' => $this->invoiceNo,
      
            'unloadBy' => $this->unloadBy,
            'labourId' => $this->labourId,
            'labourBill' => round((float) $this->labourBill, 2),
            'isLabourBill' => (bool) $this->isLabourBill,
            'billingHead' => $this->billingHead,
            'labour' => [
                'unloadBy' => $this->unloadBy,
                'isLabourBill' => (bool) $this->isLabourBill,
                'labourBill' => round((float) $this->labourBill, 2),
                'billingHead' => $this->billingHead,
            ],
            'remark' => $this->remark,
            'totals' => [
                'itemsCount' => $this->whenLoaded('details', fn() => $this->details->count()),
                'transferredQty' => $this->whenLoaded('details', fn() => round((float) $this->details->sum('transferQty'), 4)),
                'receivedQty' => $this->whenLoaded('details', fn() => round((float) $this->details->sum('receiveQty'), 4)),
                'deviationQty' => $this->whenLoaded('details', fn() => round((float) $this->details->sum('deviationQty'), 4)),
                'totalCost' => $this->whenLoaded('details', fn() => round((float) $this->details->sum('totalCost'), 2)),
            ],
            'items' => StockReceiveDetailResource::collection($this->whenLoaded('details')),
            'audit' => [
                'createdBy' => $creator?->name,
                'approvedBy' => $approver?->name,
                'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
                'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
            ],
        ];
    }
}