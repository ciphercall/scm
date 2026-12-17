<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\StockReceive;
use App\Models\StockReceiveDetails;
use App\Http\Requests\StoreStockReceiveRequest;
use App\Services\StockReceiveService;
use App\Http\Resources\StockReceiveResource;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;

class StockReceiveController extends Controller
{
    use SectorFilter;

    private const RECEIVE_COLUMNS = [
        'id', 'transferId', 'transferFrom', 'receiveHead', 'receiveStore',
        'invoiceNo', 'invoiceDate', 'unloadBy', 'labourId', 'labourBill',
        'isLabourBill', 'billingHead', 'remark', 'createdBy', 'approvedBy',
        'status', 'created_at', 'updated_at', 'deleted_at'
    ];

    protected $service;

    public function __construct(StockReceiveService $service)
    {
        $this->service = $service;
    }

    public function index(Request $request)
    {
        $query = StockReceive::query()
            ->select(self::RECEIVE_COLUMNS)
            ->with([
                'transfer:id,transferNo',
                'sourceSector:id,name',
                'store:id,name',
                'receiverHead:id,name',
                'creator:id,name',
                'approver:id,name',
                'details',
                'details.product',
                'details.unit'
            ]);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        // sector filter

        $this->applyBidirectionalSectorFilters(
            $query,
            $request,
            'fromSectorId',
            'toSectorId',
            'transferFrom',
            'receiveStore',
            false,
            true
        );

        if ($request->filled('transferId')) {
            $query->where('transferId', (int) $request->input('transferId'));
        }
        if ($request->filled('labourId')) {
            $query->where('labourId', (int) $request->input('labourId'));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('invoiceNo', 'ilike', "%{$search}%")
                  ->orWhere('status', 'ilike', "%{$search}%")
                  ->orWhereHas('sourceSector', fn($sq) => $sq->where('name', 'ilike', "%{$search}%"));
            });
        }

        $this->applyDateRangeFilter($request, $query, 'invoiceDate');
        $this->applyProductHierarchyFilter($request, $query, 'details.product');

        $receives = $query->paginate($request->get('limit', 15));

    return StockReceiveResource::collection($receives);
    }
public function store(StoreStockReceiveRequest $request)
{
    $validated = $request->validated();

    // invoiceNo is our unique receive document code — always generated
    // server-side (see StockReceiveService::generateInvoiceNo()), never
    // accepted from the client.
    unset($validated['invoiceNo']);

    $validated['createdBy'] = auth()->id() ?? 1;

    $this->assertDocumentTouchesManagedSectors([
        $validated['transferFrom'] ?? null,
        $validated['receiveStore'] ?? null,
    ]);

    // Not part of the validated payload (StoreStockReceiveRequest doesn't
    // know about it) — read it straight off the request.
    $receive = $this->service->create(
        $validated,
        $request->boolean('acknowledgeExcess')
    );

    return response()->json([
        'message' => 'Stock Receive created successfully',
        'data' => $receive
    ], 201);
}
    public function show(StockReceive $stockReceive)
    {
        $this->assertReceiveSectorAccess($stockReceive);

        return response()->json($stockReceive->load([
            'details.product',
            'details.unit',
            'transfer',
            'sourceSector',
            'store',
            'receiverHead',
            'creator:id,name',
            'approver:id,name',
        ]));
    }

    public function update(Request $request, StockReceive $stockReceive)
    {
        $this->assertReceiveSectorAccess($stockReceive);

        $validated = $request->validate([
            'receiveHead' => 'nullable|exists:users,id',
            'receiveStore' => 'nullable|exists:sectors,id',
            'invoiceDate' => 'nullable|date',
            'unloadBy' => 'nullable|integer',
             'uomId' => 'nullable|exists:units,id',
            'labourId' => 'nullable|integer',
            'labourBill' => 'numeric|min:0',
            'isLabourBill' => 'boolean',
            // 'billingHead' => 'nullable|exists:account_ledger_names,id',
            'billingHead' => 'nullable|integer',
            'remark' => 'nullable|string',
        ]);

        if (array_key_exists('receiveStore', $validated) && $validated['receiveStore'] !== null) {
            $this->assertManagedSector($validated['receiveStore']);
        }

        $receive = $this->service->update($stockReceive, $validated);

        return response()->json(['message' => 'Stock Receive updated successfully', 'data' => $receive]);
    }

    public function destroy(StockReceive $stockReceive)
    {
        $this->assertReceiveSectorAccess($stockReceive);

        $this->service->delete($stockReceive);

        return response()->json(['message' => 'Stock Receive deleted successfully']);
    }

    // Detail Items Operations
    public function addDetail(Request $request, StockReceive $stockReceive)
    {
        $this->assertReceiveSectorAccess($stockReceive);

        $validated = $request->validate([
            'productId' => 'required|exists:products,id',
            // Which specific stock_transfer_items row (batch/dispatch leg)
            // this receive line belongs to. Optional for backward
            // compatibility — omit it and the service falls back to the
            // old productId-only lookup, which is only safe when the
            // transfer dispatched that product as a single batch.
            'transferItemId' => 'nullable|integer|exists:stock_transfer_items,id',
            'receiveQty' => 'required|numeric|min:0',
            'unitId' => 'nullable|exists:units,id',
            'expiredDate' => 'nullable|date',
            'batchNo' => 'nullable|string',
            'lotNo' => 'nullable|string',
            'note' => 'nullable|string',
            'unitCost' => 'nullable|numeric|min:0',
        ]);

        $detail = $this->service->addDetail($stockReceive, $validated);

        return response()->json(['message' => 'Detail row added', 'data' => $detail]);
    }

    public function updateDetail(Request $request, StockReceive $stockReceive, StockReceiveDetails $detail)
    {
        $this->assertReceiveSectorAccess($stockReceive);
        abort_if((int) $detail->receiveId !== (int) $stockReceive->id, 400, 'Detail mismatch.');

        
        $validated = $request->validate([
            'transferItemId' => 'nullable|integer|exists:stock_transfer_items,id',
            'receiveQty' => 'sometimes|required|numeric|min:0',
            'expiredDate' => 'nullable|date',
            'batchNo' => 'nullable|string',
            'lotNo' => 'nullable|string',
            'note' => 'nullable|string',
            'unitCost' => 'sometimes|numeric|min:0',
            'uomId' => 'nullable|exists:units,id',   // ← add this
        ]);

        $updatedDetail = $this->service->updateDetail($detail, $validated);

        return response()->json(['message' => 'Detail row updated', 'data' => $updatedDetail]);
    }

    public function removeDetail(StockReceive $stockReceive, StockReceiveDetails $detail)
    {
        $this->assertReceiveSectorAccess($stockReceive);
        abort_if((int) $detail->receiveId !== (int) $stockReceive->id, 400, 'Detail mismatch.');

        $this->service->removeDetail($detail);

        return response()->json(['message' => 'Detail row removed']);
    }

    // Workflows
    public function submit(StockReceive $stockReceive)
    {
        $this->assertReceiveSectorAccess($stockReceive);

        $this->service->submit($stockReceive);

        return response()->json(['message' => 'Stock receive submitted for verification']);
    }

    public function approve(Request $request, StockReceive $stockReceive)
    {
        $this->assertReceiveSectorAccess($stockReceive);

        $validated = $request->validate([
            'returnRemainder'   => 'sometimes|boolean',
            'acknowledgePartial' => 'sometimes|boolean',
        ]);

        $userId = auth()->id() ?? 1;
        $this->service->approve(
            $stockReceive,
            $userId,
            (bool) ($validated['returnRemainder'] ?? false),
            (bool) ($validated['acknowledgePartial'] ?? false)
        );

        return response()->json(['message' => 'Stock receive successfully verified and inventory added']);
    }

    private function assertReceiveSectorAccess(StockReceive $stockReceive): void
    {
        $this->assertDocumentTouchesManagedSectors([
            $stockReceive->transferFrom,
            $stockReceive->receiveStore,
        ]);
    }
}
