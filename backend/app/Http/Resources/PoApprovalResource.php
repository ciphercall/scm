<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PoApprovalResource extends JsonResource
{
    public function toArray($request)
    {
        return [
            'step' => $this->stepName,
            'status' => $this->status,
            'assignedTo' => $this->assignedTo->name,
            'actedByUserId' => optional($this->actedByUserId)->name,
            'actedAt' => $this->actedAt,
            'comments' => $this->comments,
        ];
    }
}

