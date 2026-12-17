<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApprovalHistoryResource extends JsonResource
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
            'documentType' => $this->documentType,
            'documentId' => $this->documentId,
            'documentNo' => $this->documentNo,
            'workflowApprovalId' => $this->workflowApprovalId,
            'action' => $this->action,
            'actionBy' => $this->actionBy ? [
                'id' => $this->actionBy->id,
                'name' => $this->actionBy->name,
            ] : null,
            'comments' => $this->comments,
            'previousData' => $this->previousData,
            'ipAddress' => $this->ipAddress,
            'userAgent' => $this->userAgent,
            'createdAt' => $this->created_at,
        ];
    }
}
