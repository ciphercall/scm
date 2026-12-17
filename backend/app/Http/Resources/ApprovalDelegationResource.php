<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApprovalDelegationResource extends JsonResource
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
            'fromUser' => $this->fromUser ? [
                'id' => $this->fromUser->id,
                'name' => $this->fromUser->name,
            ] : null,
            'toUser' => $this->toUser ? [
                'id' => $this->toUser->id,
                'name' => $this->toUser->name,
            ] : null,
            'startDate' => $this->startDate,
            'endDate' => $this->endDate,
            'reason' => $this->reason,
            'documentTypes' => $this->documentTypes,
            'isActive' => $this->isActive,
            'createdBy' => $this->creator ? $this->creator->name : null,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
