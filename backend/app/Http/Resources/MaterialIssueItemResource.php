<?php

namespace App\Http\Resources;

use App\Support\UomResourceFields;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MaterialIssueItemResource  extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
    $department = $this->relationLoaded('department') ? $this->department : null;
    $project = $this->relationLoaded('project') ? $this->project : null;
    $flock = $this->relationLoaded('flock') ? $this->flock : null; 
    $vehicle = $this->relationLoaded('vehicle') ? $this->vehicle : null; 
    $employee = $this->relationLoaded('employee') ? $this->employee : null; 
    $issuer = $this->relationLoaded('issuer') ? $this->issuer : null;
    $requester = $this->relationLoaded('requester') ? $this->requester : null;
        return [
            'id' => $this->id,

            'productId' => $this->productId,

            'productName' => $this->product?->productName
                ?? $this->product?->name
                ?? '-',

            'sku' => $this->product?->sku ?? '-',


            // Quantities
            'requestedQty' => (float) ($this->requestedQty ?? 0),

            'approvedQty' => (float) ($this->approvedQty ?? 0),

            'issuedQty' => (float) ($this->issuedQty ?? 0),

            'returnedQty' => (float) ($this->returnedQty ?? 0),
            'openQty' => max(
                    ($this->approvedQty ?? 0) - ($this->issuedQty ?? 0),
                    0
                ),

            'outstandingQty' => max(
                ($this->approvedQty ?? 0) - ($this->issuedQty ?? 0),
                0
            ),

            ...UomResourceFields::fromModel($this, 'uomId', 'unit'),


            // Cost
            'unitCost' => (float) ($this->unitCost ?? 0),

            'totalCost' => (float) ($this->totalCost ?? 0),


            // Tracking
            'stockId' => $this->stockId,
            'usedStockId' => $this->usedStockId,

            'reservationId' => $this->reservationId,


            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'serialNo' => $this->serialNo, 
            'stockCondition' => $this->stockCondition,

            'reversedQty' => (float) ($this->reversedQty ?? 0),
            'reversedAt' => $this->reversedAt?->toDateTimeString(),

            'usedStock' => $this->whenLoaded('usedStock', fn () => [
                'id' => $this->usedStock?->id,
                'sectorId' => $this->usedStock?->sectorId,
                'stockCondition' => $this->usedStock?->stockCondition,
                'stockPool' => $this->usedStock?->stockPool,
            ]),

            'issueType' => $this->issueType,
            'issueTypeId' => $this->issueTypeId, 
            'flockId' => $this->flockId,        
            'flockName' => $flock?->flockName ?? 'N/A', 
            'sector' => $sector?->name ?? 'N/A',
            'department' => $department?->name ?? 'N/A',
            'project' => $project?->projectName ?? $project?->name ?? 'N/A',
            'issueDate' => $this->issueDate,
            'issuedBy' => $issuer?->name ?? 'N/A',
            'requester' => $requester?->name ?? 'N/A',
            'items' => MaterialIssueItemResource::collection($this->whenLoaded('items')),

            'remarks' => $this->remarks,

           
        ];
    }
}