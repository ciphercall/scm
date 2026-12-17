<?php


namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection as SupportCollection;
use App\Traits\HasWorkflowApproval;
use App\Models\User;

class PurchaseRequisition extends Model
{
    use SoftDeletes, HasWorkflowApproval;

    protected $fillable = [
        'prNo',
        'companyId',
        'sectorId',
        'departmentId',
        'projectId',
        'prType',
        'priority',
        'prDate',
        'requiredDate',
        'validUntil',
        'totalAmount',
        'taxAmount',
        'grandTotal',
        'currency',
        'title',
        'justification',
        'termsConditions',
        'attachments',
        'note',
        'status',
        'rejectionReason',
        'isFromRequests',
        'isFromRecheck',
        'linkedRequestsCount',
        'productRequestReferences',
        'orderedPercentage',
        'procurementProgressPercentage',
        'submittedBy',
        'submittedAt',
        'approvedBy',
        'approvedAt',
        'rejectedBy',
        'rejectedAt',
        'closedAt',
        'createdBy',
        'updatedBy',
    ];

    protected $casts = [
        'attachments' => 'array',
        'productRequestReferences' => 'array',
        'isFromRequests' => 'boolean',
        'isFromRecheck' => 'boolean',
        'orderedPercentage' => 'decimal:2',
        'procurementProgressPercentage' => 'decimal:2',
        'prDate' => \App\Casts\DateOnlyCast::class,
        'requiredDate' => \App\Casts\DateOnlyCast::class,
    ];

   
    //  Relationships
   

    public function company()        { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector()         { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function department()     { return $this->belongsTo(Department::class, 'departmentId'); }
    public function project()        { return $this->belongsTo(Project::class, 'projectId'); }

    public function items()
    {
        return $this->hasMany(PurchaseRequisitionItem::class, 'prId');
    }

    public function approvals()
    {
        return $this->hasMany(PrApproval::class, 'prId');
    }

    public function productRequests()
    {
        return $this->belongsToMany(
            ProductRequest::class,
            'requisition_requests',
            'prId',
            'requestId'
        );
    }

    public function rfqs()
    {
        return $this->hasMany(Rfq::class, 'prId');
    }

    public function purchaseOrders()
    {
        return $this->hasMany(PurchaseOrder::class, 'prId');
    }

    public function creator()
    {
        
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter()
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function approver()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

   
    //  Scopes
   

    public function scopeDraft(Builder $q)     { return $q->where('status', 'draft'); }
    public function scopeSubmitted(Builder $q) { return $q->where('status', 'submitted'); }
    public function scopeApproved(Builder $q)  { return $q->where('status', 'approved'); }

    public function scopeByStatus(Builder $q, string $status)
    {
        return $q->where('status', $status);
    }

    public function scopeByCompany(Builder $q, int $companyId)
    {
        return $q->where('companyId', $companyId);
    }

    public function scopeReadyForRfq(Builder $q)
    {
        return $q->where('status', 'approved')
                 ->whereDoesntHave('rfqs');
    }

    public function scopePendingOrders(Builder $q)
    {
        return $q->whereHas('items', fn ($i) =>
            $i->whereColumn('orderedQty', '<', 'quantity')
        );
    }

     public function getDocumentType(): string
    {
        return 'PURCHASE_REQUISITION';
    }

    public function getDocumentNumber(): string
    {
        return $this->prNo;
    }
   
    //  Business Methods
   

    public function generatePrNo(): string
    {
        $prefix = 'PR-' . $this->company->code . '-' . now()->format('Ym');

        $last = self::where('prNo', 'like', "$prefix%")
            ->orderByDesc('id')
            ->value('prNo');

        $next = $last ? ((int) substr($last, -4)) + 1 : 1;

        return $prefix . '-' . str_pad($next, 4, '0', STR_PAD_LEFT);
    }

    public function calculateTotals(): void
    {
        $totals = $this->items()->selectRaw('
            SUM(amount) as amount,
            SUM(taxAmount) as tax,
            SUM(totalAmount) as total
        ')->first();

        $this->update([
            'totalAmount' => $totals->amount ?? 0,
            'taxAmount'   => $totals->tax ?? 0,
            'grandTotal'  => $totals->total ?? 0,
        ]);
    }

    public function submit(): void
    {
        abort_unless($this->canSubmit(), 403);

        $this->update([
            'status'      => 'submitted',
            'submittedBy' => Auth::id(),
            'submittedAt' => now(),
        ]);
    }

    public function approve(): void
    {
        $this->update([
            'status'     => 'approved',
            'approvedBy' => Auth::id(),
            'approvedAt' => now(),
        ]);
    }

    public function reject(string $reason): void
    {
        $this->update([
            'status' => 'rejected',
            'rejectionReason' => $reason,
            'rejectedBy' => Auth::id(),
            'rejectedAt' => now(),
        ]);
    }

    public function cancel(): void
    {
        $this->update(['status' => 'cancelled']);
    }

    public function close(): void
    {
        $this->update(['status' => 'closed', 'closedAt' => now()]);
    }

    public function canEdit(): bool
    {
        return in_array($this->status, ['draft','submitted', 'transfer', 'rejected'], true);
    }

    public function canSubmit(): bool
    {
        return in_array($this->status, ['draft', 'transfer'], true) && $this->items()->exists();
    }

    // public function canApprove(?int $userId = null): bool
    // {
    //     if ($this->status !== 'submitted') {
    //         return false;
    //     }

    //     $nextApproval = $this->approvals()
    //         ->where('status', 'pending')
    //         ->orderBy('stepOrder')
    //         ->first();

    //     if (! $nextApproval) {
    //         return false;
    //     }

    //     if ($userId === null) {
    //         return true;
    //     }

    //     if ((int) $nextApproval->assignedToUserId === $userId) {
    //         return true;
    //     }

    //     $user = User::query()->find($userId);

    //     return (bool) ($user?->isSuperAdmin || $user?->isAdmin);
    // }

    public function canApprove(?int $userId = null): bool
{
    if ($this->status !== 'submitted') {
        return false;
    }

    $nextApproval = $this->approvals()
        ->where('status', 'pending')
        ->orderBy('stepOrder')
        ->first();

    if (! $nextApproval) {
        return false;
    }

    if ($userId === null) {
        return true;
    }

    if ((int) $nextApproval->assignedToUserId === $userId) {
        return true;
    }

    $user = User::query()->find($userId);

    if (! $user) {
        return false;
    }

    return (bool) (
        $user->isSuperAdmin
        || $user->isAdmin
        || $user->hasRolePermission('purchase_requisition.approve') 
    );
}

    public static function createFromRequests(array $requestIds): self
    {
        return DB::transaction(fn () =>
            app(\App\Services\PurchaseRequisitionService::class)
                ->createFromRequests($requestIds, [])
        );
    }

    public function getOrderedPercentage(): float
    {
        return (float) $this->orderedPercentage;
    }

    public function updateOrderedQuantities(): void
    {
        $this->items->each->updateOrderedQty();
        $this->refresh();
    }

    public function updatePriority($priority)
{
   
    $this->priority = $priority;
    return $this->save();
}

    /**
     * Enrich productRequestReferences for API responses: planner rows use requestId + sectorId;
     * legacy rows may still include productId / qty (batch lookup; safe for index lists).
     *
     * @param  iterable<int, self>  $purchaseRequisitions
     */
    public static function enrichProductRequestReferencesFor(iterable $purchaseRequisitions): void
    {
        $models = SupportCollection::wrap($purchaseRequisitions)->filter();

        foreach ($models as $model) {
            $refs = is_array($model->productRequestReferences)
                ? $model->productRequestReferences
                : [];

            if ($model->relationLoaded('productRequests')) {
                $seenRequestIds = collect($refs)
                    ->map(function ($ref) {
                        if (! is_array($ref)) {
                            return 0;
                        }

                        $rid = $ref['requestId'] ?? $ref['request_id'] ?? null;

                        return $rid !== null && $rid !== '' ? (int) $rid : 0;
                    })
                    ->filter()
                    ->flip();

                foreach ($model->productRequests as $productRequest) {
                    $rid = (int) $productRequest->id;
                    if ($seenRequestIds->has($rid)) {
                        continue;
                    }
                    $refs[] = [
                        'requestId' => $rid,
                        'requestNo' => $productRequest->requestNo,
                    ];
                    $seenRequestIds->put($rid, true);
                }
            }

            $model->setAttribute('productRequestReferences', $refs);
        }

        $sectorIds = collect();
        $productIds = collect();
        $requestIds = collect();

        foreach ($models as $model) {
            foreach ($model->productRequestReferences ?? [] as $ref) {
                if (! is_array($ref)) {
                    continue;
                }
                if (isset($ref['sectorId']) && $ref['sectorId'] !== '' && $ref['sectorId'] !== null) {
                    $sectorIds->push((int) $ref['sectorId']);
                }
                if (isset($ref['productId']) && $ref['productId'] !== '' && $ref['productId'] !== null) {
                    $productIds->push((int) $ref['productId']);
                }
                $rid = $ref['requestId'] ?? $ref['request_id'] ?? null;
                if ($rid !== null && $rid !== '') {
                    $requestIds->push((int) $rid);
                }
            }
        }

        $sectorIds = $sectorIds->unique()->values()->all();
        $productIds = $productIds->unique()->values()->all();
        $requestIds = $requestIds->unique()->values()->all();

        $sectors = $sectorIds === []
            ? collect()
            : Sector::query()
                ->whereIn('id', $sectorIds)
                ->get(['id', 'name', 'salesPointName'])
                ->keyBy('id');

        $products = $productIds === []
            ? collect()
            : Product::query()
                ->whereIn('id', $productIds)
                ->get(['id', 'productId', 'productName'])
                ->keyBy('id');

        $requests = $requestIds === []
            ? collect()
            : ProductRequest::query()
                ->with('sector:id,name,salesPointName')
                ->whereIn('id', $requestIds)
                ->get(['id', 'requestNo', 'sectorId'])
                ->keyBy('id');

                $recheckIds = collect();
                foreach ($models as $model) {
                    foreach ($model->productRequestReferences ?? [] as $ref) {
                        if (is_array($ref) && ! empty($ref['recheckId'])) {
                            $recheckIds->push((int) $ref['recheckId']);
                        }
                    }
                }
                $rechecks = $recheckIds->isEmpty()
                    ? collect()
                    : \App\Models\QuarantineEntry::query()
                        ->with('sector:id,name,salesPointName')
                        ->whereIn('id', $recheckIds->unique()->all())
                        ->get(['id', 'entryNo', 'sectorId'])->keyBy('id');

        foreach ($models as $model) {
            $refs = $model->productRequestReferences;
            if (! is_array($refs) || $refs === []) {
                continue;
            }

            $enriched = collect($refs)->map(function ($ref) use ($sectors, $products, $requests,$rechecks) {

            if (is_array($ref) && ! empty($ref['recheckId'])) {
                $rc = $rechecks->get((int) $ref['recheckId']);
                $sec = $sectors->get((int) ($ref['sectorId'] ?? 0)) ?? $rc?->sector;
                return array_merge($ref, [
                    'type'       => 'recheck',
                    'recheckNo'  => $rc?->entryNo ?? ($ref['recheckNo'] ?? null),
                    'sectorName' => $sec ? ($sec->name ?: $sec->salesPointName) : null,
                    'productName'=> ($products->get((int) ($ref['productId'] ?? 0)))?->productName,
                ]);
            }
                if (! is_array($ref)) {
                    return $ref;
                }

                $sid = isset($ref['sectorId']) && $ref['sectorId'] !== '' && $ref['sectorId'] !== null
                    ? (int) $ref['sectorId']
                    : null;
                $pid = isset($ref['productId']) && $ref['productId'] !== '' && $ref['productId'] !== null
                    ? (int) $ref['productId']
                    : null;
                $rid = isset($ref['requestId']) && $ref['requestId'] !== '' && $ref['requestId'] !== null
                    ? (int) $ref['requestId']
                    : (isset($ref['request_id']) && $ref['request_id'] !== '' && $ref['request_id'] !== null
                        ? (int) $ref['request_id']
                        : null);

                $sector = $sid !== null ? $sectors->get($sid) : null;
                $product = $pid !== null ? $products->get($pid) : null;
                $request = $rid !== null ? $requests->get($rid) : null;

                $sectorLabel = $sector
                    ? (string) (($sector->name ?: null) ?: ($sector->salesPointName ?: ''))
                    : null;

                $requestSector = $request?->sector;
                $requestSectorLabel = $requestSector
                    ? (string) (($requestSector->name ?: null) ?: ($requestSector->salesPointName ?: ''))
                    : null;

                $merged = array_merge($ref, [
                    'sectorName' => $sectorLabel !== '' ? $sectorLabel : null,
                    'productName' => $product?->productName,
                ]);

                if ($request) {
                    $merged['requestNo'] = $request->requestNo;
                    if (($merged['sectorName'] ?? null) === null && $requestSectorLabel !== '' && $requestSectorLabel !== null) {
                        $merged['sectorName'] = $requestSectorLabel;
                    }
                }

                return $merged;
            })->values()->all();

            $model->setAttribute('productRequestReferences', $enriched);
        }
    }
}
