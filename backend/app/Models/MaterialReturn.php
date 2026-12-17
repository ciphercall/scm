<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use App\Models\{Employee, Vehicle, FlockInfo};
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class MaterialReturn extends Model
{
    use SoftDeletes;
    protected $guarded = [];



protected $appends = ['allocationLabel'];

public function getAllocationLabelAttribute(): ?string
{
    $idFields = [
        'employee' => 'employeeId', 'vehicle' => 'vehicleId', 'flock' => 'flockId',
        'project' => 'projectId',   'department' => 'departmentId',
    ];

    $holders = [];
    $add = function (string $type, $id) use (&$holders) {
        if ($id === null || $id === '') return;
        $holders[$type][(string) $id] = (int) $id;
    };

    foreach ($this->items as $item) {
        $issue = $item->issueItem?->issue;
        $type  = strtolower((string) ($issue?->issueType ?? ''));
        if ($issue && isset($idFields[$type])) {
            $add($type, $issue->{$idFields[$type]} ?? $issue->issueTypeId);
        }
    }

    if (!$holders) {
        foreach ($idFields as $type => $col) $add($type, $this->{$col});
    }

    $parts = [];

    foreach (['employee', 'vehicle', 'flock', 'project', 'department'] as $type) {
        $ids = array_values($holders[$type] ?? []);
        if (!$ids) continue;

        $names = match ($type) {
            'employee' => Employee::whereIn('id', $ids)->get()->map(function ($e) {
                $name = trim("{$e->first_name} {$e->last_name}");
                return $name . ($e->emp_id ? " ({$e->emp_id})" : '');
            })->all(),

            'vehicle' => Vehicle::whereIn('externalTransportId', $ids)->get()
                ->unique('externalTransportId')
                ->map(fn ($v) => $v->regNo ?? $v->registrationNo ?? $v->vehicleNo ?? $v->name ?? null)
                ->all(),

            'flock' => DB::table('flock_info')
                ->whereIn('id', $ids)
                ->get()
                ->map(fn ($f) => $f->flock_name ?? $f->flockName ?? $f->name ?? $f->flock_no ?? $f->flockNo ?? null)
                ->all(),

            'project'    => Project::whereIn('id', $ids)->pluck('projectName')->all(),
            'department' => Department::whereIn('id', $ids)->pluck('name')->all(),
        };

        $names = array_values(array_filter($names));
        if ($names) {
            $parts[] = ucfirst($type) . ': ' . implode(', ', $names);
        }
    }

    return $parts ? implode(' | ', $parts) : null;
}


    // Relationships
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function originalIssue() { return $this->belongsTo(MaterialIssue::class, 'issueId'); }

    /**
     * Every issue this return was built from (multi-issue returns).
     * `issueId`/`originalIssue` still points at the primary one — this
     * relationship is the full set, kept in sync by MaterialReturnService.
     */
    public function issues()
    {
        return $this->belongsToMany(MaterialIssue::class, 'material_return_issues', 'materialReturnId', 'issueId')
            ->withTimestamps();
    }

    public function department() { return $this->belongsTo(Department::class, 'departmentId'); }
    public function project() { return $this->belongsTo(Project::class, 'projectId'); }
    public function items() { return $this->hasMany(MaterialReturnItem::class, 'returnId'); }
    public function returnedBy() { return $this->belongsTo(User::class, 'returnedBy'); }
    public function returner() { return $this->returnedBy(); }
    public function inspectedByUser() { return $this->belongsTo(User::class, 'inspectedBy'); }
    public function acceptedByUser() { return $this->belongsTo(User::class, 'acceptedBy'); }
    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }

    public function flock()
    {
        return $this->belongsTo(FlockInfo::class, 'flockId');
    }

    public function vehicle()
    {
        return $this->belongsTo(Vehicle::class, 'vehicleId', 'externalTransportId');
    }

    public function employee()
    {
        return $this->belongsTo(Employee::class, 'employeeId');
    }

    // Methods
       
    public function submit() { return $this->update(['status' => 'pending_inspection']); }

    public function canInspect() { return $this->status === 'pending_inspection'; }

    public function inspect($userId, array $inspectionResults) {
        if (!$this->canInspect()) return false;
        return DB::transaction(function () use ($userId, $inspectionResults) {
            foreach ($inspectionResults as $res) {
                $item = $this->items()->find($res['id']);
                if ($item) $item->inspect($res['acceptedQty'], $res['rejectedQty'], $res['condition']);
            }
            return $this->update(['status' => 'inspected', 'inspectedBy' => $userId, 'inspectedAt' => now()]);
        });
    }

    public function canAccept() { return $this->status === 'inspected'; }

    public function accept($userId) {
        if (!$this->canAccept()) return false;
        return DB::transaction(function () use ($userId) {
            $this->restockItems();
            return $this->update(['status' => 'accepted', 'acceptedBy' => $userId, 'acceptedAt' => now()]);
        });
    }

    public function reject($userId) {
        return $this->update(['status' => 'rejected']);
    }

    public function restockItems() {
        foreach ($this->items as $item) { $item->restock(); }
    }

    public function complete() { return $this->update(['status' => 'completed']); }

    public function cancel() { return $this->update(['status' => 'cancelled']); }
}
