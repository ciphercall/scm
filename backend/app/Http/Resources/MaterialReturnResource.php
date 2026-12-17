<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MaterialReturnResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $originalIssue = $this->relationLoaded('originalIssue') ? $this->originalIssue : null;
        $acceptedBy = $this->relationLoaded('acceptedByUser') ? $this->acceptedByUser : null;
        $returner = $this->relationLoaded('returner') ? $this->returner : null;

         return [
            'id' => $this->id,
            'returnNo' => $this->returnNo,
            'status' => $this->status,
            'issueReference' => $originalIssue?->issueNo ?? 'Direct Return',
            'returnDate' => $this->returnDate,
            'returnType' => $this->returnType,
        'returnTypeId' => $this->returnTypeId,
        'flockId' => $this->flockId,
        'vehicleId' => $this->vehicleId,
        'employeeId' => $this->employeeId,
        
        // Dynamic optional relational names (Uncomment if relations are built in your MaterialReturn Model)
        // 'flock' => $this->whenLoaded('flock'),
        // 'vehicle' => $this->whenLoaded('vehicle'),
        // 'employee' => $this->whenLoaded('employee'),
        // -----------------------------

            'items' => MaterialReturnItemResource::collection($this->whenLoaded('items')),
            'acceptedBy' => $acceptedBy?->name,
            'returnedBy' => $returner?->name ?? 'N/A',
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
