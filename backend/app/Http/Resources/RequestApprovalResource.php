<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RequestApprovalResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'requestId' => $this->requestId,
            'stepOrder' => $this->stepOrder,
            'stepName' => $this->stepName,
            'status' => $this->status,
            'comments' => $this->comments,
            
            // User Assignments mapping to migration fields
            'assignedTo' => $this->assignedTo ? [
                'id' => $this->assignedTo->id,
                'name' => $this->assignedTo->name,
            ] : null,
            
            'actedBy' => $this->actedBy ? [
                'id' => $this->actedBy->id,
                'name' => $this->actedBy->name,
            ] : null,

            'actedByUserId' => $this->actedBy ? [
                'id' => $this->actedBy->id,
                'name' => $this->actedBy->name,
            ] : null,

            // Timestamps from  migration
            'assignedAt' => $this->assignedAt,
            'actedAt' => $this->actedAt,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }

    


}