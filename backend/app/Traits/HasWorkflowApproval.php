<?php

namespace App\Traits;

use App\Models\ApprovalHistory;
use App\Models\WorkflowApproval;
use App\Services\WorkflowService;
use Illuminate\Database\Eloquent\Relations\MorphMany;

trait HasWorkflowApproval
{
    public function approvals(): MorphMany
    {
        return $this->morphMany(WorkflowApproval::class, 'document', 'documentType', 'documentId');
    }

    public function approvalHistory(): MorphMany
    {
        return $this->morphMany(ApprovalHistory::class, 'document', 'documentType', 'documentId');
    }

    public function submitForApproval(): ?WorkflowApproval
    {
        return app(WorkflowService::class)->initiateWorkflow(
            $this->getDocumentType(),
            $this->id,
            $this->getDocumentNumber(),
            $this->getApprovalAmount()
        );
    }

    public function getCurrentApprovalStatus(): ?WorkflowApproval
    {
        return $this->approvals()->latest('stepOrder')->first();
    }

    abstract protected function getDocumentType(): string;

    abstract protected function getDocumentNumber(): string;

    protected function getApprovalAmount(): ?float
    {
        return null;
    }
}
