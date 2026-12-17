<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\{MaterialIssue, MaterialIssueItem, ProductRequest, Sector,FlockInfo,MaterialReturnItem};
use App\Services\MaterialIssueService;
use App\Http\Resources\MaterialIssueResource;
use App\Http\Requests\{StoreMaterialIssueRequest, UpdateMaterialIssueRequest, StoreMaterialIssueItemRequest, ApproveIssueRequest, IssueMaterialRequest, RejectRequest, ReverseIssueRequest};
use App\Traits\SectorFilter;
use Illuminate\Http\Request;

class MaterialIssueController extends Controller
{
    use SectorFilter;

protected $service;

    // 2. Inject it in the constructor
    public function __construct(MaterialIssueService $service)
    {
        $this->service = $service;
    }

    private const ISSUE_COLUMNS = [
        'id', 'issueNo', 'companyId', 'sectorId', 'departmentId', 'projectId',
        'requestedBy', 'requestIds', 'workOrderId', 'issueDate', 'requiredDate',
        'issueTypeId', 'flockId', 'vehicleId','employeeId','problemType',
         'driverId', 'mechanicId', 'oddoMeter',
        'totalItems', 'totalQty', 'totalValue', 'issueType', 'purpose', 'remarks', 'status',
        'destinationCondition',
        'approvedBy', 'approvedAt', 'issuedBy', 'issuedAt',
        'reversedAt', 'reversedBy', 'reversalReason',
        'createdBy', 'created_at', 'updated_at', 'deleted_at',
    ];


    protected array $issueRelations = [
        'items.product',
        'items.usedStock',
        'items.unit',
        'company',
        'requester',
        'department',
        'sector',
        'project',
        'flock',
        'vehicle',
        'employee',
        'approver',
        'issuer',
        'reverser',
        'creator',
    ];


public function index(Request $request)
{
    $query = MaterialIssue::query()
        ->select(self::ISSUE_COLUMNS)
        ->with([
            'company:id,nameEn',
            'requester:id,name',
            'department:id,name',
            'sector:id,name',
            'flock:id,flockName',
            'vehicle:id,externalTransportId,vehicleNo',
            'employee:id,first_name,last_name,emp_id',
            'project:id,projectName',
            'approver:id,name',
            'issuer:id,name',
            'items.product',
            'items.unit', 
            'items.returnItems' => fn ($q) => $q
            ->select('id', 'returnId', 'issueItemId', 'returnedQty', 'acceptedQty', 'rejectedQty', 'remarks', 'inspectionRemarks', 'status')
            ->where('returnedQty', '>', 0),
            'items.returnItems.return:id,returnNo,returnDate,returnReason,remarks,status',
        ])
        ->withCount('items')
        ->withSum('items as requested_qty_total', 'requestedQty')
        ->withSum('items as approved_qty_total', 'approvedQty')
        ->withSum('items as issued_qty_total', 'issuedQty')
        ->withSum('items as returned_qty_total', 'returnedQty');

    if ($request->filled('status')) {
        $statuses = array_filter(array_map('trim', explode(',', (string) $request->input('status'))));
        if (count($statuses) === 1) {
            $query->where('status', $statuses[0]);
        } elseif (count($statuses) > 1) {
            $query->whereIn('status', $statuses);
        }
    }

    if ($request->filled('statuses')) {
        $statuses = is_array($request->input('statuses'))
            ? $request->input('statuses')
            : array_filter(array_map('trim', explode(',', (string) $request->input('statuses'))));
        if (!empty($statuses)) {
            $query->whereIn('status', $statuses);
        }
    }

    $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
    $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

    if ($request->filled('departmentId')) {
        $query->where('departmentId', $request->input('departmentId'));
    }

    if ($request->filled('issueType')) {
        $query->where('issueType', $request->input('issueType'));
    }

    if ($request->filled('issueTypeId')) {
        $query->where('issueTypeId', $request->input('issueTypeId'));
    }

    if ($request->filled('projectId')) {
        $query->where('projectId', $request->input('projectId'));
    }

    if ($request->filled('flockId')) {
        $query->where('flockId', $request->input('flockId'));
    }

    if ($request->filled('vehicleId')) {
        $query->where('vehicleId', $request->input('vehicleId'));
    }

    if ($request->filled('employeeId')) {
        $query->where('employeeId', $request->input('employeeId'));
    }

    // Product / category cascade filters — scoped through the issue's
    // line items so a document shows up if ANY line matches.
    $this->applyProductHierarchyFilter($request, $query, 'items.product');

    if ($request->filled('search')) {
        $search = trim((string) $request->input('search'));

        $query->where(function ($searchQuery) use ($search) {
            $searchQuery->where('issueNo', 'ilike', "%{$search}%")
                ->orWhere('issueType', 'ilike', "%{$search}%")
                ->orWhere('purpose', 'ilike', "%{$search}%")
                ->orWhere('status', 'ilike', "%{$search}%")
                ->orWhereHas('company', fn ($companyQuery) => $companyQuery->where('nameEn', 'ilike', "%{$search}%"))
                ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
                ->orWhereHas('department', fn ($departmentQuery) => $departmentQuery->where('name', 'ilike', "%{$search}%"))
                ->orWhereHas('project', fn ($projectQuery) => $projectQuery->where('projectName', 'ilike', "%{$search}%"))
                ->orWhereHas('requester', fn ($userQuery) => $userQuery->where('name', 'ilike', "%{$search}%"));
        });
    }

    // Standard helpers for resolving query results
    if (method_exists($this, 'applyDateRangeFilter')) {
        $this->applyDateRangeFilter($request, $query, 'issueDate');
    }

    // No artificial ceiling on filtered results: honor whatever limit the
    // client asks for. Sending limit=all (or 0/-1) skips pagination
    // entirely and returns every matching row.
    $limitInput = $request->input('limit', $request->input('perPage'));

    if ($request->filled('limit') || $request->filled('perPage')) {
        if (in_array(strtolower((string) $limitInput), ['all', '0', '-1'], true)) {
            return MaterialIssueResource::collection($query->latest()->get());
        }

        $limit = max(1, (int) $limitInput);
    } else {
        $limit = 100;
    }

    // 2. Wrap your paginated results using your API Resource collection
    return MaterialIssueResource::collection(
        $query->latest()->paginate($limit)
    );
}

    public function store(StoreMaterialIssueRequest $request)
    {
        $payload = $request->validated();
        $this->assertManagedSector($payload['sectorId'] ?? null);

        $issue = $this->service->create($payload);
        $issue->load($this->issueRelations); // Corrected to load your full comprehensive relationship array

        $data = $issue->toArray();
        // Serials that had to be renamed to a versioned variant while
        // registering lines, e.g. [['submitted' => 'SN-1', 'assigned' => 'SN-1_v2']].
        $data['resolutions'] = $this->service->takeSerialResolutions();

        return response()->json([
            'message' => 'Issue created',
            'data' => $data
        ], 201);
    }

    public function update(UpdateMaterialIssueRequest $request, MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $payload = $request->validated();
        if (array_key_exists('sectorId', $payload)) {
            $this->assertManagedSector($payload['sectorId']);
        }

        $updatedIssue = $this->service->update($materialIssue, $payload);
        $updatedIssue->load($this->issueRelations); // Corrected to load your full comprehensive relationship array

        $data = $updatedIssue->toArray();
        $data['resolutions'] = $this->service->takeSerialResolutions();

        return response()->json([
            'message' => 'Issue updated',
            'data' => $data
        ]);
    }
    // public function show(MaterialIssue $materialIssue)
    // {
    //     return response()->json($materialIssue->load($this->issueRelations));
    // }

    public function show($id)
    {
        $materialIssue = MaterialIssue::with($this->issueRelations)->findOrFail($id);

        $this->assertIssueSectorAccess($materialIssue);

        return new MaterialIssueResource($materialIssue);
    }

    // public function update(UpdateMaterialIssueRequest $request, MaterialIssue $materialIssue)
    // {
    //     $updatedIssue = $this->service->update($materialIssue, $request->validated());
    //     $updatedIssue->load($this->issueRelations);

    //     return response()->json([
    //         'message' => 'Issue updated',
    //         'data' => $updatedIssue 
    //     ]);
    // }

    public function destroy(MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $this->service->delete($materialIssue);
        return response()->json(['message' => 'Issue deleted']);
    }

    public function addItem(StoreMaterialIssueItemRequest $request, MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $item = $this->service->addItem($materialIssue, $request->validated());

        // Serials that had to be renamed to a versioned variant while
        // registering this line, e.g. [['submitted' => 'SN-1', 'assigned' => 'SN-1_v2']].
        return response()->json(array_merge(
            is_array($item) ? $item : $item->toArray(),
            ['resolutions' => $this->service->takeSerialResolutions()],
        ));
    }


public function addItemAutoFifo(Request $request, MaterialIssue $materialIssue)
{
    $this->assertIssueSectorAccess($materialIssue);

    $validated = $request->validate([
        'productId'    => 'required|integer|exists:products,id',
        'requestedQty' => 'required|numeric|min:0.01',
        'uom'          => 'sometimes|nullable|string|max:20',
        // Only `good` stock is issuable — `used` stock is custodied
        // (in_custody) and must be returned to good before reissue.
        'stockCondition' => 'sometimes|nullable|string|in:good',
        'serialAuto'   => 'sometimes|boolean',
        'serialNo'     => 'sometimes|nullable',
    ]);

    // Delegates the FIFO logic to your backend MaterialIssueService
    $items = $this->service->addItemAutoFifo($materialIssue, $validated);

    return response()->json([
        'status' => 'success',
        'items'  => $items
    ]);
}

    public function updateItem(Request $request, MaterialIssue $materialIssue, MaterialIssueItem $item)
    {
        $this->assertIssueSectorAccess($materialIssue);

        if ($item->issueId !== $materialIssue->id) {
            return response()->json(['message' => 'Item does not belong to this issue'], 400);
        }

        $validated = $request->validate([
            'requestedQty' => 'sometimes|numeric|min:0',
            'approvedQty' => 'sometimes|numeric|min:0',
            'issuedQty' => 'sometimes|numeric|min:0',
            'returnedQty' => 'sometimes|numeric|min:0',
            'uom' => 'sometimes|nullable|string|max:20',
            'status' => 'sometimes|nullable|string|max:50',
            // Kept permissive ('used') so legacy issue lines sourced from
            // pre-migration used stock remain editable; new issues always
            // resolve to `good` source rows.
            'stockCondition' => 'sometimes|nullable|string|in:good,used',
        ]);

        $this->service->updateItem($item, $validated);

        return response()->json([
            'message' => 'Item updated',
            // Serials that had to be renamed to a versioned variant while
            // re-registering this line, e.g. ['submitted' => 'SN-1', 'assigned' => 'SN-1_v2'].
            'resolutions' => $this->service->takeSerialResolutions(),
        ]);
    }

    public function removeItem(MaterialIssue $materialIssue, MaterialIssueItem $item)
    {
        $this->assertIssueSectorAccess($materialIssue);

        if ($item->issueId !== $materialIssue->id) {
            return response()->json(['message' => 'Item does not belong to this issue'], 400);
        }

        $this->service->removeItem($item);
        return response()->json(['message' => 'Item removed']);
    }

    public function submit(MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $this->service->submit($materialIssue);
        return response()->json(['message' => 'Submitted for approval']);
    }

    public function approve(ApproveIssueRequest $request, MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $this->service->approve($materialIssue, auth()->id(), $request->approvedQtys);
        return response()->json(['message' => 'Issue approved and stock reserved']);
    }

    public function reject(RejectRequest $request, MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $this->service->reject($materialIssue, $request->reason);
        return response()->json(['message' => 'Issue rejected']);
    }

    public function issue(IssueMaterialRequest $request, MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $this->service->issue($materialIssue, auth()->id(), $request->issuedItems);
        return response()->json(['message' => 'Materials issued']);
    }

    // Inside MaterialIssueController.php
// public function complete(MaterialIssue $materialIssue)
// {
//     try {

//         \Log::info('COMPLETE CALLED', [
//             'id' => $materialIssue->id,
//             'status' => $materialIssue->status,
//         ]);

//         $materialIssue->refresh();

//         $result = $this->service->complete(
//             $materialIssue,
//             auth()->id()
//         );

//         return response()->json([
//             'status' => 'success',
//             'message' => 'Material issue completed successfully',
//             'data' => $result
//         ]);

//     } catch (\Throwable $e) {

//         \Log::error('COMPLETE ERROR', [
//             'message' => $e->getMessage(),
//             'file' => $e->getFile(),
//             'line' => $e->getLine(),
//             'trace' => $e->getTraceAsString(),
//         ]);

//         return response()->json([
//             'status' => 'error',
//             'message' => $e->getMessage(),
//             'line' => $e->getLine(),
//         ], 500);
//     }
// }

public function complete(MaterialIssue $materialIssue)
{
    $this->assertIssueSectorAccess($materialIssue);

    try {
        $result = $this->service->complete(
            $materialIssue,
            auth()->id()
        );

        return response()->json([
            'status' => 'success',
            'message' => 'Material issue completed successfully',
            'data' => $result,
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status' => 'error',
            'message' => $e->getMessage(),
            'line' => $e->getLine(),
        ], 500);
    }
}

public function cancel(MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $this->service->cancel($materialIssue);
        return response()->json(['message' => 'Issue cancelled and reservations released']);
    }

    public function reverse(ReverseIssueRequest $request, MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        $result = $this->service->reverse(
            $materialIssue,
            auth()->id(),
            $request->input('reason')
        );

        $result->load($this->issueRelations);

        return response()->json([
            'status' => 'success',
            'message' => 'Material issue reversed successfully',
            'data' => new MaterialIssueResource($result),
        ]);
    }

    public function pendingApprovals()
    {
        $query = MaterialIssue::query()->where('status', 'pending_approval');
        $this->applyManagedSectorScope($query);

        return response()->json($query->get());
    }

    public function pendingIssues()
    {
        $query = MaterialIssue::query()->whereIn('status', ['approved', 'partially_issued']);
        $this->applyManagedSectorScope($query);

        return response()->json($query->get());
    }

    public function byDepartment(Sector $department)
    {
        $this->assertManagedSector($department->id);

        $query = MaterialIssue::query()->where('departmentId', $department->id)->latest();
        $this->applyManagedSectorScope($query);

        return response()->json($query->get());
    }

    public function analytics(Request $request)
    {
        $query = MaterialIssue::query();
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        return response()->json([
            'total_value' => (clone $query)->sum('totalValue'),
            'count' => (clone $query)->count(),
        ]);
    }

    public function print(MaterialIssue $materialIssue)
    {
        $this->assertIssueSectorAccess($materialIssue);

        return response()->json(['print_url' => route('issues.pdf', $materialIssue->id)]);
    }

    private function assertIssueSectorAccess(MaterialIssue $materialIssue): void
    {
        $this->assertManagedSector($materialIssue->sectorId);
    }
}