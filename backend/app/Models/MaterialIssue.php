<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class MaterialIssue extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];

   protected $casts = [
    'requestIds' => 'array',
    'quarantineEntryIds' => 'array',
    'problemType' => 'array',
    'reversedAt' => 'datetime',
];

    // Relationships
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function department() { return $this->belongsTo(Department::class, 'departmentId'); }
    public function project() { return $this->belongsTo(Project::class, 'projectId'); }
    public function flock()
    {
        return $this->belongsTo(FlockInfo::class, 'flockId');
    }

    public function vehicle()
    {
        return $this->belongsTo(
            Vehicle::class,
            'vehicleId',           
            'externalTransportId'  
        );
    }
     public function employee()
    {
        return $this->belongsTo(Employee::class, 'employeeId');
    }
    // requestId was replaced by requestIds (json array of product_requests.id)
    // since one issue can now be created from multiple product requests.
    // Not a real Eloquent relation (no FK to hang a belongsTo/hasMany off of),
    // so it's a plain query helper instead — call ->load logic manually
    // where needed rather than via ->with('productRequests').
    public function productRequests()
    {
        return ProductRequest::whereIn('id', $this->requestIds ?? []);
    }

    public function quarantine()
    {
        return QuarantineEntry::whereIn('id', $this->quarantineEntryIds ?? []);
    }
    public function workOrder() { return $this->belongsTo(WorkOrder::class, 'workOrderId'); }
    public function items() { return $this->hasMany(MaterialIssueItem::class, 'issueId'); }
    public function returns() { return $this->hasMany(MaterialReturn::class, 'issueId'); }
    public function requester() { return $this->belongsTo(User::class, 'requestedBy'); }
  public function approver()
{
    return $this->belongsTo(User::class, 'approvedBy', 'id');
}

public function issuer()
{
    return $this->belongsTo(User::class, 'issuedBy', 'id');
}

public function creator()
{
    return $this->belongsTo(User::class, 'createdBy', 'id');
}

    // Methods
public static function generateIssueNo(int $id): string
{
    return 'MI-' . now()->format('ym') . $id;
}
    public function submit() { return $this->update(['status' => 'pending_approval']); }

    public function canApprove() { return $this->status === 'pending_approval'; }

    public function approve($userId) {
        if (!$this->canApprove()) return false;
        return DB::transaction(function () use ($userId) {
            foreach ($this->items as $item) { $item->approve($item->requestedQty); }
            return $this->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);
        });
    }

    public function canIssue() { return in_array($this->status, ['approved', 'partially_issued']); }

    public function issue($userId, array $issueData) {
        if (!$this->canIssue()) return false;
        return DB::transaction(function () use ($userId, $issueData) {
            foreach ($issueData as $data) {
                $item = $this->items()->find($data['id']);
                if ($item) $item->issue($data['qty']);
            }
            $status = ($this->getOutstandingQty() <= 0) ? 'issued' : 'partially_issued';
            return $this->update(['status' => $status, 'issuedBy' => $userId, 'issuedAt' => now()]);
        });
    }

    // public function complete() { return $this->update(['status' => 'completed']); }

    public function complete(MaterialIssue $issue)
{
    // Refresh the model instance to ensure you have the actual database values
    $issue->refresh(); 

    // Now check your statuses (e.g., expecting 'issued' or 'partially_issued')
    $this->ensureStatus($issue, ['issued', 'partially_issued'], 'Cannot complete this issue.');

    // Proceed with your completion logic
    return DB::transaction(function () use ($issue) {
        return $issue->update(['status' => 'completed']);
    });
}

    public function cancel() { return $this->update(['status' => 'cancelled']); }

    public function canReverse(): bool
    {
        return in_array(strtolower($this->status), ['issued', 'partially_issued', 'completed'], true);
    }

    public function reverser()
    {
        return $this->belongsTo(User::class, 'reversedBy', 'id');
    }

    public function getOutstandingQty() {
        return $this->items->sum('approvedQty') - $this->items->sum('issuedQty');
    }

    public static function createFromRequest(ProductRequest $request) {
        return DB::transaction(function () use ($request) {
            $issue = self::create([]);
            foreach ($request->items as $reqItem) {
                $issue->items()->create([
                    'productId' => $reqItem->productId,
                    'requestedQty' => $reqItem->requestedQty,
                    'uom' => $reqItem->uom
                ]);
            }
            return $issue;
        });
    }
}