<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\VendorReturnService;
use App\Models\CreditNote;
use App\Models\Product;
use App\Models\QcInspection;
use App\Models\Sector;
use App\Models\Vendor;
use App\Models\VendorReturn;
use App\Models\VendorReturnItem;
use App\Services\SalesVendorReturnSyncService;
use App\Services\VendorReturnAvailabilityService;
use Illuminate\Support\Facades\Log;
use Throwable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class VendorReturnController extends Controller
{
    public function __construct(
        protected VendorReturnService $vendorReturnService,
        protected SalesVendorReturnSyncService $returnSalesSync,

    ) {
    }

    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
{
    $query = VendorReturn::with([
        'vendor:id,display_name,legal_name',
        'sector:id,name',
        'items.product',
        'items.unit:id,name',
        'company:id,nameEn'
    ])->latest();

    // Exact Return No filter
    if ($request->filled('returnNo')) {
        $query->where('returnNo', $request->input('returnNo'));
    }

    // Vendor filter option
    if ($request->filled('vendorId')) {
        $query->where('vendorId', $request->input('vendorId'));
    }

    // Sector filter
    if ($request->filled('sectorId')) {
        $query->where('sectorId', $request->input('sectorId'));
    }

    // Separate Product filter (scoped via return items)
    if ($request->filled('productId')) {
        $productId = $request->input('productId');
        $query->whereHas('items', function ($itemQuery) use ($productId) {
            $itemQuery->where('productId', $productId);
        });
    } elseif ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId')) {
        $categoryId = $request->input('categoryId');
        $subCategoryId = $request->input('subCategoryId');
        $childCategoryId = $request->input('childCategoryId');

        $query->whereHas('items.product', function ($productQuery) use ($categoryId, $subCategoryId, $childCategoryId) {
            if ($categoryId) {
                $productQuery->where('categoryId', $categoryId);
            }
            if ($subCategoryId) {
                $productQuery->where('subCategoryId', $subCategoryId);
            }
            if ($childCategoryId) {
                $productQuery->where('childCategoryId', $childCategoryId);
            }
        });
    }

    if ($request->filled('status')) {
        $query->where('status', $request->status);
    }

    // General text search
    if ($request->filled('search')) {
        $search = $request->search;
        $query->where(function ($returnQuery) use ($search) {
            $returnQuery->where('returnNo', 'ilike', "%{$search}%")
                ->orWhere('returnReason', 'ilike', "%{$search}%")
                ->orWhereHas('vendor', function ($vendorQuery) use ($search) {
                    $vendorQuery->where('display_name', 'ilike', "%{$search}%")
                        ->orWhere('legal_name', 'ilike', "%{$search}%");
                });
        });
    }

    $this->applyDateRangeFilter($request, $query, 'returnDate');

    $returns = $query->paginate($this->resolvePaginationLimit($request, 100, 500));

    return response()->json([
        'message' => 'Success',
        'data' => $returns,
    ]);
}
    

    private function bulkSyncItems(VendorReturn $vendorReturn, array $itemsData): void
{
    DB::transaction(function () use ($vendorReturn, $itemsData) {
        // Collect incoming item IDs to determine what stays
        $incomingIds = collect($itemsData)
            ->pluck('id')
            ->filter(fn($id) => is_numeric($id) && (int)$id > 0)
            ->map(fn($id) => (int)$id)
            ->toArray();

        // 1. Delete items missing from the new payload
        $vendorReturn->items()->whereNotIn('id', $incomingIds)->delete();

        // 2. Loop and update or create line entries
        foreach ($itemsData as $item) {
            $quantity = (float) ($item['quantity'] ?? 1);
            $unitPrice = (float) ($item['unitPrice'] ?? 0);
            $totalValue = $quantity * $unitPrice;

            $attributes = [
                'productId'         => $item['productId'],
                'quantity'          => $quantity,
                'uomId'             => $item['uomId'] ?? null,
                'unitPrice'         => $unitPrice,
                'totalValue'        => $totalValue,
                'batchNo'           => $item['batchNo'] ?? null,
                'lotNo'             => $item['lotNo'] ?? null,
                'defectDescription' => $item['defectDescription'] ?? null,
            ];

            // Only update if it contains a valid item ID belonging to this return
            if (!empty($item['id']) && is_numeric($item['id'])) {
                $existingItem = $vendorReturn->items()->find($item['id']);
                if ($existingItem) {
                    $existingItem->update($attributes);
                    continue;
                }
            }
            
            // Otherwise create clean new record line
            $vendorReturn->items()->create($attributes);
        }

        // 3. Recalculate everything precisely in one single pass
        $vendorReturn->update([
            'totalItems' => $vendorReturn->items()->count(),
            'totalQty'   => $vendorReturn->items()->sum('quantity'),
            'totalValue' => $vendorReturn->items()->sum('totalValue'),
        ]);
    });
}

    /**
     * Store a newly created resource in storage.
     */
        public function store(Request $request)
        {
            $request->validate([
                'sectorId' => 'required|exists:sectors,id',
                'vendorId' => 'required|exists:vendors,id',
                'grnId' => 'nullable|exists:goods_receive_notes,id',
                'returnDate' => 'required|date',
                'returnReason' => 'required|in:defective,damaged,wrong_item,excess_quantity,quality_issue,warranty_claim,other',
                'items' => 'required|array|min:1',
                'items.*.productId' => 'required|exists:products,id',
                'items.*.quantity' => 'required|numeric|min:0.0001',
                'items.*.uomId' => 'nullable|exists:units,id',
            ]);

            $sector = Sector::findOrFail($request->sectorId);

            $vendorReturn = DB::transaction(function () use ($request, $sector) {
                $vr = VendorReturn::query()->create([
                    'returnNo' => VendorReturn::generateReturnNo(),
                    'companyId' => $sector->companyId,
                    'sectorId' => $request->sectorId,
                    'vendorId' => $request->vendorId,
                    'grnId' => $request->grnId,
                    'poId' => $request->poId,
                    'returnDate' => $request->returnDate,
                    'returnReason' => $request->returnReason,
                    'description' => $request->description,
                    'expectedResolution' => $request->expectedResolution,
                    'remarks' => $this->remarksWithAutoReturnNote($request),
                    'createdBy' => auth()->id(),
                ]);

                // Process items inside the initial transaction
                $this->bulkSyncItems($vr, $request->input('items', []));

                return $vr;
            });

            return response()->json([
                'message' => 'Vendor Return created successfully',
                'data' => $vendorReturn->fresh(['vendor', 'sector', 'company', 'items.product']),
            ], 201);
        }

    public function createFromQc(QcInspection $qcInspection)
    {
        $vendorReturn = $this->vendorReturnService->createFromQcInspection($qcInspection);

        return response()->json([
            'message' => 'Vendor Return created from QC',
            'data' => $vendorReturn->load(['items.product', 'vendor', 'sector', 'company']),
        ], 201);
    }

    /**
     * Display the specified resource.
     */
        public function show(VendorReturn $vendorReturn)
        {
            $vendorReturn->load(['items.product', 'items.unit', 'vendor', 'sector', 'company', 'grn.items.product', 'creator', 'approvedByUser']);

            return response()->json([
                'data' => $vendorReturn,
            ]);
        }

    /**
     * Update the specified resource in storage.
     */
        public function update(Request $request, VendorReturn $vendorReturn)
{
    if ($vendorReturn->status !== 'draft') {
        throw ValidationException::withMessages([
            'status' => ['Only draft returns can be updated.'],
        ]);
    }

    $request->validate([
        'sectorId' => 'sometimes|exists:sectors,id',
        'vendorId' => 'sometimes|exists:vendors,id',
        'grnId' => 'nullable|exists:goods_receive_notes,id',
        'returnDate' => 'sometimes|date',
        'returnReason' => 'sometimes|in:defective,damaged,wrong_item,excess_quantity,quality_issue,warranty_claim,other',
        'expectedResolution' => 'nullable|in:credit_note,replacement,refund,repair',

        'items' => 'nullable|array',
        'items.*.id' => 'nullable|integer',
        'items.*.productId' => 'required|exists:products,id',
        'items.*.quantity' => 'required|numeric|min:0.0001',
        'items.*.uomId' => 'nullable|exists:units,id',
        'items.*.unitPrice' => 'nullable|numeric|min:0',
        'items.*.batchNo' => 'nullable|string',
        'items.*.lotNo' => 'nullable|string',
        'items.*.defectDescription' => 'nullable|string',
    ]);

    $this->authorizeAutoReturn($request);
    if ($request->has('remarks') || $request->boolean('autoReturn')) {
    $updates['remarks'] = $this->remarksWithAutoReturnNote($request);
}
    DB::transaction(function () use ($request, $vendorReturn) {

        $updates = $request->only([
            'sectorId',
            'vendorId',
            'grnId',
            'returnDate',
            'returnReason',
            'description',
            'expectedResolution',
            'remarks',
        ]);

        if (
            array_key_exists('sectorId', $updates)
            && $updates['sectorId']
        ) {
            $updates['companyId'] =
                Sector::findOrFail($updates['sectorId'])->companyId;
        }

        $vendorReturn->update($updates);

        if ($request->has('items')) {

            $submittedIds = collect($request->items)
                ->pluck('id')
                ->filter()
                ->values()
                ->toArray();

            // Delete removed lines
            VendorReturnItem::where('returnId', $vendorReturn->id)
                ->when(
                    count($submittedIds) > 0,
                    fn($q) => $q->whereNotIn('id', $submittedIds),
                    fn($q) => $q
                )
                ->delete();

            foreach ($request->items as $line) {

                $payload = [
                    'productId' => $line['productId'],
                    'quantity' => $line['quantity'],
                    'uomId' => $line['uomId'] ?? null,
                    'unitPrice' => $line['unitPrice'] ?? 0,
                    'totalValue' =>
                        (float)($line['quantity'] ?? 0)
                        * (float)($line['unitPrice'] ?? 0),
                    'batchNo' => $line['batchNo'] ?? null,
                    'lotNo' => $line['lotNo'] ?? null,
                    'defectDescription' =>
                        $line['defectDescription'] ?? null,
                ];

                if (!empty($line['id'])) {

                    VendorReturnItem::where('id', $line['id'])
                        ->where('returnId', $vendorReturn->id)
                        ->update($payload);

                } else {

                    VendorReturnItem::create([
                        'returnId' => $vendorReturn->id,
                        ...$payload,
                    ]);
                }
            }

            $this->recalculateSummary($vendorReturn);
        }
    });

    return response()->json([
        'message' => 'Vendor Return updated',
        'data' => $vendorReturn->fresh([
            'items.product',
            'vendor',
            'sector',
            'company',
            'grn.items.product',
            'creator',
            'approvedByUser',
        ]),
    ]);
}

    /**
     * Remove the specified resource from storage.
     */
    public function destroy(VendorReturn $vendorReturn)
    {
        if ($vendorReturn->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft vendor returns can be deleted.'],
            ]);
        }

        $vendorReturn->delete();

        return response()->json(['message' => 'Vendor return deleted']);
    }

   public function addItem(Request $request, VendorReturn $vendorReturn)
    {
        if ($vendorReturn->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Items can only be added while the vendor return is in draft.'],
            ]);
        }

        $request->validate([
            'productId' => 'required|exists:products,id',
            'quantity' => 'required|numeric|min:0.0001',
            'uomId' => 'nullable|exists:units,id',
            'unitPrice' => 'nullable|numeric|min:0',
        ]);

        $item = DB::transaction(function () use ($request, $vendorReturn) {
            $item = VendorReturnItem::query()->create([
                'returnId'          => $vendorReturn->id,
                'productId'         => $request->productId,
                'uomId'             => $request->uomId,
                'quantity'          => $request->quantity,
                'unitPrice'         => $request->unitPrice ?? 0,
                'totalValue'        => (float)$request->quantity * (float)($request->unitPrice ?? 0),
                'batchNo'           => $request->batchNo,
                'lotNo'             => $request->lotNo,
                'defectDescription' => $request->defectDescription,
            ]);

            $this->recalculateSummary($vendorReturn);

            return $item;
        });

        return response()->json(['message' => 'Item added', 'data' => $item->load('product')]);
    }

    public function updateItem(Request $request, VendorReturn $vendorReturn, VendorReturnItem $item)
    {
        if ($vendorReturn->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Items can only be updated while the vendor return is in draft.'],
            ]);
        }

        if ((int) $item->returnId !== (int) $vendorReturn->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this vendor return.'],
            ]);
        }

        $request->validate([
            'productId' => 'sometimes|exists:products,id',
            'quantity' => 'sometimes|numeric|min:0.0001',
            'uomId' => 'nullable|exists:units,id',
            'unitPrice' => 'nullable|numeric|min:0',
            'lotNo' => 'nullable|string',
            'batchNo' => 'nullable|string',
        ]);

        $quantity = (float) ($request->quantity ?? $item->quantity);
        $unitPrice = (float) ($request->unitPrice ?? $item->unitPrice ?? 0);

        // FIX: Assign variables explicitly using snake_case properties to bypass fillable arrays
        $item->productId        = $request->productId ?? $item->productId;
        $item->uomId             = $request->uomId ?? $item->uomId;
        $item->quantity          = $quantity;
        $item->unitPrice         = $unitPrice;
        $item->totalValue        = $quantity * $unitPrice;
        $item->batchNo           = $request->batchNo ?? $item->batchNo;
        $item->lotNo             = $request->lotNo ?? $item->lotNo;
        $item->defectDescription = $request->defectDescription ?? $item->defectDescription;
        $item->save();

        $this->recalculateSummary($vendorReturn);

        return response()->json(['message' => 'Item updated', 'data' => $item->load('product')]);
    }

     public function removeItem(VendorReturn $vendorReturn, VendorReturnItem $item)
    {
        if ($vendorReturn->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Items can only be removed while the vendor return is in draft.'],
            ]);
        }

        if ((int) $item->returnId !== (int) $vendorReturn->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this vendor return.'],
            ]);
        }

        $item->delete();
        $this->recalculateSummary($vendorReturn);

        return response()->json(['message' => 'Item removed']);
    }

    public function submit(VendorReturn $vendorReturn)
    {
        if ($vendorReturn->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft vendor returns can be submitted.'],
            ]);
        }

        if ($vendorReturn->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one item before submitting the vendor return.'],
            ]);
        }

        $vendorReturn = $this->vendorReturnService->submit($vendorReturn);

        return response()->json(['message' => 'Submitted for approval', 'data' => $vendorReturn->fresh('items')]);
    }

    // public function approve(VendorReturn $vendorReturn)
    // {
    //     if ($vendorReturn->status !== 'pending_approval') {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only pending approval vendor returns can be approved.'],
    //         ]);
    //     }

    //     if ($vendorReturn->items()->count() === 0) {
    //         throw ValidationException::withMessages([
    //             'items' => ['Add at least one item before approving the vendor return.'],
    //         ]);
    //     }

    //     $this->vendorReturnService->approve($vendorReturn->fresh('items'), (int) auth()->id());

    //     return response()->json(['message' => 'Approved successfully', 'data' => $vendorReturn->fresh('items')]);
    // }


    public function approve(VendorReturn $vendorReturn)
    {
        if ($vendorReturn->status !== 'pending_approval') {
            throw ValidationException::withMessages([
                'status' => ['Only pending approval vendor returns can be approved.'],
            ]);
        }

        if ($vendorReturn->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one item before approving the vendor return.'],
            ]);
        }

         $this->vendorReturnService->approve($vendorReturn->fresh('items'), (int) auth()->id());

        $salesSync = null;
        try {
            $salesSync = $this->returnSalesSync->syncOnApprove($vendorReturn->fresh(['grn','items']));
        } catch (\Throwable $e) {
            Log::warning('Vendor return ledger sync failed', ['returnId' => $vendorReturn->id, 'error' => $e->getMessage()]);
            $salesSync = ['ok' => false, 'message' => $e->getMessage()];
        }

        return response()->json([
            'message'    => 'Approved successfully',
            'data'       => $vendorReturn->fresh('items'),
            'sales_sync' => $salesSync,
        ]);
    }



    public function receiveReplacement(Request $request, VendorReturn $vendorReturn)
    {
        $validated = $request->validate([
            'quantity' => 'nullable|numeric|min:0.0001',
            'batchNo' => 'nullable|string',
            'lotNo' => 'nullable|string',
            'replacementGrnId' => 'nullable|exists:goods_receive_notes,id',
            'returnDestination' => 'nullable|in:source_sector,main_inventory',
            'mainSectorId' => 'nullable|exists:sectors,id',
        ]);

        $vendorReturn = $this->vendorReturnService->receiveReplacement(
            $vendorReturn->fresh('items'),
            $validated,
            (int) auth()->id(),
        );

        return response()->json([
            'message' => 'Replacement received into stock',
            'data' => $vendorReturn->fresh(['items', 'replacementGrn', 'replacementMainSector']),
        ]);
    }

    // public function ship(Request $request, VendorReturn $vendorReturn)
    // {
    //     if ($vendorReturn->status !== 'approved') {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only approved vendor returns can be shipped.'],
    //         ]);
    //     }

    //     $vendorReturn->ship($request->shipmentMethod, $request->trackingNo);

    //     return response()->json(['message' => 'Shipped successfully', 'data' => $vendorReturn->fresh('items')]);
    // }


    public function ship(Request $request, VendorReturn $vendorReturn)
    {
        if (! in_array($vendorReturn->status, ['approved', 'pending_pickup'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only approved vendor returns can be shipped.'],
            ]);
        }

        $request->validate([
            'shipmentMethod' => 'required|string',
            'trackingNo' => 'required|string',
        ]);

        $vendorReturn->update([
            'status' => 'shipped',
            'shipmentMethod' => $request->shipmentMethod,
            'trackingNo' => $request->trackingNo,
            'shipmentDate' => now(),
        ]);

        return response()->json(['data' => $vendorReturn]);
    }

    public function markReceivedByVendor(VendorReturn $vendorReturn)
    {
        if ($vendorReturn->status !== 'shipped') {
            throw ValidationException::withMessages([
                'status' => ['Only shipped vendor returns can be marked as received by the vendor.'],
            ]);
        }

        $vendorReturn->update([
            'status' => 'received_by_vendor',
            'vendorReceivedDate' => now(),
        ]);

        return response()->json(['message' => 'Marked as received by vendor', 'data' => $vendorReturn->fresh('items')]);
    }

    public function linkCreditNote(VendorReturn $vendorReturn, CreditNote $creditNote)
    {
        if (!in_array($vendorReturn->status, ['received_by_vendor', 'shipped'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Credit notes can only be linked after the return has shipped to the vendor.'],
            ]);
        }

        $vendorReturn->linkCreditNote($creditNote->id);

        return response()->json(['message' => 'Credit note linked', 'data' => $vendorReturn->fresh('items')]);
    }

    public function close(VendorReturn $vendorReturn)
    {
        if (! in_array($vendorReturn->status, ['credit_received', 'replacement_received', 'received_by_vendor'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only resolved vendor returns can be closed.'],
            ]);
        }

        $vendorReturn = $this->vendorReturnService->close($vendorReturn);

        return response()->json(['message' => 'Vendor return closed', 'data' => $vendorReturn->fresh('items')]);
    }

    public function cancel(VendorReturn $vendorReturn)
    {
        if (in_array($vendorReturn->status, ['shipped', 'received_by_vendor', 'credit_received', 'replacement_received', 'closed'], true)) {
            throw ValidationException::withMessages([
                'status' => ['This vendor return can no longer be cancelled.'],
            ]);
        }

        $vendorReturn->cancel();
        try {
            $this->returnSalesSync->reverseOnCancel($vendorReturn->fresh());
        } catch (Throwable $e) {
            Log::warning('Vendor return ledger reversal failed', ['returnId' => $vendorReturn->id, 'error' => $e->getMessage()]);
        }

        return response()->json(['message' => 'Cancelled successfully', 'data' => $vendorReturn->fresh('items')]);
    }




    public function byVendor(Vendor $vendor)
    {
        $returns = VendorReturn::where('vendorId', $vendor->id)->latest()->get();

        return response()->json(['data' => $returns]);
    }

    public function analytics(Request $request)
    {
        $data = VendorReturn::selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->get();

        return response()->json(['data' => $data]);
    }

    public function print(VendorReturn $vendorReturn)
    {
        $vendorReturn->load(['items.product', 'vendor']);

        return response()->json([
            'data' => $vendorReturn
        ]);
    }


    public function stockAvailability(Request $request, VendorReturnAvailabilityService $availability)
    {
        $data = $request->validate([
            'sectorId'     => 'required|exists:sectors,id',
            'productId'    => 'required|exists:products,id',
            'vendorId'     => 'nullable|exists:vendors,id',
            'returnReason' => 'nullable|string',
        ]);

        return response()->json(['data' => $availability->forProduct(
            (int) $data['sectorId'],
            (int) $data['productId'],
            isset($data['vendorId']) ? (int) $data['vendorId'] : null,
            $data['returnReason'] ?? null,
        )]);
    }


    private function recalculateSummary(VendorReturn $vendorReturn): void
    {
        $vendorReturn->update([
            'totalItems' => $vendorReturn->items()->count(),
            'totalQty' => $vendorReturn->items()->sum('quantity'),
            'totalValue' => $vendorReturn->items()->sum('totalValue'),
        ]);
    }

    public function syncLedger(VendorReturn $vendorReturn)
    {
        if (in_array($vendorReturn->status, ['draft', 'pending_approval', 'cancelled'], true)) {
            throw ValidationException::withMessages(['status' => ['Return is not approved.']]);
        }

        return response()->json($this->returnSalesSync->syncOnApprove($vendorReturn->fresh(['grn', 'items'])));
    }

    private function authorizeAutoReturn(Request $request): void
    {
        if (! $request->boolean('autoReturn')) {
            return;
        }

        $user = $request->user();

        // Super admin bypass. Replace this line with the check you use elsewhere.
        $isSuperAdmin = method_exists($user, 'hasRole')
            && $user->hasRole(['super-admin', 'Super Admin', 'superadmin']);

        if (! $isSuperAdmin && ! $user->can('vendor_return_price.autoReturn')) {
            abort(403, 'You do not have permission to use Auto Return.');
        }
    }

    private function remarksWithAutoReturnNote(Request $request): ?string
    {
        $remarks = $request->input('remarks');

        if (! $request->boolean('autoReturn')) {
            return $remarks;
        }

        return trim(($remarks ? $remarks . "\n" : '') . '[Auto return] stock drawn from other batches/vendors.');
    }

}
