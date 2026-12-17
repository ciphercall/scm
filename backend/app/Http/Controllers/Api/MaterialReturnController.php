<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\{AcceptMaterialReturnRequest, InspectReturnRequest, RejectRequest, StoreMaterialReturnItemRequest, StoreMaterialReturnRequest, UpdateMaterialReturnRequest};
use App\Models\{MaterialIssue, MaterialReturn, MaterialReturnItem};
use App\Services\MaterialReturnService;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Database\Eloquent\Builder;

class MaterialReturnController extends Controller
{
    use SectorFilter;

    private const RETURN_COLUMNS = [
        'id', 'returnNo', 'companyId', 'sectorId', 'issueId', 'departmentId', 'projectId','returnTypeId', 'flockId', 'vehicleId', 'employeeId',
        'returnedBy', 'returnDate', 'totalItems', 'totalQty', 'totalValue', 'returnType',
        'returnReason', 'remarks', 'status', 'inspectedBy', 'inspectedAt', 'acceptedBy',
        'acceptedAt', 'createdBy',  'updated_at', 'deleted_at',
    ];

    protected MaterialReturnService $service;

    protected array $returnRelations = [
        'items.product',
        'items.unit',
        'items.issueItem.issue',
        'company',
        'originalIssue',
        'issues:id,issueNo,status,sectorId,issueType',
        'department',
        'sector',
        'project',
        'returner',
        'inspectedByUser',
        'acceptedByUser',
        'creator',
        'flock', 
        'vehicle', 
        'employee'
    ];

    public function __construct(MaterialReturnService $service)
    {
        $this->service = $service;
    }

    public function index(Request $request)
    {
        
    $query = MaterialReturn::query()
            ->select(self::RETURN_COLUMNS)
            ->with([
                'company:id,nameEn',
                'returner:id,name',
                'originalIssue:id,issueNo,status',
                'department:id,name',
                'sector:id,name',
                'project:id,projectName',
                'inspectedByUser:id,name',
                'acceptedByUser:id,name',
                'items.product',
                'items.unit',
                'items.issueItem.issue',
                'flock:id,flockName',
            ])
            ->withCount('items')
            ->withSum('items as returned_qty_total', 'returnedQty')
            ->withSum('items as accepted_qty_total', 'acceptedQty')
            ->withSum('items as rejected_qty_total', 'rejectedQty')
            ->withSum('items as total_cost_total', 'totalCost');

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        

        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        if ($request->filled('departmentId')) {
            $query->where('departmentId', $request->input('departmentId'));
        }

        $this->applyHolderFilters($query, $request);

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('returnNo', 'ilike', "%{$search}%")
                    ->orWhere('returnType', 'ilike', "%{$search}%")
                    ->orWhere('returnReason', 'ilike', "%{$search}%")
                    ->orWhere('status', 'ilike', "%{$search}%")
                    ->orWhereHas('company', fn ($companyQuery) => $companyQuery->where('nameEn', 'ilike', "%{$search}%"))
                    ->orWhereHas('originalIssue', fn ($issueQuery) => $issueQuery->where('issueNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"))
                    ->orWhereHas('department', fn ($departmentQuery) => $departmentQuery->where('name', 'ilike', "%{$search}%"))
                    ->orWhereHas('project', fn ($projectQuery) => $projectQuery->where('projectName', 'ilike', "%{$search}%"))
                    ->orWhereHas('returner', fn ($userQuery) => $userQuery->where('name', 'ilike', "%{$search}%"));
            });
        }

        $this->applyDateRangeFilter($request, $query, 'returnDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        return response()->json(
            $query->latest()->paginate($this->resolvePaginationLimit($request, 100, 100))
        );
    }

    private function applyHolderFilters(Builder $query, Request $request): void
    {
        $columns = [
            'department' => 'departmentId',
            'project'    => 'projectId',
            'employee'   => 'employeeId',
            'flock'      => 'flockId',
            'vehicle'    => 'vehicleId',
        ];

        $type = (string) $request->input('issueType');
        if (!isset($columns[$type])) {
            return;
        }

        $column = $columns[$type];
        $holderId = $request->input($column);
        $hasId = $holderId !== null && $holderId !== '';
        $custodyTypes = $type === 'employee' ? ['employee', 'user', 'custody'] : [$type];

        $itemHolderIds = ($type === 'vehicle' && $hasId)
            ? app(\App\Services\Integration\TransportVehicleEnsureService::class)
                ->custodyHolderIds((int) $holderId)
            : [$holderId];

        $query->where(function (Builder $q) use ($type, $column, $holderId, $hasId, $custodyTypes, $itemHolderIds) {
            // 1) the return's own holder column
            $hasId ? $q->where($column, $holderId) : $q->whereNotNull($column);

            // 2) custody-flow lines carry the holder themselves
            $q->orWhereHas('items', function ($i) use ($custodyTypes, $hasId, $itemHolderIds) {
                $i->whereIn('custodyType', $custodyTypes);
                if ($hasId) {
                    $i->whereIn('custodyHolderId', $itemHolderIds);
                }
            });

            // 3) issue-linked lines: the holder is on the source issue of each line
            $q->orWhereHas('items.issueItem.issue', function ($i) use ($type, $column, $holderId, $hasId) {
                $i->where('issueType', $type);
                if ($hasId) {
                    $i->where($column, $holderId);
                }
            });

            // 4) fallback: the return's own issue (no specific holder chosen)
            if (!$hasId) {
                $q->orWhereHas('issues', fn ($i) => $i->where('issueType', $type));
            }
        });
    }


    /** Eligible serials for one return line; vehicle holder IDs are external Transport IDs. */
    public function serialOptions(Request $request): \Illuminate\Http\JsonResponse
    {
        $v = $request->validate([
            'productId' => ['required', 'integer', 'exists:products,id'],
            'sectorId' => ['required', 'integer', 'exists:sectors,id'],
            'holderType' => ['nullable', 'string', 'in:vehicle,employee,user,custody,department,project,flock,sector'],
            'holderId' => ['nullable', 'integer', 'min:1'],
            'issueItemId' => ['nullable', 'integer', 'min:1'],
        ]);
        $this->assertManagedSector((int) $v['sectorId']);
        $product = \App\Models\Product::query()->findOrFail($v['productId']);
        $tracking = filter_var($product->hasSerialTracking ?? false, FILTER_VALIDATE_BOOLEAN);
        if (!$tracking) return response()->json(['hasSerialTracking' => false, 'data' => []]);

        $sector = \App\Models\Sector::query()->findOrFail($v['sectorId']);
        $companyId = (int) $sector->companyId;
        $type = (string) ($v['holderType'] ?? '');
        $holderId = (int) ($v['holderId'] ?? 0);
        $aliases = $type === 'employee' ? ['employee', 'user', 'custody'] : ($type === 'user' || $type === 'custody' ? ['employee','user','custody'] : [$type]);
        if (!$type || !$holderId) return response()->json(['hasSerialTracking' => true, 'data' => [], 'message' => 'Choose a return holder first.']);

        // NEVER convert a vehicle serial holder ID to the local vehicles.id.
        // inventory_serials.holderId is always vehicles.externalTransportId for vehicles.
        $query = \App\Models\InventorySerial::query()
            ->where('companyId', $companyId)
            ->where('productId', (int) $v['productId'])
            ->where('sectorId', (int) $v['sectorId'])
            ->whereIn('holderType', $aliases)
            ->where('holderId', $holderId)
            ->whereIn('status', ['issued', 'in_use']);

        // A return line tied to a specific issue line may only return the serials that
        // were issued on THAT line, not every serial the holder has from other issues.
        $issueItemId = (int) ($v['issueItemId'] ?? 0);
        $issueItemId = (int) ($v['issueItemId'] ?? 0);
        if ($issueItemId > 0) {
            $ids = app(\App\Services\InventorySerialIssueService::class)->issuedOnItem($issueItemId)->pluck('id');
            if ($ids->isEmpty()) {
                return response()->json(['hasSerialTracking' => true, 'data' => [],
                    'message' => 'No serials are recorded as issued on the selected issue line.']);
            }
            $query->whereIn('id', $ids);
        }
        $rows = $query->orderBy('serial_no')
            ->get(['id','serial_no','status','holderType','holderId','stockId']);
        return response()->json(['hasSerialTracking' => true, 'data' => $rows]);
    }

    public function store(StoreMaterialReturnRequest $request)
    {
        $payload = $request->validated();
        $this->assertManagedSector($payload['sectorId'] ?? null);

        $return = $this->service->create($payload);
        $return->load($this->returnRelations);

        return response()->json([
            'message' => 'Return created',
            'data' => $return,
        ], 201);
    }

    public function createFromIssue(Request $request, MaterialIssue $materialIssue)
    {
        $this->assertManagedSector($materialIssue->sectorId);

        $validated = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|integer|exists:products,id',
            'items.*.returnedQty' => 'required|numeric|min:0.0001',
            'items.*.issueItemId' => 'nullable|integer|exists:material_issue_items,id',
            // 'items.*.uom' => 'nullable|string|max:20',
            'items.*.uomId' => 'nullable|integer|exists:units,id',
            'items.*.unitCost' => 'nullable|numeric|min:0',
            'items.*.totalCost' => 'nullable|numeric|min:0',
        ]);

        $return = $this->service->createFromIssue($materialIssue, auth()->id(), $validated['items']);
        $return->load($this->returnRelations);

        return response()->json([
            'message' => 'Return created from issue',
            'data' => $return,
        ]);
    }

    public function show(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        return response()->json($materialReturn->load($this->returnRelations));
    }

    public function update(UpdateMaterialReturnRequest $request, MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $payload = $request->validated();
        if (array_key_exists('sectorId', $payload)) {
            $this->assertManagedSector($payload['sectorId']);
        }

        $updatedReturn = $this->service->update($materialReturn, $payload);
        $updatedReturn->load($this->returnRelations);

        return response()->json([
            'message' => 'Return updated',
            'data' => $updatedReturn,
        ]);
    }

    public function destroy(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $this->service->delete($materialReturn);

        return response()->json(['message' => 'Return deleted']);
    }

    public function addItem(StoreMaterialReturnItemRequest $request, MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $payload = $request->validated();
        if ($request->exists('serialNo')) {
            $payload['serialNo'] = $request->validate(['serialNo' => ['nullable','string','max:20000']])['serialNo'] ?? '';
        }
        $item = $this->service->addItem($materialReturn, $payload);

        return response()->json($item->load('product'));
    }

    public function updateItem(Request $request, MaterialReturn $materialReturn, MaterialReturnItem $item)
    {
        $this->assertReturnSectorAccess($materialReturn);

        if ($item->returnId !== $materialReturn->id) {
            return response()->json(['message' => 'Item does not belong to this return'], 400);
        }

        $validated = $request->validate([
            'productId' => [
                'sometimes', 'integer', 'exists:products,id'
            ],

            'issueItemId' => [
                'sometimes', 'nullable', 'integer',
                'exists:material_issue_items,id'
            ],

            'stockId' => [
                'sometimes', 'nullable', 'integer',
                'exists:stocks,id'
            ],

            'custodyType' => [
                'sometimes', 'nullable', 'string',
                'in:sector,department,project,employee,vehicle,flock,user,custody'
            ],

            'custodyHolderId' => [
                'sometimes', 'nullable', 'integer', 'min:1'
            ],

            'returnedQty' => [
                'sometimes', 'numeric', 'min:0.0001'
            ],

            'acceptedQty' => [
                'sometimes', 'numeric', 'min:0'
            ],

            'rejectedQty' => [
                'sometimes', 'numeric', 'min:0'
            ],

            'uomId' => [
                'sometimes', 'nullable', 'integer',
                'exists:units,id'
            ],

            'condition' => [
                'sometimes', 'nullable', 'string',
                'max:100'
            ],

            'unitCost' => [
                'sometimes', 'numeric', 'min:0'
            ],

            'totalCost' => [
                'sometimes', 'numeric', 'min:0'
            ],

            'batchNo' => [
                'sometimes', 'nullable', 'string', 'max:100'
            ],

            'lotNo' => [
                'sometimes', 'nullable', 'string', 'max:100'
            ],

            'serialNo' => [
                'sometimes', 'nullable', 'string', 'max:20000'
            ],

            'inspectionRemarks' => [
                'sometimes', 'nullable', 'string', 'max:500'
            ],

            'remarks' => [
                'sometimes', 'nullable', 'string', 'max:500'
            ],

            'status' => [
                'sometimes', 'nullable', 'string', 'max:50'
            ],
        ]);

        $updatedItem = $this->service->updateItem($item, $validated);

        return response()->json([
            'message' => 'Item updated',
            'data' => $updatedItem->load('product'),
        ]);
    }

    public function removeItem(MaterialReturn $materialReturn, MaterialReturnItem $item)
    {
        $this->assertReturnSectorAccess($materialReturn);

        if ($item->returnId !== $materialReturn->id) {
            return response()->json(['message' => 'Item does not belong to this return'], 400);
        }

        $this->service->removeItem($item);

        return response()->json(['message' => 'Item removed']);
    }

    public function recalculateTotal(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $this->service->recalculateTotals($materialReturn);

        return response()->json([
            'message' => 'Return totals recalculated',
            'data' => $materialReturn->fresh()->load($this->returnRelations),
        ]);
    }

    public function submit(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $this->service->submit($materialReturn);

        return response()->json(['message' => 'Return submitted for inspection']);
    }

public function inspect(InspectReturnRequest $request, MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        // 1. Get all validated parameters from your Form Request
        $validatedData = $request->validated();

        // 2. Extract the true nested array records specifically
        $resultsList = $validatedData['inspectionResults'] ?? [];

        // 3. Feed the flat list cleanly into your loop pipeline
        $this->service->inspect($materialReturn, auth()->id(), $resultsList);

        return response()->json(['message' => 'Inspection results recorded']);
    }

    // public function accept(AcceptMaterialReturnRequest $request, MaterialReturn $materialReturn)
    // {
    //     $this->assertReturnSectorAccess($materialReturn);

    //     $data = $request->validated();
    //     $this->assertManagedSector($data['originSectorId'] ?? null);

    //     $this->service->accept($materialReturn, auth()->id(), $data);

    //     return response()->json(['message' => 'Return accepted and restocked']);
    // }


    public function accept(AcceptMaterialReturnRequest $request, MaterialReturn $materialReturn)
{
    $this->assertReturnSectorAccess($materialReturn);

    $data = $request->validated();

    if (!empty($data['originSectorId'])) {
        $this->assertManagedSector($data['originSectorId']);
    }

    $this->service->accept($materialReturn, auth()->id(), $data);

    return response()->json(['message' => 'Return accepted and restocked']);
}

    public function reject(RejectRequest $request, MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $this->service->reject($materialReturn, $request->reason);

        return response()->json(['message' => 'Return rejected']);
    }

    public function complete(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $this->service->complete($materialReturn);

        return response()->json(['message' => 'Return process completed']);
    }

    public function cancel(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        $this->service->cancel($materialReturn);

        return response()->json(['message' => 'Return cancelled']);
    }

    public function pendingInspection()
    {
        $query = MaterialReturn::query()->where('status', 'pending_inspection');
        $this->applyManagedSectorScope($query);

        return response()->json($query->get());
    }

    public function history(Request $request)
    {
        $query = MaterialReturn::query();
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);
        $this->applyEffectiveSectorIds($query, $effectiveSectorIds, 'sectorId');

        return response()->json($query->get());
    }

    public function unassignedItems(Request $request)
    {
        $request->validate([
            'sectorId' => 'required|integer|exists:sectors,id',
            'productId' => 'nullable|integer|exists:products,id',
            'search' => 'nullable|string|max:100',
        ]);

        $companyId = $this->resolveCompanyId($request);
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);

        return response()->json([
            'success' => true,
            'data' => $this->service->unassignedUsedStockForSector(
                $companyId,
                $effectiveSectorIds,
                (int) $request->input('sectorId'),
                $request->input('search'),
                $request->input('productId'),
            ),
        ]);
    }

    public function custodyProducts(Request $request)
    {
        $request->validate([
            'sectorId' => 'required|integer|exists:sectors,id',
            'issueType' => 'required|string|in:department,project,employee,flock,vehicle,sector',
            'issueTypeValueId' => 'nullable|integer',
            'productId' => 'nullable|integer|exists:products,id',
            'search' => 'nullable|string|max:100',
        ]);

        $companyId = $this->resolveCompanyId($request);
        $effectiveSectorIds = $this->resolveEffectiveSectorIdsFromRequest($request);

        return response()->json([
            'success' => true,
            'data' => $this->service->custodyProductsForSector(
                $companyId,
                $effectiveSectorIds,
                (int) $request->input('sectorId'),
                (string) $request->input('issueType'),
                $request->input('issueTypeValueId') ? (int) $request->input('issueTypeValueId') : null,
                $request->input('search'),
                $request->input('productId'),
            ),
        ]);
    }

    public function print(MaterialReturn $materialReturn)
    {
        $this->assertReturnSectorAccess($materialReturn);

        return response()->json(['print_url' => route('returns.pdf', $materialReturn->id)]);
    }

    private function assertReturnSectorAccess(MaterialReturn $materialReturn): void
    {
        $this->assertManagedSector($materialReturn->sectorId);
    }

    private function resolveCompanyId(Request $request): ?int
    {
        $requestedCompanyId = $request->filled('companyId') ? (int) $request->input('companyId') : null;
        $userCompanyId = $request->user()?->companyId;

        if (is_numeric($userCompanyId)) {
            return (int) $userCompanyId;
        }

        return $requestedCompanyId;
    }

    private function employeeHolderIds(int $localId): array
    {
        $ids = [$localId];

        $hrmId = \DB::table('employees')
            ->where('id', $localId)
            ->value('hrm_employee_id');

        if ($hrmId) {
            $ids[] = (int) $hrmId;
        }

        return array_values(array_unique($ids));
    }
}