<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MaterialReturnItemResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product')
            ? $this->product
            : null;

        $unit = $this->relationLoaded('unit')
            ? $this->unit
            : null;

        $issueItem = $this->relationLoaded('issueItem')
            ? $this->issueItem
            : $this->issueItem()->first();

        $issue = $issueItem?->issue;

        $issueNo = $issue?->issueNo ?? 'N/A';

        /*
         * Allocation / Entity
         */
        $allocation = null;

        if ($issue) {
            switch ($issue->issueType) {
                case 'department':
                    $allocation = $issue->department
                        ? [
                            'type' => 'Department',
                            'id' => $issue->department->id,
                            'name' => $issue->department->name,
                        ]
                        : null;
                    break;

                case 'flock':
                    $allocation = $issue->flock
                        ? [
                            'type' => 'Flock',
                            'id' => $issue->flock->id,
                            'name' => $issue->flock->name,
                        ]
                        : null;
                    break;

                case 'vehicle':
                    $allocation = $issue->vehicle
                        ? [
                            'type' => 'Vehicle',
                            'id' => $issue->vehicle->id,
                            'name' => $issue->vehicle->name,
                        ]
                        : null;
                    break;

                case 'project':
                    $allocation = $issue->project
                        ? [
                            'type' => 'Project',
                            'id' => $issue->project->id,
                            'name' => $issue->project->name,
                        ]
                        : null;
                    break;

                case 'employee':
                    $allocation = $issue->employee
                        ? [
                            'type' => 'Employee',
                            'id' => $issue->employee->id,
                            'name' => $issue->employee->name,
                        ]
                        : null;
                    break;
            }
        }

        return [
            'id' => $this->id,

            'product' => $product?->productName ?? $product?->name,
            'productId' => $this->productId,

            'issueNo' => $issueNo,
            'issueItemId' => $this->issueItemId,

            'stockId' => $this->stockId,
            'custodyType' => $this->custodyType,
            'custodyHolderId' => $this->custodyHolderId,

            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'serialNo' => $this->serialNo,

            'unitCost' => (float) ($this->unitCost ?? 0),

            'returned' => $this->returnedQty,
            'accepted' => $this->acceptedQty,
            'rejected' => $this->rejectedQty,

            'condition' => $this->condition,
            'status' => $this->status,

            'uomId' => $this->uomId,
            'uomName' => $unit?->name
                ?? $unit?->unitName
                ?? $unit?->shortName
                ?? '',

            'unitName' => $unit?->name
                ?? $unit?->unitName
                ?? $unit?->shortName
                ?? '',

            'unit' => $unit
                ? [
                    'id' => $unit->id,
                    'name' => $unit->name
                        ?? $unit->unitName
                        ?? $unit->shortName,
                ]
                : null,

            // NEW
            'allocation' => $allocation,
        ];
    }
}