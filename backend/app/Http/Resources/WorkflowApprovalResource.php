<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WorkflowApprovalResource extends JsonResource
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
            'workflowId' => $this->workflowId,
            'workflowStepId' => $this->workflowStepId,
            'documentType' => $this->documentType,
            'documentId' => $this->documentId,
            'documentNo' => $this->documentNo,
            'stepOrder' => $this->stepOrder,
            'status' => $this->status,
            'assignedTo' => $this->assignedTo ? [
                'id' => $this->assignedTo->id,
                'name' => $this->assignedTo->name,
            ] : null,
            'actedBy' => $this->actedBy ? [
                'id' => $this->actedBy->id,
                'name' => $this->actedBy->name,
            ] : null,
            'delegatedFrom' => $this->delegatedFrom ? [
                'id' => $this->delegatedFrom->id,
                'name' => $this->delegatedFrom->name,
            ] : null,
            'comments' => $this->comments,
            'assignedAt' => $this->assignedAt,
            'actedAt' => $this->actedAt,
            'dueAt' => $this->dueAt,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
