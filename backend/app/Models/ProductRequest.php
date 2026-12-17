<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Traits\HasWorkflowApproval; 
use App\Models\User;

class ProductRequest extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'requestNo','requestType','companyId','sectorId','toSectorId','departmentId',
        'costCenterId','projectId','sbuId','vehicleId','workOrderId',
        'priority','requiredDate','reason','justification',
        'totalAmount','budgetLimit','budgetExceeded',
        'status','attachments',
        'isLinkedToPr','isDirectIssue',
        'submittedBy','submittedAt',
        'approvedBy','approvedAt',
        'rejectedBy','rejectedAt',
        'rejectionReason',
        'createdBy','updatedBy'
    ];

    protected $casts = [
        'attachments' => 'array',
        'requiredDate' => \App\Casts\DateOnlyCast::class,
        'submittedAt' => 'datetime',
        'approvedAt' => 'datetime',
        'rejectedAt' => 'datetime',
        'budgetExceeded' => 'boolean',
        'vehicleId' => 'integer'
    ];

    // Relationships

    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function requisitions()
    {
        return $this->belongsToMany(
            PurchaseRequisition::class,
            'requisition_requests',
            'requestId',
            'prId'
        );
    }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function toSector() { return $this->belongsTo(Sector::class, 'toSectorId'); }
    public function workOrder() { return $this->belongsTo(WorkOrder::class, 'workOrderId'); } 
    
    public function department() { return $this->belongsTo(Department::class, 'departmentId'); }
    public function project() { return $this->belongsTo(Project::class, 'projectId'); }

    public function items() { return $this->hasMany(ProductRequestItem::class, 'requestId'); }
    public function approvals() { return $this->hasMany(RequestApproval::class, 'requestId')->orderBy('stepOrder'); }

    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }
    public function submitter() { return $this->belongsTo(User::class, 'submittedBy'); }
    public function approver() { return $this->belongsTo(User::class, 'approvedBy'); }
public function stockTransfers()
{
    return $this->hasMany(StockTransfer::class, 'requestId');
}
        // Scopes

    public function scopeDraft($q) { return $q->where('status','draft'); }
    public function scopeApproved($q) { return $q->where('status','approved'); }
    public function scopeUrgent($q) { return $q->where('priority','urgent'); }
    public function scopeByStatus($q,$status){ return $q->where('status',$status); }
    public function scopeBySector($q,$sectorId){ return $q->where('sectorId',$sectorId); }

    // Business Logic

    public function calculateTotal(): void
    {
        // Ensure every item has its estimatedAmount computed
        foreach ($this->items as $item) {
            $item->save();
        }

        $this->refresh();
        $this->totalAmount = $this->items()->sum('estimatedAmount');
        $this->budgetExceeded = $this->budgetLimit && $this->totalAmount > $this->budgetLimit;
        $this->save();
    }

    public function canEdit(): bool
    {
        return $this->status === 'draft';
    }

    public function canSubmit(): bool
    {
        return $this->status === 'draft' && $this->items()->exists();
    }

    public function submit(int $userId): void
    {
        $this->update([
            'status' => 'submitted',
            'submittedBy' => $userId,
            'submittedAt' => now()
        ]);
    }
//     public function canApprove(int $userId): bool
// {
//     $nextStep = $this->approvals()
//         ->where('status', 'pending')
//         ->orderBy('stepOrder')
//         ->first();

//     if (! $nextStep) {
//         return false;
//     }

//     if ((int) $nextStep->assignedToUserId === $userId) {
//         return true;
//     }

//     $user = User::query()->find($userId);

//     return (bool) ($user?->isSuperAdmin || $user?->isAdmin);
// }

public function canApprove($userId): bool
{
    // 1. Fetch the first pending approval step ordered by step sequence
    $pending = $this->approvals()
        ->where('status', 'pending')
        ->orderBy('stepOrder')
        ->first();

    // If there is no pending step (already fully approved or rejected), deny approval
    if (! $pending) {
        return false;
    }

    $user = User::find($userId);

    if (! $user) {
        return false;
    }

    // 2. Allow bypass for Super Admins, Admins, or Users with explicit permission
    if (
        (isset($user->isSuperAdmin) && $user->isSuperAdmin) || 
        (isset($user->isAdmin) && $user->isAdmin) ||
        (method_exists($user, 'hasRolePermission') && $user->hasRolePermission('product_request.approve'))
    ) {
        return true;
    }

    // 3. Allow approval if the authenticated user is explicitly assigned to this pending step
    return (int) $pending->assignedToUserId === (int) $userId;
}
public function getCurrentApprovalStep(): ?string
{
    $nextStep = $this->approvals()
        ->where('status', 'pending')
        ->orderBy('stepOrder')
        ->first();

    return $nextStep ? $nextStep->stepName : null;
}

public function updatePriority($priority)
{
   
    $this->priority = $priority;
    return $this->save();
}

}