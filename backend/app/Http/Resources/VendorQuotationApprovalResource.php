<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class VendorQuotationApprovalResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id' => $this->id,
            'quotationId' => $this->quotationId,
            'stepOrder' => $this->stepOrder,
            'stepName' => $this->stepName,
            'assignedToUserId' => $this->assignedToUserId,
            'actedByUserId' => $this->actedByUserId,
            'status' => $this->status,
            'comments' => $this->comments,
            'assignedAt' => $this->assignedAt,
            'actedAt' => $this->actedAt,
            'assignedTo' => $this->whenLoaded('assignedTo', fn () => $this->assignedTo ? [
                'id' => $this->assignedTo->id,
                'name' => $this->assignedTo->name,
                'email' => $this->assignedTo->email,
            ] : null),
            'actedBy' => $this->whenLoaded('actedBy', fn () => $this->actedBy ? [
                'id' => $this->actedBy->id,
                'name' => $this->actedBy->name,
                'email' => $this->actedBy->email,
            ] : null),
        ];
    }
}
