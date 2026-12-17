<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PrApprovalResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'stepOrder' => $this->stepOrder,
            'stepName' => $this->stepName,

            'status' => $this->status,
            'comments' => $this->comments,

            // Users
            'assignedTo' => new UserResource(
                $this->whenLoaded('assignedTo')
            ),
            'actedBy' => new UserResource(
                $this->whenLoaded('actedBy')
            ),
            'actedByUserId' => new UserResource(
                $this->whenLoaded('actedBy')
            ),

            // Dates
            'assignedAt' => $this->assignedAt,
            'actedAt' => $this->actedAt,
        ];
    }
}
