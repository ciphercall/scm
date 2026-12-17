<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Concerns\ValidatesStockReturnDestination;
use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use App\Models\Warranty;
use App\Models\Product;
use App\Models\WarrantyClaim;
use App\Models\UserActivity;
use Carbon\Carbon;
use App\Services\WarrantyClaimStockService;
use Illuminate\Validation\ValidationException;

class WarrantyController extends Controller
{
    use ValidatesStockReturnDestination;

    public function __construct(
        private WarrantyClaimStockService $warrantyClaimStockService
    ) {
    }

    //   List Warranties
    
    public function index(Request $request)
    {
        $query = Warranty::with(['product', 'vendor', 'creator']);

        if ($request->filled('sectorId')) {
            $sectorId = $request->input('sectorId');
            $query->whereHas('grn', fn ($grnQuery) => $grnQuery->where('sectorId', $sectorId));
        }

        // Product filter works two ways: pick an individual product
        // directly, or narrow by category -> sub-category -> child-category.
        if ($request->filled('productId')) {
            $query->where('productId', $request->input('productId'));
        } elseif ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId')) {
            $categoryId = $request->input('categoryId');
            $subCategoryId = $request->input('subCategoryId');
            $childCategoryId = $request->input('childCategoryId');

            $query->whereHas('product', function ($productQuery) use ($categoryId, $subCategoryId, $childCategoryId) {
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

        if ($request->vendorId) {
            $query->where('vendorId', $request->vendorId);
        }

        if ($request->status) {
            $query->where('status', $request->status);
        }

        if ($request->search) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('serialNo', 'ilike', "%{$search}%")
                  ->orWhere('batchNo', 'ilike', "%{$search}%")
                  ->orWhere('assetTag', 'ilike', "%{$search}%")
                  ->orWhereHas('product', fn ($pq) => $pq->where('productName', 'ilike', "%{$search}%"))
                  ->orWhereHas('vendor', function ($vq) use ($search) {
                      $vq->where('display_name', 'ilike', "%{$search}%")
                         ->orWhere('legal_name', 'ilike', "%{$search}%")
                         ->orWhere('vendor_code', 'ilike', "%{$search}%");
                  });
            });
        }

        if ($request->expiringDays) {
            $query->whereBetween('warrantyEndDate', [
                now(),
                now()->addDays((int) $request->expiringDays)
            ]);
        }

        $this->applyDateRangeFilter($request, $query, 'warrantyEndDate');

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $warranties = $query->latest()->paginate($limit);

        return response()->json([
            'message' => 'Success!',
            'data' => $warranties->items(),
            'meta' => $this->paginationMeta($warranties),
        ], 200);
    }

    //   Store Warranty
    
    public function store(Request $request)
    {
        try {

            $request->validate([
                'companyId' => 'nullable|exists:companies,id',
                'productId' => 'required|exists:products,id',
                'vendorId' => 'required|exists:vendors,id',
                'purchaseDate' => 'required|date',
                'warrantyMonths' => 'required|integer|min:1',
                'warrantyType' => 'nullable|string',
            ]);

            DB::beginTransaction();

            $warranty = new Warranty();

            $warranty->companyId = $request->companyId ?? Product::find($request->productId)?->companyId;
            $warranty->productId = $request->productId;
            $warranty->vendorId  = $request->vendorId;
            $warranty->poId      = $request->poId;
            $warranty->grnId     = $request->grnId;

            $warranty->serialNo  = $request->serialNo;
            $warranty->batchNo   = $request->batchNo;
            $warranty->assetTag  = $request->assetTag;

            $warranty->purchaseDate       = $request->purchaseDate;
            $warranty->warrantyStartDate  = $request->warrantyStartDate ?? $request->purchaseDate;
            $warranty->warrantyMonths     = $request->warrantyMonths;

            $warranty->warrantyEndDate =
                Carbon::parse($warranty->warrantyStartDate)
                ->addMonths((int) $warranty->warrantyMonths);

            $warranty->warrantyType = $request->warrantyType ?? 'manufacturer';
            $warranty->coverageDetails = $request->coverageDetails;
            $warranty->exclusions = $request->exclusions;
            $warranty->terms = $request->terms;

            $warranty->vendorContact = $request->vendorContact;
            $warranty->serviceCenter = $request->serviceCenter;
            $warranty->serviceCenterPhone = $request->serviceCenterPhone;

            $warranty->status = Carbon::parse($warranty->warrantyEndDate)->isPast() ? 'expired' : 'active';
            $warranty->createdBy = auth()->id();

            $warranty->save();

            UserActivity::create([
                'user_id' => auth()->id(),
                'module_name' => 'Warranty',
                'message' => 'Warranty Created Successfully',
            ]);

            DB::commit();

            return response()->json([
                'message' => 'Warranty created successfully',
                'data' => $warranty
            ], 200);

        } catch (\Exception $e) {

            DB::rollBack();
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    //   Show Warranty
    
    public function show(Warranty $warranty)
    {
        return response()->json([
            'data' => $warranty->load(['product', 'vendor', 'company', 'purchaseOrder', 'grn', 'claims', 'creator'])
        ]);
    }

    //   Update Warranty
    
    public function update(Request $request, Warranty $warranty)
    {
        try {

            $request->validate([
                'purchaseDate' => 'sometimes|date',
                'warrantyStartDate' => 'sometimes|date',
                'warrantyEndDate' => 'sometimes|date',
                'warrantyMonths' => 'sometimes|integer|min:1',
                'status' => 'sometimes|string',
            ]);

            if ($warranty->status === 'voided') {
                throw ValidationException::withMessages([
                    'status' => ['Cannot update a voided warranty.'],
                ]);
            }

            $payload = $request->all();

            if (!empty($payload['warrantyStartDate']) && !empty($payload['warrantyMonths']) && empty($payload['warrantyEndDate'])) {
                $payload['warrantyEndDate'] = Carbon::parse($payload['warrantyStartDate'])
                    ->addMonths((int) $payload['warrantyMonths'])
                    ->toDateString();
            }

            $warranty->update($payload);

            return response()->json([
                'message' => 'Warranty updated successfully',
                'data' => $warranty
            ]);

        } catch (\Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
        }
    }

    //   Destroy
    
    public function destroy(Warranty $warranty)
    {
        $warranty->delete();

        return response()->json([
            'message' => 'Warranty deleted successfully'
        ]);
    }

    //   Void Warranty
    
    public function void(Request $request, Warranty $warranty)
    {
        if ($warranty->status === 'expired') {
            throw ValidationException::withMessages([
                'status' => ['Expired warranties cannot be voided.'],
            ]);
        }

        $warranty->status = 'voided';
        $warranty->remarks = $request->remarks;
        $warranty->save();

        return response()->json([
            'message' => 'Warranty voided successfully'
        ]);
    }

    public function transfer(Request $request, Warranty $warranty)
    {
        if ($warranty->status !== 'active') {
            throw ValidationException::withMessages([
                'status' => ['Only active warranties can be transferred.'],
            ]);
        }

        $validated = $request->validate([
            'name' => 'required|string|max:255',
            'contact' => 'nullable|string|max:255',
            'remarks' => 'nullable|string',
        ]);

        $summaryParts = [
            'Transferred to: ' . trim((string) $validated['name']),
        ];

        if (!empty($validated['contact'])) {
            $summaryParts[] = 'Contact: ' . trim((string) $validated['contact']);
        }

        if (!empty($validated['remarks'])) {
            $summaryParts[] = 'Notes: ' . trim((string) $validated['remarks']);
        }

        $summary = implode(' | ', $summaryParts);
        $existingRemarks = trim((string) $warranty->remarks);

        $warranty->update([
            'status' => 'transferred',
            'remarks' => $existingRemarks === '' ? $summary : $existingRemarks . "\n" . $summary,
        ]);

        return response()->json([
            'message' => 'Warranty transferred successfully',
            'data' => $warranty->fresh(['product', 'vendor']),
        ]);
    }

    // Expiring Warranties
    
    public function expiring(Request $request)
    {
        $days = $request->days ?? 30;

        $warranties = Warranty::where('status', 'active')
            ->whereBetween('warrantyEndDate', [now(), now()->addDays($days)])
            ->get();

        return response()->json([
            'data' => $warranties
        ]);
    }

    //   By Product
    
    public function byProduct(Product $product)
    {
        return response()->json([
            'data' => $product->warranties()->with(['vendor', 'company'])->latest()->get(),
        ]);
    }

    //  By Serial
    
    public function bySerial(Request $request)
    {
        $warranty = Warranty::where('serialNo', $request->serialNo)->first();

        if (!$warranty) {
            return response()->json(['message' => 'Warranty not found'], 404);
        }

        return response()->json(['data' => $warranty]);
    }

    //  CLAIMS SECTION
    

    public function claims(Warranty $warranty)
    {
        return response()->json([
            'data' => $warranty->claims()->with(['warranty.product', 'warranty.vendor', 'creator'])->latest()->get()
        ]);
    }

    public function claimsIndex(Request $request)
    {
        $query = WarrantyClaim::query()->with(['warranty.product', 'warranty.vendor', 'creator']);

        if ($request->filled('sectorId')) {
            $sectorId = $request->input('sectorId');
            $query->whereHas('items.stock', fn ($stockQuery) => $stockQuery->where('sectorId', $sectorId));
        }

        // Product filter works two ways: pick an individual product
        // directly, or narrow by category -> sub-category -> child-category,
        // both scoped through the claim's linked warranty's product.
        if ($request->filled('productId')) {
            $productId = $request->input('productId');
            $query->whereHas('warranty', fn ($warrantyQuery) => $warrantyQuery->where('productId', $productId));
        } elseif ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId')) {
            $categoryId = $request->input('categoryId');
            $subCategoryId = $request->input('subCategoryId');
            $childCategoryId = $request->input('childCategoryId');

            $query->whereHas('warranty.product', function ($productQuery) use ($categoryId, $subCategoryId, $childCategoryId) {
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

        if ($request->status) {
            $query->where('status', $request->status);
        }

        if ($request->companyId) {
            $query->where('companyId', $request->companyId);
        }

        if ($request->warrantyId) {
            $query->where('warrantyId', $request->warrantyId);
        }

        if ($request->search) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('claimNo', 'ilike', "%{$search}%")
                  ->orWhere('issueTitle', 'ilike', "%{$search}%")
                  ->orWhereHas('warranty', function ($wq) use ($search) {
                      $wq->whereHas('product', fn ($pq) => $pq->where('productName', 'ilike', "%{$search}%"))
                         ->orWhereHas('vendor', function ($vq) use ($search) {
                             $vq->where('display_name', 'ilike', "%{$search}%")
                                ->orWhere('legal_name', 'ilike', "%{$search}%")
                                ->orWhere('vendor_code', 'ilike', "%{$search}%");
                         });
                  });
            });
        }

        $this->applyDateRangeFilter($request, $query, 'claimDate');

        $limit = $this->resolvePaginationLimit($request, 100, 500);
        $claims = $query->latest()->paginate($limit);

        return response()->json([
            'data' => $claims->items(),
            'meta' => $this->paginationMeta($claims),
        ]);
    }

  public function createClaim(Request $request, Warranty $warranty)
    {
        if ($warranty->status !== 'active') {
            throw ValidationException::withMessages([
                'status' => ['Only active warranties can accept claims.'],
            ]);
        }

        $request->validate([
            'issueTitle' => 'required|string|max:255',
            'issueDescription' => 'required|string',
            'claimType' => 'required|in:repair,replacement,refund,service',
            'claimAmount' => 'nullable|numeric|min:0',
            'issueOccurredDate' => 'nullable|date',
            'remarks' => 'nullable|string',
            'items' => 'nullable|array',
            'items.*.stockId' => 'required_with:items|integer|exists:stocks,id',
            'items.*.qty' => 'nullable|numeric|min:0.0001',
        ]);

        $claim = new WarrantyClaim();

        $claim->warrantyId = $warranty->id;
        $claim->companyId = $warranty->companyId;
        $claim->claimDate = now();

        $claim->issueTitle = $request->issueTitle;
        $claim->issueDescription = $request->issueDescription;
        $claim->issueOccurredDate = $request->issueOccurredDate;
        $claim->claimType = $request->claimType;
        $claim->claimAmount = $request->claimAmount ?? 0;
        $claim->remarks = $request->remarks;

        $claim->status = 'draft';
        $claim->createdBy = auth()->id();

        // Temporary value because claimNo is NOT NULL
        // $claim->claimNo = 'TEMP';

        // // Save first to get ID
        // $claim->save();

        // // Generate WC-2607{id}
        // $claim->claimNo = 'WC-' . now()->format('ym') . $claim->id;
        // $claim->save();
        $claim->claimNo = WarrantyClaim::generateClaimNo();
        $claim->save();

        if ($request->filled('items')) {
            $this->warrantyClaimStockService->syncItems(
                $claim,
                $request->input('items', [])
            );
        }

        return response()->json([
            'message' => 'Claim created successfully',
            'data' => $claim->fresh([
                'warranty.product',
                'warranty.vendor',
                'creator',
                'items.stock',
                'items.product',
            ]),
        ], 201);
    }
    
    public function showClaim(WarrantyClaim $warrantyClaim)
    {
        return response()->json(['data' => $warrantyClaim->load(['warranty.product', 'warranty.vendor', 'creator', 'items.stock.sector', 'items.product', 'returnItems.returnSector'])]);
    }

   public function updateClaim(Request $request, WarrantyClaim $warrantyClaim)
    {
        if ($warrantyClaim->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft warranty claims can be updated.'],
            ]);
        }

        $request->validate([
            'issueTitle' => 'sometimes|string|max:255',
            'issueDescription' => 'sometimes|string',
            'issueOccurredDate' => 'nullable|date',
            'claimType' => 'sometimes|in:repair,replacement,refund,service',
            'claimAmount' => 'nullable|numeric|min:0',
            'remarks' => 'nullable|string',
            'items' => 'nullable|array',
            'items.*.stockId' => 'required_with:items|integer|exists:stocks,id',
            'items.*.qty' => 'nullable|numeric|min:0.0001',
        ]);

        $warrantyClaim->update([
            'issueTitle' => $request->issueTitle ?? $warrantyClaim->issueTitle,
            'issueDescription' => $request->issueDescription ?? $warrantyClaim->issueDescription,
            'issueOccurredDate' => $request->issueOccurredDate ?? $warrantyClaim->issueOccurredDate,
            'claimType' => $request->claimType ?? $warrantyClaim->claimType,
            'claimAmount' => $request->claimAmount ?? $warrantyClaim->claimAmount,
            'remarks' => $request->remarks ?? $warrantyClaim->remarks,
        ]);

        if ($request->has('items')) {
            $this->warrantyClaimStockService->syncItems(
                $warrantyClaim,
                $request->input('items', [])
            );
        }

        return response()->json([
            'message' => 'Claim updated successfully',
            'data' => $warrantyClaim->fresh([
                'warranty.product',
                'warranty.vendor',
                'creator',
                'items.stock',
                'items.product',
            ]),
        ]);
    }

    public function submitClaim(WarrantyClaim $warrantyClaim)
    {
        if ($warrantyClaim->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft warranty claims can be submitted.'],
            ]);
        }

        if (!$warrantyClaim->warranty || !$warrantyClaim->warranty->canClaim()) {
            throw ValidationException::withMessages([
                'warranty' => ['The related warranty is not active.'],
            ]);
        }

        $warrantyClaim->load('items');
        if ($warrantyClaim->items->isNotEmpty()) {
            $this->warrantyClaimStockService->holdOnSubmit($warrantyClaim);
        }
        $warrantyClaim->submit();

        return response()->json(['message' => 'Claim submitted', 'data' => $warrantyClaim->fresh(['warranty.product', 'warranty.vendor', 'creator', 'items'])]);
    }

    public function acknowledgeClaim(Request $request, WarrantyClaim $warrantyClaim)
    {
        if ($warrantyClaim->status !== 'submitted') {
            throw ValidationException::withMessages([
                'status' => ['Only submitted claims can be acknowledged.'],
            ]);
        }

        $request->validate([
            'vendorTicketNo' => 'nullable|string|max:255',
            'remarks' => 'nullable|string',
        ]);

        $warrantyClaim->acknowledge($request->vendorTicketNo);
        $warrantyClaim->vendorRemarks = $request->remarks;
        $warrantyClaim->save();

        return response()->json(['message' => 'Claim acknowledged', 'data' => $warrantyClaim->fresh(['warranty.product', 'warranty.vendor', 'creator'])]);
    }

    public function startProcessingClaim(WarrantyClaim $warrantyClaim)
    {
        if ($warrantyClaim->status !== 'acknowledged') {
            throw ValidationException::withMessages([
                'status' => ['Only acknowledged claims can be marked in process.'],
            ]);
        }

        $warrantyClaim->startProcessing();

        return response()->json(['message' => 'Claim marked in process', 'data' => $warrantyClaim->fresh(['warranty.product', 'warranty.vendor', 'creator'])]);
    }

    public function completeClaim(Request $request, WarrantyClaim $warrantyClaim)
    {
        if (!in_array($warrantyClaim->status, ['acknowledged', 'in_process'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only acknowledged claims can be completed.'],
            ]);
        }

        $payload = $request->validate([
            'resolution' => 'required|in:repaired,replaced,refunded,pending',
            'approvedAmount' => 'nullable|numeric|min:0',
            'resolutionDetails' => 'nullable|string',
            'returnDestination' => 'nullable|in:source_sector,main_inventory',
            'mainSectorId' => 'nullable|exists:sectors,id',
            'items' => 'nullable|array',
            'items.*.id' => 'required_with:items|integer',
            'items.*.returnQty' => 'nullable|numeric|min:0.0001',
            'items.*.returnDestination' => 'nullable|in:source_sector,main_inventory',
            'items.*.mainSectorId' => 'nullable|exists:sectors,id',
            'items.*.remarks' => 'nullable|string',
        ]);

        $warrantyClaim->load('items');
        $warrantyClaim->complete($payload['resolution'], (float) ($payload['approvedAmount'] ?? 0));
        $warrantyClaim->resolutionDetails = $payload['resolutionDetails'] ?? null;
        $warrantyClaim->save();
        if ($warrantyClaim->items->isNotEmpty()) {
            $this->warrantyClaimStockService->releaseHold(
                $warrantyClaim,
                true,
                collect($payload)->only(['returnDestination', 'mainSectorId', 'items'])->all(),
                (int) auth()->id()
            );
        }

        return response()->json(['message' => 'Claim completed', 'data' => $warrantyClaim->fresh(['warranty.product', 'warranty.vendor', 'creator', 'items', 'returnItems.returnSector'])]);
    }

    public function rejectClaim(Request $request, WarrantyClaim $warrantyClaim)
    {
        if ($warrantyClaim->status === 'completed') {
            throw ValidationException::withMessages([
                'status' => ['Completed claims cannot be rejected.'],
            ]);
        }

        $payload = $request->validate([
            'remarks' => 'required|string',
            'returnDestination' => 'nullable|in:source_sector,main_inventory',
            'mainSectorId' => 'nullable|exists:sectors,id',
            'items' => 'nullable|array',
            'items.*.id' => 'required_with:items|integer',
            'items.*.returnQty' => 'nullable|numeric|min:0.0001',
            'items.*.returnDestination' => 'nullable|in:source_sector,main_inventory',
            'items.*.mainSectorId' => 'nullable|exists:sectors,id',
            'items.*.remarks' => 'nullable|string',
        ]);

        $warrantyClaim->load('items');
        $warrantyClaim->reject($payload['remarks']);
        if ($warrantyClaim->items->isNotEmpty()) {
            $this->warrantyClaimStockService->releaseHold(
                $warrantyClaim,
                true,
                collect($payload)->only(['returnDestination', 'mainSectorId', 'items'])->all(),
                (int) auth()->id()
            );
        }

        return response()->json(['message' => 'Claim rejected', 'data' => $warrantyClaim->fresh(['warranty.product', 'warranty.vendor', 'creator', 'items', 'returnItems.returnSector'])]);
    }

    public function cancelClaim(Request $request, WarrantyClaim $warrantyClaim)
    {
        if ($warrantyClaim->status === 'completed') {
            throw ValidationException::withMessages([
                'status' => ['Completed claims cannot be cancelled.'],
            ]);
        }

        $validated = $request->validate([
            'remarks' => 'required|string',
            'returnDestination' => 'nullable|in:source_sector,main_inventory',
            'mainSectorId' => 'nullable|exists:sectors,id',
            'items' => 'nullable|array',
            'items.*.id' => 'required_with:items|integer',
            'items.*.returnQty' => 'nullable|numeric|min:0.0001',
            'items.*.returnDestination' => 'nullable|in:source_sector,main_inventory',
            'items.*.mainSectorId' => 'nullable|exists:sectors,id',
            'items.*.remarks' => 'nullable|string',
        ]);

        $existingRemarks = trim((string) $warrantyClaim->remarks);
        $cancellationNote = 'Cancellation reason: ' . trim((string) $validated['remarks']);

        $warrantyClaim->remarks = $existingRemarks === ''
            ? $cancellationNote
            : $existingRemarks . "\n" . $cancellationNote;
        $warrantyClaim->load('items');
        $warrantyClaim->cancel();
        if ($warrantyClaim->items->isNotEmpty()) {
            $this->warrantyClaimStockService->releaseHold(
                $warrantyClaim,
                true,
                collect($validated)->only(['returnDestination', 'mainSectorId', 'items'])->all(),
                (int) auth()->id()
            );
        }

        return response()->json(['message' => 'Claim cancelled', 'data' => $warrantyClaim->fresh(['warranty.product', 'warranty.vendor', 'creator', 'items', 'returnItems.returnSector'])]);
    }

    //  Analytics
    
    public function analytics(Request $request)
    {
        $data = [
            'total' => Warranty::count(),
            'active' => Warranty::where('status', 'active')->count(),
            'expired' => Warranty::where('status', 'expired')->count(),
            'voided' => Warranty::where('status', 'voided')->count(),
            'expiringSoon' => Warranty::whereBetween('warrantyEndDate', [
                now(),
                now()->addDays(30)
            ])->count()
        ];

        return response()->json(['data' => $data]);
    }

    //  Print
    
    public function print(Warranty $warranty)
    {
        return response()->json([
            'data' => $warranty->load(['product', 'vendor', 'claims'])
        ]);
    }
}