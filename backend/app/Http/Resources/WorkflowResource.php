<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WorkflowResource extends JsonResource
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
            'workflowCode' => $this->workflowCode,
            'workflowName' => $this->workflowName,
            'documentType' => $this->documentType,
            'company' => $this->company ? [
                'id' => $this->company->id,
                'nameEn' => $this->company->nameEn,
            ] : null,
            'description' => $this->description,
            'isActive' => $this->isActive,
            'steps' => WorkflowStepResource::collection($this->whenLoaded('steps')),
            'createdBy' => $this->creator ? $this->creator->name : null,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
