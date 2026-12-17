<?php

namespace App\Services;

use App\Models\ApprovalDelegation;
use App\Models\ApprovalHistory;
use App\Models\DepartmentUser;
use App\Models\User;
use App\Models\UserManagesSectors;
use App\Models\Sector;
use App\Models\Workflow;
use App\Models\WorkflowApproval;
use App\Models\WorkflowStep;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class WorkflowService
{
    public function initiateWorkflow(
        string $documentType,
        int $documentId,
        string $documentNo,
        ?float $amount = null
    ): ?WorkflowApproval {
        $workflow = Workflow::getApplicableWorkflow($documentType);

        if (!$workflow) {
            return null;
        }

        $steps = $workflow->steps()->where('isActive', true)->get();
        $steps = $this->filterStepsByAmount($steps, $amount);

        if ($steps->isEmpty()) {
            return null;
        }

        $firstStep = $steps->first();
        $assignedUserId = $this->resolveApproverUserId($firstStep);

        if (!$assignedUserId) {
            return null;
        }

        return DB::transaction(function () use ($workflow, $firstStep, $assignedUserId, $documentType, $documentId, $documentNo) {
            $dueAt = $firstStep->timeoutHours ? Carbon::now()->addHours($firstStep->timeoutHours) : null;

            $approval = WorkflowApproval::query()->create([
                'workflowId' => $workflow->id,
                'workflowStepId' => $firstStep->id,
                'documentType' => $documentType,
                'documentId' => $documentId,
                'documentNo' => $documentNo,
                'stepOrder' => $firstStep->stepOrder,
                'status' => 'pending',
                'assignedToUserId' => $assignedUserId,
                'assignedAt' => Carbon::now(),
                'dueAt' => $dueAt,
            ]);

            ApprovalHistory::query()->create([
                'documentType' => $documentType,
                'documentId' => $documentId,
                'documentNo' => $documentNo,
                'workflowApprovalId' => $approval->id,
                'action' => 'submitted',
                'actionByUserId' => auth()->id() ?? $assignedUserId,
                'comments' => null,
                'previousData' => null,
                'ipAddress' => request()->ip(),
                'userAgent' => request()->userAgent(),
            ]);

            return $approval;
        });
    }

    public function processApproval(
        int $approvalId,
        string $status,
        ?string $comments,
        int $userId
    ): ?WorkflowApproval {
        $approval = WorkflowApproval::query()->find($approvalId);

        if (!$approval || $approval->status !== 'pending' || !$this->canUserApprove($userId, $approvalId)) {
            return null;
        }

        $delegation = ApprovalDelegation::query()
            ->active()
            ->where('fromUserId', $approval->assignedToUserId)
            ->where('toUserId', $userId)
            ->first();

        return DB::transaction(function () use ($approval, $status, $comments, $userId, $delegation) {
            $approval->update([
                'status' => $status,
                'comments' => $comments,
                'actedByUserId' => $userId,
                'actedAt' => Carbon::now(),
                'delegatedFromUserId' => $delegation?->fromUserId,
            ]);

            ApprovalHistory::query()->create([
                'documentType' => $approval->documentType,
                'documentId' => $approval->documentId,
                'documentNo' => $approval->documentNo,
                'workflowApprovalId' => $approval->id,
                'action' => $status,
                'actionByUserId' => $userId,
                'comments' => $comments,
                'previousData' => null,
                'ipAddress' => request()->ip(),
                'userAgent' => request()->userAgent(),
            ]);

            if ($status !== 'approved') {
                return $approval;
            }

            $nextStep = $this->getNextApprover($approval->workflowId, $approval->stepOrder);

            if (!$nextStep) {
                return $approval;
            }

            $assignedUserId = $this->resolveApproverUserId($nextStep);

            if (!$assignedUserId) {
                return $approval;
            }

            WorkflowApproval::query()->create([
                'workflowId' => $approval->workflowId,
                'workflowStepId' => $nextStep->id,
                'documentType' => $approval->documentType,
                'documentId' => $approval->documentId,
                'documentNo' => $approval->documentNo,
                'stepOrder' => $nextStep->stepOrder,
                'status' => 'pending',
                'assignedToUserId' => $assignedUserId,
                'assignedAt' => Carbon::now(),
                'dueAt' => $nextStep->timeoutHours ? Carbon::now()->addHours($nextStep->timeoutHours) : null,
            ]);

            return $approval;
        });
    }

    public function getNextApprover(int $workflowId, int $currentStepOrder): ?WorkflowStep
    {
        return WorkflowStep::query()
            ->where('workflowId', $workflowId)
            ->where('isActive', true)
            ->where('stepOrder', '>', $currentStepOrder)
            ->orderBy('stepOrder')
            ->first();
    }

    public function checkDelegation(int $userId): ?ApprovalDelegation
    {
        return ApprovalDelegation::query()
            ->active()
            ->where('fromUserId', $userId)
            ->first();
    }

    /**
     * @return Collection<int, WorkflowApproval>
     */
    public function getPendingApprovals(int $userId): Collection
    {
        return WorkflowApproval::query()
            ->pending()
            ->forUser($userId)
            ->get();
    }

    public function escalateOverdue(): int
    {
        $overdue = WorkflowApproval::query()
            ->where('status', 'pending')
            ->whereNotNull('dueAt')
            ->where('dueAt', '<', Carbon::now())
            ->with('workflowStep')
            ->get();

        $count = 0;

        foreach ($overdue as $approval) {
            $escalateToUserId = $approval->workflowStep?->escalateToUserId;

            if (!$escalateToUserId) {
                continue;
            }

            $approval->update([
                'status' => 'escalated',
                'assignedToUserId' => $escalateToUserId,
                'delegatedFromUserId' => $approval->assignedToUserId,
            ]);

            ApprovalHistory::query()->create([
                'documentType' => $approval->documentType,
                'documentId' => $approval->documentId,
                'documentNo' => $approval->documentNo,
                'workflowApprovalId' => $approval->id,
                'action' => 'escalated',
                'actionByUserId' => $escalateToUserId,
                'comments' => 'Approval escalated due to timeout.',
                'previousData' => null,
                'ipAddress' => null,
                'userAgent' => null,
            ]);

            $count++;
        }

        return $count;
    }

    public function canUserApprove(int $userId, int $approvalId): bool
    {
        $approval = WorkflowApproval::query()->find($approvalId);

        if (!$approval) {
            return false;
        }

        if ((int) $approval->assignedToUserId === $userId) {
            return true;
        }

        return ApprovalDelegation::query()
            ->active()
            ->where('fromUserId', $approval->assignedToUserId)
            ->where('toUserId', $userId)
            ->where(function ($query) use ($approval) {
                $query->whereNull('documentTypes')
                    ->orWhereJsonContains('documentTypes', $approval->documentType);
            })
            ->exists();
    }

    public function validateMakerChecker(string $documentType, int $documentId, int $userId): bool
    {
        $modelClass = $this->resolveDocumentModel($documentType);

        $document = null;

        if ($modelClass && class_exists($modelClass)) {
            $document = $modelClass::query()->find($documentId);
        }

        $creatorId = $document ? $this->resolveDocumentCreatorId($document) : null;

        if ($creatorId === null) {
            return true;
        }

        return $creatorId !== $userId;
    }

    protected function resolveApproverUserId(WorkflowStep $step): ?int
    {
        if ($step->userId) {
            return (int) $step->userId;
        }

        if ($step->roleId) {
            return User::query()
                ->whereHas('roles2', function ($query) use ($step) {
                    $query->where('roles.id', $step->roleId);
                })
                ->value('id');
        }

        if ($step->approverType === 'department_head' && $step->departmentId) {
            return DepartmentUser::query()
                ->where('departmentId', $step->departmentId)
                ->where('isHead', true)
                ->value('userId');
        }

        if ($step->approverType === 'sector_head' && $step->sectorId) {
            return UserManagesSectors::query()
                ->where('sectorId', $step->sectorId)
                ->value('userId');
        }

        if ($step->approverType === 'manager' && $step->sectorId) {
            $managerEmployeeId = Sector::query()->where('id', $step->sectorId)->value('managerId');

            if ($managerEmployeeId) {
                return User::query()->where('employeeId', $managerEmployeeId)->value('id');
            }
        }

        return null;
    }

    /**
     * @param Collection<int, WorkflowStep> $steps
     * @return Collection<int, WorkflowStep>
     */
    protected function filterStepsByAmount(Collection $steps, ?float $amount): Collection
    {
        if ($amount === null) {
            return $steps;
        }

        return $steps->filter(function (WorkflowStep $step) use ($amount) {
            if ($step->amountThreshold !== null && $amount < (float) $step->amountThreshold) {
                return false;
            }

            if ($step->amountCeiling !== null && $amount > (float) $step->amountCeiling) {
                return false;
            }

            return true;
        })->values();
    }

    protected function resolveDocumentModel(string $documentType): ?string
    {
        $modelMap = [
            'stock_adjustment' => 'App\\Models\\StockAdjustment',
        ];

        $modelClass = $modelMap[$documentType] ?? null;

        return $modelClass && class_exists($modelClass) ? $modelClass : null;
    }

    protected function resolveDocumentCreatorId(Model $document): ?int
    {
        $candidateKeys = ['createdBy', 'created_by', 'crBy', 'createdByUserId'];

        foreach ($candidateKeys as $key) {
            $value = $document->getAttribute($key);

            if ($value !== null) {
                return (int) $value;
            }
        }

        return null;
    }
}
