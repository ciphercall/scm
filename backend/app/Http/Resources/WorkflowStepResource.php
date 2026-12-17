<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WorkflowStepResource extends JsonResource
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
            'stepOrder' => $this->stepOrder,
            'stepName' => $this->stepName,
            'approverType' => $this->approverType,
            'roleId' => $this->roleId,
            'userId' => $this->userId,
            'departmentId' => $this->departmentId,
            'sectorId' => $this->sectorId,
            'sectorId' => $this->sectorId,
            'categoryId' => $this->categoryId,
            'amountThreshold' => $this->amountThreshold,
            'amountCeiling' => $this->amountCeiling,
            'canSkip' => $this->canSkip,
            'requiresComment' => $this->requiresComment,
            'timeoutHours' => $this->timeoutHours,
            'escalateToUserId' => $this->escalateToUserId,
            'isActive' => $this->isActive,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
