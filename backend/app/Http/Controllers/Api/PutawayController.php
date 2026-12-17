<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Putaway;
use App\Models\PutawayItem;
use App\Models\GoodsReceiveNote;
use App\Services\PutawayService;
use Illuminate\Http\Request;
use App\Http\Requests\StorePutawayRequest;
use App\Http\Requests\UpdatePutawayRequest;
use App\Http\Requests\ConfirmPutawayItemRequest;
use App\Http\Requests\SkipPutawayItemRequest;
use App\Http\Resources\DocumentPrintRecordResource;
use App\Http\Resources\PutawayItemResource;
use App\Http\Resources\PutawayResource;
use App\Services\DocumentPrintService;
use Illuminate\Http\JsonResponse;

class PutawayController extends Controller
{
    private const PUTAWAY_COLUMNS = [
        'id', 'putawayNo', 'grnId', 'companyId', 'sectorId', 'putawayDate', 'totalItems',
        'totalQty', 'status', 'remarks', 'assignedTo', 'completedBy', 'completedAt',
        'createdBy', 'created_at', 'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'grn:id,grnNo,status,grnDate,vendorId,companyId,sectorId',
        'company:id,nameEn,nameBn',
        'sector:id,name',
        'assignedToUser:id,name,username,email',
        'completedByUser:id,name,username,email',
        'creator:id,name,username,email',
    ];

    private const DETAIL_RELATIONS = [
        'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
        'items.grnItem:id,grnId,productId,receivedQty,acceptedQty,rejectedQty,uom,unitPrice,totalAmount,batchNo,lotNo,serialNo,expiryDate,status',
        'items.qcInspection:id,inspectionNo,grnItemId,productId,result,status',
        'items.suggestedSector:id,name',
        'items.actualSector:id,name',
        ...self::COMPACT_RELATIONS,
    ];

  public function __construct(
    private PutawayService $putawayService,
    private DocumentPrintService $documentPrintService
) {}

    private function putawayListRelations(): array
    {
        return [
            ...self::COMPACT_RELATIONS,
        ];
    }

    private function putawayDetailRelations(): array
    {
        return self::DETAIL_RELATIONS;
    }

    private function withPutawayCounts($query)
    {
        return $query
            ->withCount(['items'])
            ->withCount([
                'items as completed_items_count' => fn ($itemQuery) => $itemQuery->where('status', 'completed'),
                'items as skipped_items_count' => fn ($itemQuery) => $itemQuery->where('status', 'skipped'),
            ])
            ->withSum('items as released_qty', 'putawayQty');
    }

    private function compactPutaway(Putaway $putaway): PutawayResource
    {
        $putaway->unsetRelation('items');

        return new PutawayResource(
            $this->withPutawayCounts($putaway->newQuery()->whereKey($putaway->id))->with(self::COMPACT_RELATIONS)->firstOrFail()
        );
    }

    private function serializePutaway(Putaway $putaway): PutawayResource
    {
        return new PutawayResource(
            $this->withPutawayCounts($putaway->newQuery()->whereKey($putaway->id))->with(self::DETAIL_RELATIONS)->firstOrFail()
        );
    }
    

    public function index(Request $request)
    {
        $query = $this->withPutawayCounts(
            Putaway::query()->select(self::PUTAWAY_COLUMNS)->with(self::COMPACT_RELATIONS)
        )->latest();

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('sectorId')) {
            $query->where('sectorId', $request->input('sectorId'));
        }

        if ($request->filled('grnId')) {
            $query->where('grnId', $request->input('grnId'));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($searchQuery) use ($search) {
                $searchQuery->where('putawayNo', 'ilike', "%{$search}%")
                    ->orWhereHas('grn', fn ($grnQuery) => $grnQuery->where('grnNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('company', function ($companyQuery) use ($search) {
                        $companyQuery->where('nameEn', 'ilike', "%{$search}%")
                            ->orWhere('nameBn', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('sector', fn ($sectorQuery) => $sectorQuery->where('name', 'ilike', "%{$search}%"));
            });
        }

        $this->applyDateRangeFilter($request, $query, 'putawayDate');

        return PutawayResource::collection(
            $query->paginate($this->resolvePaginationLimit($request, 100, 500))
        );
    }

    // public function store(StorePutawayRequest $request)
    // {
    //     $putaway = Putaway::create($request->validated());
    //     return response()->json(['data' => $putaway], 201);
    // }

    public function store(StorePutawayRequest $request)
{
    try {
        $putaway = $this->putawayService->createWithItems(
            $request->validated()
        );

        return response()->json([
            'message' => 'Putaway created successfully',
            'data' => $this->serializePutaway($putaway)
        ], 201);

    } catch (\Exception $e) {
        return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
}

    public function createFromGrn(GoodsReceiveNote $grn)
    {
        try {
            $putaway = $this->putawayService->createPutaway($grn);
            return response()->json(['message' => 'Putaway created from GRN', 'data' => $this->serializePutaway($putaway)]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function show(Putaway $putaway)
    {
        return response()->json(['data' => $this->serializePutaway($putaway)]);
    }

    public function update(UpdatePutawayRequest $request, Putaway $putaway)
    {
        $putaway->update($request->validated());
        return response()->json(['data' => $this->serializePutaway($putaway->fresh())]);
    }

    public function start(Putaway $putaway)
    
    {
        if ($putaway->status !== 'pending') {
            return response()->json(['message' => 'Putaway not in pending state.'], 422);
        }

        try {
            $updated = $this->putawayService->startPutaway($putaway, auth()->id());
                return response()->json(['message' => 'Putaway successfully started in_progress', 'data' => $this->compactPutaway($updated)]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function complete(Putaway $putaway)
    {

        if ($putaway->status !== 'in_progress') {
            return response()->json(['message' => 'Putaway not in progress.'], 422);
        }
        try {
            $updated = $this->putawayService->completePutaway($putaway, auth()->id());
            return response()->json(['message' => 'Putaway process completed', 'data' => $this->compactPutaway($updated)]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function cancel(Putaway $putaway)
    {
        if ($putaway->status !== 'in_progress') {
            return response()->json(['message' => 'Putaway not in progress.'], 422);
        }

        try {
            $updated = $this->putawayService->cancelPutaway($putaway);
                return response()->json(['message' => 'Putaway cancelled', 'data' => $this->compactPutaway($updated)]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    
    public function confirmItem(ConfirmPutawayItemRequest $request, Putaway $putaway, PutawayItem $item)
    {
        if ($item->putawayId !== $putaway->id) {
            return response()->json(['message' => 'Item does not belong to this putaway'], 400);
        }
        try {
           $confirmed = $this->putawayService->confirmItemPutaway($item, $request->putawayQty); 
                return response()->json([
                    'message' => 'Item confirmed in sector',
                    'data' => new PutawayItemResource($confirmed->load(['product', 'grnItem', 'qcInspection', 'suggestedSector', 'actualSector'])),
                ]);
        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    public function skipItem(SkipPutawayItemRequest $request, Putaway $putaway, PutawayItem $item)
    {
        if ($item->putawayId !== $putaway->id) {
            return response()->json(['message' => 'Item does not belong to this putaway'], 400);
        }
        $updated = $this->putawayService->skipItem($item, $request->reason);
            return response()->json([
                'message' => 'Item skipped',
                'data' => new PutawayItemResource($updated->load(['product', 'grnItem', 'qcInspection', 'suggestedSector', 'actualSector'])),
            ]);
    }

    public function pendingPutaways()
    {
        $data = $this->withPutawayCounts(
            Putaway::query()->select(self::PUTAWAY_COLUMNS)->with(self::COMPACT_RELATIONS)
        )
            ->where('status', 'pending')
            ->latest()
            ->get();

        return response()->json(['data' => PutawayResource::collection($data)]);
    }

    public function byGrn(GoodsReceiveNote $grn)
    {
        $data = $this->withPutawayCounts(
            Putaway::query()->select(self::PUTAWAY_COLUMNS)->with(self::COMPACT_RELATIONS)
        )
            ->where('grnId', $grn->id)
            ->latest()
            ->get();

        return response()->json(['data' => PutawayResource::collection($data)]);
    }

    public function productivity(Request $request)
    {
        $data = $this->putawayService->getPutawayProductivity(auth()->id());
        return response()->json(['data' => $data]);
    }

    public function print(Putaway $putaway)
    {
        return response()->json(['message' => 'Putaway list generated', 'id' => $putaway->id]);
    }

    public function recordSummaryPrint(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'putawayIds' => ['required', 'array', 'min:1'],
            'putawayIds.*' => ['integer', 'distinct', 'exists:putaways,id'],
        ]);

        $printRecord = $this->documentPrintService->createForPutawayReport(
            $validated['putawayIds'],
            auth()->id()
        );

        return response()->json([
            'message' => 'Putaway summary report verification code generated successfully.',
            'data' => new DocumentPrintRecordResource($printRecord),
        ], 201);
    }
}