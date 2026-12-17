<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MaterialIssueResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $department = $this->relationLoaded('department') ? $this->department : null;
        $project = $this->relationLoaded('project') ? $this->project : null;
       $issuer = $this->relationLoaded('issuer') ? $this->issuer : null;
        $requester = $this->relationLoaded('requester') ? $this->requester : null;

        return [
            'id' => $this->id,
            'issueNo' => $this->issueNo,
            'code' => $this->issueNo,

            'status' => $this->status,
            'issueType' => $this->issueType,
            'issueTypeId' => $this->issueTypeId,
            // Sector issues only: 'good' restocks the destination as available
            // stock; 'used' lands it as sector-custodied (in_custody) stock.
            'destinationCondition' => $this->destinationCondition,

            'sectorId' => $this->sectorId,
            'sectorName' => $sector?->name ?? 'N/A',
            'sector' => $sector?->name ?? 'N/A',

            'departmentId' => $this->departmentId,
            'departmentName' => $department?->name ?? 'N/A',
            'department' => $department?->name ?? 'N/A',

            'projectId' => $this->projectId,
            'projectName' => $project?->projectName ?? $project?->name ?? 'N/A',
            'project' => $project?->projectName ?? $project?->name ?? 'N/A',

            // Employee
            'employeeId' => $this->employeeId,

            // Vehicle
            'vehicleId' => $this->vehicleId,
            'vehicle' => $this->when(
                $this->relationLoaded('vehicle') && $this->vehicle,
                fn () => [
                    'id' => $this->vehicle->id,
                    'externalTransportId' => $this->vehicle->externalTransportId,
                    'vehicleNo' => $this->vehicle->vehicleNo,
                ]
            ),

            // Driver / Mechanic
            'driverId' => $this->driverId,
            'mechanicId' => $this->mechanicId,
            'oddoMeter' => $this->oddoMeter,
            'issueDate' => $this->issueDate,

            'items' => MaterialIssueItemResource::collection(
                $this->whenLoaded('items')
            ),
            'returns' => $this->whenLoaded('returnItems', fn () => $this->returnItems->map(fn ($r) => [
                'id'          => $r->id,
                'returnNo'    => $r->return?->returnNo,
                'returnDate'  => $r->return?->returnDate,
                'acceptedQty' => (float) $r->acceptedQty,
                'rejectedQty' => (float) $r->rejectedQty,
                'status'      => $r->status,
                'note'        => $r->inspectionRemarks ?: ($r->remarks ?: ($r->return?->remarks ?: $r->return?->returnReason)),
            ])->values(), []),

            // 'issuedBy' => $issuer?->name ?? 'N/A',
            // 'requester' => $requester?->name ?? 'N/A',
            'requester' => $requester?->name ?? 'N/A',     // keep existing key
            'issuedBy'  => $issuer?->name ?? 'N/A',        // keep existing key, now correct

            'requestedByName' => $requester?->name ?? 'N/A',
            'approvedByName'  => $approver?->name ?? 'N/A',
            'issuedByName'    => $issuer?->name ?? 'N/A',

            'reversedAt' => $this->reversedAt?->toDateTimeString(),
            'reversedBy' => $this->whenLoaded('reverser', fn () => $this->reverser?->name),
            'reversalReason' => $this->reversalReason,

            'createdAt' => $this->created_at?->toDateTimeString(),
            'updatedAt' => $this->updated_at?->toDateTimeString(),

            'canReverse' => $this->canReverse(),
            'canComplete' => in_array(strtolower($this->status), ['issued', 'partially_issued'], true),
        ];
    }
}