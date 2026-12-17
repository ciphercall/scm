<?php

namespace App\Services;

use App\Models\DepartmentUser;
use App\Models\ProductRequest;
use App\Models\Sector;
use App\Models\User;
use App\Models\UserManagesSectors;
use App\Models\Workflow;
use App\Models\WorkflowStep;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

class ProductRequestService
{
    /**
     * Create a new Product Request with items
     */
    // public function create(array $data): ProductRequest
    // {
    //     return DB::transaction(function () use ($data) {
    //         $items = $data['items'] ?? [];
    //         unset($data['items']);

    //         $request = ProductRequest::create($data);

    //         foreach ($items as $item) {
    //             $request->items()->create($item);
    //         }

    //         $this->updateTotalAmount($request);

    //         return $request;
    //     });
    // }

    public function create(array $data): ProductRequest
    {
        return DB::transaction(function () use ($data) {
            $items = $data['items'] ?? [];
            unset($data['items']);

            $request = ProductRequest::create($data);

            foreach ($items as $item) {
                $item['withSample'] = filter_var(
                    $item['withSample'] ?? false,
                    FILTER_VALIDATE_BOOLEAN
                );

                $request->items()->create($item);
            }

            $this->updateTotalAmount($request);

            return $request;
        });
    }

    /**
     * Submit a draft request
     */
    public function submit(ProductRequest $request): ProductRequest
    {
        if (! $request->canSubmit()) {
            throw new \Exception('Request cannot be submitted');
        }

        DB::transaction(function () use ($request) {
            $request->submit(auth()->id());
            $this->createApprovalSteps($request);
            $request->update([
    'status' => 'pending_sector_approval', // use first stage always
]);
        });

        // event(new \App\Events\ProductRequestSubmitted($request));

        return $request->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    }


//     public function sectorApprove(ProductRequest $request, int $userId, ?string $comments = null): ProductRequest
// {
//     return DB::transaction(function () use ($request, $userId, $comments) {

//         $approval = $request->approvals()
//             ->where('status', 'submitted')
//             ->where('stepName', 'like', '%sector%')
//             ->orderBy('stepOrder')
//             ->first();

//         if (! $approval) {
//             throw new \Exception('No sector approval step found');
//         }

//         if ((int) $approval->assignedToUserId !== $userId) {
//             throw new \Exception('Unauthorized sector approval');
//         }

//         $approval->update([
//             'status' => 'approved',
//             'actedByUserId' => $userId,
//             'actedAt' => now(),
//             'comments' => $comments,
//         ]);

//         $hasMore = $request->approvals()
//             ->where('status', 'submitted')
//             ->where('stepName', 'like', '%sector%')
//             ->exists();

//         $request->update([
//             'status' => $hasMore
//                 ? 'pending_sector_approval'
//                 : 'pending_procurement_approval',
//         ]);

//         return $request->fresh(['approvals.assignedTo', 'approvals.actedBy']);
//     });
// }


public function sectorApprove(ProductRequest $request, int $userId, ?string $comments = null): ProductRequest
{
    return DB::transaction(function () use ($request, $userId, $comments) {

        $approval = $request->approvals()
            ->where('status', 'pending') // Fixed from 'submitted'
            ->orderBy('stepOrder')
            ->first();

        if (! $approval) {
            throw new \Exception('No pending approval step found');
        }

        if ((int) $approval->assignedToUserId !== $userId) {
            throw new \Exception('Unauthorized sector approval');
        }

        $approval->update([
            'status' => 'approved',
            'actedByUserId' => $userId,
            'actedAt' => now(),
            'comments' => $comments,
        ]);

        $hasMore = $request->approvals()
            ->where('status', 'pending')
            ->exists();

        $request->update([
            'status' => $hasMore
                ? 'pending_sector_approval'
                : 'pending_procurement_approval',
        ]);

        return $request->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    });
}
    /**
     * Approve the next pending approval step
     */
    // public function approve(ProductRequest $request, int $userId, ?string $comments = null): ProductRequest
    // {
    //     $nextApproval = $request->approvals()
    //         ->where('status', 'pending')
    //         ->orderBy('stepOrder')
    //         ->first();

    //     if (! $nextApproval) {
    //         throw new \Exception('No pending approval step found');
    //     }

    //     if (! $request->canApprove($userId)) {
    //         throw new \Exception('You are not allowed to approve this request');
    //     }

    //     $nextApproval->update([
    //         'status' => 'approved',
    //         'actedByUserId' => $userId,
    //         'actedAt' => now(),
    //         'comments' => $comments,
    //     ]);

    //     if (! $request->approvals()->where('status', 'pending')->exists()) {
    //         $request->update([
    //             'status' => 'approved',
    //             'approvedBy' => $userId,
    //             'approvedAt' => now(),
    //         ]);
    //     } else {
    //         $this->syncRequestStatusFromPendingApproval($request);
    //     }

    //     return $request->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    // }

    public function approve(ProductRequest $request, int $userId, ?string $comments = null): ProductRequest
{
    $nextApproval = $request->approvals()
        ->where('status', 'pending')
        ->orderBy('stepOrder')
        ->first();

    if (! $nextApproval) {
        throw new \Exception('No pending approval step found');
    }

    if (! $request->canApprove($userId)) {
        throw new \Exception('You are not allowed to approve this request');
    }

    // Approve current step
    $nextApproval->update([
        'status' => 'approved',
        'actedByUserId' => $userId,
        'actedAt' => now(),
        'comments' => $comments,
    ]);

    // Check if more steps exist
    $hasMore = $request->approvals()
        ->where('status', 'pending')
        ->exists();

    if (! $hasMore) {
        // FINAL APPROVAL
        $request->update([
            'status' => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now(),
        ]);

        $request->loadMissing('items');

       foreach ($request->items as $item) {
    // Skip items that are not in the allowed statuses
    if (!in_array($item->status, ['approved', 'partial_transfer', 'partial_purchase', 'transfer'])) {
        continue;
    }

    $approved = (float) ($item->approvedQty ?? $item->requestedQty ?? 0);
    $issued = (float) ($item->issuedQty ?? 0);

    $item->forceFill([
        'pendingQty' => max(0, $approved - $issued),
    ])->save();
}
    } else {
        // STILL UNDER APPROVAL (but keep same DB status!)
        $request->update([
            'status' => 'pending_sector_approval', // always same
        ]);
    }

    return $request->fresh(['approvals.assignedTo', 'approvals.actedBy']);
}

    /**
     * Reject the request at the next pending approval step
     */
    public function reject(ProductRequest $request, int $userId, string $reason): ProductRequest
    {
        $nextApproval = $request->approvals()
            ->where('status', 'pending')
            ->orderBy('stepOrder')
            ->first();

        if (! $nextApproval) {
            throw new \Exception('No pending approval step found');
        }

        if (! $request->canApprove($userId)) {
            throw new \Exception('You are not allowed to reject this request');
        }

        $nextApproval->update([
            'status' => 'rejected',
            'actedByUserId' => $userId,
            'actedAt' => now(),
            'comments' => $reason,
        ]);

        $request->update([
            'status' => 'rejected',
            'rejectedBy' => $userId,
            'rejectedAt' => now(),
            'rejectionReason' => $reason,
        ]);

        $request->approvals()
            ->where('status', 'pending')
            ->where('id', '!=', $nextApproval->id)
            ->update(['status' => 'skipped']);

        return $request;
    }

    /**
     * Generate a globally unique request number.
     */
   public function generateRequestNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "PRE-{$year}{$month}";

            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $latestRequest = ProductRequest::withTrashed()
                ->whereRaw("\"requestNo\" LIKE ?", ["{$prefix}%"])
                ->whereRaw("SUBSTRING(\"requestNo\" FROM ?::int) ~ '^[0-9]+$'", [$prefixLen + 1])
                ->orderByRaw("CAST(SUBSTRING(\"requestNo\" FROM ?::int) AS BIGINT) DESC", [$prefixLen + 1])
                ->lockForUpdate()
                ->first();

            if ($latestRequest) {
                $lastNumber = (int) substr($latestRequest->requestNo, $prefixLen);
                $nextNumber = $lastNumber + 1;
            } else {
                $nextNumber = 1;
            }

            return $prefix . str_pad($nextNumber, 5, '0', STR_PAD_LEFT);
        });
    }
    /**
     * Update totalAmount based on items
     */
    public function updateTotalAmount(ProductRequest $productRequest): void
    {
        // Re-save each item so the model boot computes estimatedAmount
        foreach ($productRequest->items as $item) {
            if ($item->isDirty() || (float) $item->estimatedAmount === 0.0) {
                $item->save();
            }
        }

        $productRequest->refresh();
        $totalAmount = $productRequest->items->sum('estimatedAmount');

        $productRequest->update([
            'totalAmount' => $totalAmount,
            'budgetExceeded' => $productRequest->budgetLimit
                ? $totalAmount > $productRequest->budgetLimit
                : false,
        ]);
    }


    //  public function transfer(ProductRequest $request): ProductRequest
    // {
    //     if (! in_array($request->status, ['approved'], true)) {
    //         throw new \Exception('Cannot update  this request status to transfer');
    //     }

    //     $request->update(['status' => 'transfer']);

    //     return $request;
    // }


    public function transfer(ProductRequest $request): ProductRequest
{
    if (! in_array($request->status, ['approved'], true)) {
        throw new \Exception('Cannot update this request status to transfer');
    }

    return DB::transaction(function () use ($request) {
        $request->update(['status' => 'transfer']);

        $request->items()
            ->whereIn('status', ['approved', 'pending'])
            ->update(['status' => 'transfer']);

        return $request->fresh('items');
    });
}

    /**
     * Cancel the request
     */
    // public function cancel(ProductRequest $request): ProductRequest
    // {
    //     if (! in_array($request->status, ['draft', 'submitted', 'pending_sector_approval', 'pending_procurement_approval', 'pending_finance_approval','approved'], true)) {
    //         throw new \Exception('Cannot cancel this request');
    //     }

    //     $request->update(['status' => 'cancelled']);

    //     return $request;
    // }


// public function cancel(ProductRequest $request, ?int $userId = null, ?string $reason = null): ProductRequest
// {
//     $allowedStatuses = [
//         'draft',
//         'submitted',
//         'pending_sector_approval',
//         'pending_procurement_approval',
//         'pending_finance_approval',
//         'approved',
//         'transfer', 
//     ];

//     if (! in_array($request->status, $allowedStatuses, true)) {
//         throw new \Exception('Cannot cancel this request');
//     }

//     $request->update([
//         'status' => 'cancelled',
//         'rejectionReason' => $reason,
//     ]);

//     return $request;
// }


public function cancel(ProductRequest $request, ?int $userId = null, ?string $reason = null): ProductRequest
{
    $allowedStatuses = [
        'draft',
        'submitted',
        'pending_sector_approval',
        'pending_procurement_approval',
        'pending_finance_approval',
        'approved',
        'transfer',
    ];

    if (! in_array($request->status, $allowedStatuses, true)) {
        throw new \Exception('Cannot cancel this request');
    }

    return DB::transaction(function () use ($request, $reason) {
        $request->update([
            'status' => 'cancelled',
            'rejectionReason' => $reason,
        ]);

        $request->items()
            ->whereNotIn('status', ['cancelled', 'issued', 'received'])
            ->update(['status' => 'cancelled']);

        return $request->fresh('items');
    });
}

    /**
     * Get pending approvals for a user
     */
    public function getPendingApprovalsForUser($user): Collection
{
    if (! $user) {
        return collect();
    }

    // 1. Check if user is an admin OR has the approval permission
    $canApproveAny = $user->isSuperAdmin 
    || $user->isAdmin 
    || $user->hasRolePermission('product_request.approve'); // or $user->can('product_request.approve') depending on your RBAC setup

    if ($canApproveAny) {
        return ProductRequest::whereHas('approvals', function ($q) {
            $q->where('status', 'pending');
        })->get();
    }

    // 2. Otherwise, fall back to explicitly assigned approvals
    return ProductRequest::whereHas('approvals', function ($q) use ($user) {
        $q->where('assignedToUserId', $user->id)
            ->where('status', 'pending');
    })->get();
}

    // protected function createApprovalSteps(ProductRequest $request): void
    // {
    //     $request->approvals()->delete();

    //     $workflow = Workflow::getApplicableWorkflow('product_request', $request->companyId);

    //     if (! $workflow) {
    //         $this->createFallbackApprovalStep($request);

    //         return;
    //     }

    //     $steps = $workflow->steps()
    //         ->where('isActive', true)
    //         ->get()
    //         ->filter(function (WorkflowStep $step) use ($request) {
    //             if ($step->amountThreshold !== null && (float) $request->totalAmount < (float) $step->amountThreshold) {
    //                 return false;
    //             }

    //             if ($step->amountCeiling !== null && (float) $request->totalAmount > (float) $step->amountCeiling) {
    //                 return false;
    //             }

    //             return true;
    //         })
    //         ->values();

    //     if ($steps->isEmpty()) {
    //         $this->createFallbackApprovalStep($request);

    //         return;
    //     }

    //     foreach ($steps as $step) {
    //         $assignedUserId = $this->resolveApproverUserId($step);

    //         if (! $assignedUserId) {
    //             throw new \Exception("Unable to resolve approver for workflow step: {$step->stepName}");
    //         }

    //         $request->approvals()->create([
    //             'stepOrder' => $step->stepOrder,
    //             'stepName' => $step->stepName,
    //             'assignedToUserId' => $assignedUserId,
    //             'status' => 'pending',
    //             'assignedAt' => now(),
    //         ]);
    //     }
    // }

    protected function createApprovalSteps(ProductRequest $request): void
{
    $request->approvals()->delete();

    $approverId = User::query()
        ->where(function ($q) {
            $q->where('isSuperAdmin', true)
              ->orWhere('isAdmin', true);
        })
        ->orderBy('id')
        ->value('id');

    if (!$approverId) {
        throw new \Exception('No approver found');
    }

    $request->approvals()->create([
        'stepOrder' => 1,
        'stepName' => 'Initial Review',
        'assignedToUserId' => $approverId,
        'status' => 'pending',
        'assignedAt' => now(),
    ]);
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

    protected function createFallbackApprovalStep(ProductRequest $request): void
    {
        $submittedBy = (int) ($request->submittedBy ?? auth()->id());

        $fallbackApproverId = User::query()
            ->where(function ($query) {
                $query->where('isSuperAdmin', true)
                    ->orWhere('isAdmin', true);
            })
            ->where('id', '!=', $submittedBy)
            ->orderBy('id')
            ->value('id');

        if (! $fallbackApproverId) {
            $fallbackApproverId = User::query()
                ->where(function ($query) {
                    $query->where('isSuperAdmin', true)
                        ->orWhere('isAdmin', true);
                })
                ->orderBy('id')
                ->value('id');
        }

        if (! $fallbackApproverId) {
            throw new \Exception('Unable to resolve a fallback approver for this product request');
        }

        $request->approvals()->create([
            'stepOrder' => 1,
            'stepName' => 'Administrative Approval',
            'assignedToUserId' => $fallbackApproverId,
            'status' => 'pending',
            'assignedAt' => now(),
            'comments' => 'Fallback approval step created because no product request workflow is configured.',
        ]);
    }

    /**
     * Map workflow step name to product_requests.status while approvals are in progress.
     */
    protected function mapAggregateStatusFromStepName(?string $stepName): string
    {
        $name = strtolower((string) $stepName);

        if (str_contains($name, 'sector')) {
            return 'pending_sector_approval';
        }

        if (str_contains($name, 'procurement')) {
            return 'pending_procurement_approval';
        }

        if (str_contains($name, 'finance')) {
            return 'pending_finance_approval';
        }

        return 'pending_procurement_approval';
    }

   

    /**
     * Set aggregate request status from the next pending approval step (ordered by stepOrder).
     */
    protected function syncRequestStatusFromPendingApproval(ProductRequest $request): void
    {
        $next = $request->approvals()
            ->where('status', 'pending')
            ->orderBy('stepOrder')
            ->first();

        if (! $next) {
            return;
        }

        $request->update([
            'status' => $this->mapAggregateStatusFromStepName($next->stepName),
        ]);
    }
}