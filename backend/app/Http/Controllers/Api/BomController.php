<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\BomService;
use App\Models\Bom;
use App\Models\BomItem;
use App\Models\Product;
use App\Models\BomVersion;
use App\Models\UserManagesSectors;
use App\Traits\SectorFilter;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Exception;

class BomController extends Controller
{
    use SectorFilter;

    private $bomService;

    public function __construct(BomService $bomService)
    {
        $this->bomService = $bomService;
    }

    private function activeUnitExistsRule(): \Illuminate\Validation\Rules\Exists
    {
        return Rule::exists('units', 'name')->where(function ($query) {
            $query->where(function ($q) {
                $q->where('status', 'active')
                    ->orWhereNull('status')
                    ->orWhere('status', '');
            });
        });
    }

    private function bomOutputUomRules(): array
    {
        return [
            'outputUom' => ['nullable', 'string', $this->activeUnitExistsRule()],
        ];
    }

    private function bomItemUomRules(): array
    {
        return [
            'uom' => ['nullable', 'string', $this->activeUnitExistsRule()],
        ];
    }

    // Lightweight selector for BOM dropdowns; avoids full row + items hydration
    public function selector(Request $request)
    {
        $query = Bom::query()
            ->leftJoin('products as p', 'p.id', '=', 'boms.productId')
            ->leftJoin('categories as c', 'c.id', '=', 'p.categoryId')
            ->leftJoin('sub_categories as sc', 'sc.id', '=', 'p.subCategoryId')
            ->select(
                'boms.id',
                'boms.companyId',
                'boms.productId',
                'boms.bomNo',
                'boms.name',
                'boms.version',
                'boms.outputQty',
                'boms.outputUom',
                'boms.bomType',
                'boms.bomCategory',
                'boms.status',
                'p.productName as productName',
                'p.productId as productCode',
                'c.name as categoryName',
                'sc.subCategoryName as subCategoryName'
            );

        if ($request->companyId) {
            $query->where('boms.companyId', $request->companyId);
        }

        if ($request->productId) {
            $query->where('boms.productId', $request->productId);
        }

        // scope=feed|other splits Finished Feed BOMs from all others.
        $this->bomService->applyScope($query, $request->input('scope'), 'boms.productId');

        $statuses = $request->input('status');
        if ($statuses) {
            $statuses = is_array($statuses) ? $statuses : explode(',', (string) $statuses);
            $statuses = array_filter(array_map('trim', $statuses));
            if (! empty($statuses)) {
                $query->whereIn('boms.status', $statuses);
            }
        }

        // The selector feeds both the BOM-number and finished-product filters.
        // Keep a generous, bounded limit so older BOM products are not omitted.
        $limit = min(max((int) $request->input('limit', 5000), 1), 10000);
        $boms = $query->orderByDesc('boms.id')->limit($limit)->get();

        return response()->json([
            'message' => 'Success!',
            'data' => $boms,
        ], 200);
    }

    // bomAdvisor: prior formulation + history for a finished good, so the
    // Create BOM form can auto-populate components and show BOM history.
    // NOTE: register this route ABOVE any GET boms/{id} route, e.g.
    //   Route::get('boms/advisor', [BomController::class, 'advisor']);
    // placed before Route::get('boms/{id}', ...) so "advisor" isn't
    // swallowed as an {id} parameter.
    public function advisor(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'productId' => 'required|integer|exists:products,id',
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        $advisor = $this->bomService->getAdvisor((int) $request->input('productId'));

        return response()->json([
            'message' => 'BOM advisor data fetched successfully',
            'data' => $advisor,
        ], 200);
    }


    // Stock filter for the Create BOM form: on-hand qty of the given materials in one sector.
    // Read-only — nothing here is stored on the BOM.
    // NOTE: register ABOVE Route::get('boms/{id}', ...):
    //   Route::get('boms/sector-stock', [BomController::class, 'sectorStock']);
    public function sectorStock(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'sectorId' => 'required|integer|exists:sectors,id',
            'companyId' => 'nullable|integer|exists:companies,id',
            'productIds' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        $sectorId = (int) $request->input('sectorId');
        $userId = auth()->id();

        // Non-admins may only look at sectors they manage.
        if (! $this->adminFilter($userId)) {
            $allowed = UserManagesSectors::where('userId', $userId)->where('sectorId', $sectorId)->exists();
            if (! $allowed) {
                return response()->json(['message' => 'You do not have access to this sector.'], 403);
            }
        }

        $productIds = array_values(array_unique(array_filter(
            array_map('intval', explode(',', (string) $request->input('productIds')))
        )));

        return response()->json([
            'message' => 'Success!',
            'data' => (object) $this->bomService->getSectorMaterialStock(
                $sectorId,
                $productIds,
                $request->filled('companyId') ? (int) $request->input('companyId') : null
            ),
        ], 200);
    }

    private function orderByStatusPriority($query, string $column = 'status')
    {
        return $query->orderByRaw(
            "CASE
                WHEN LOWER(COALESCE({$column}, '')) = 'inactive' THEN 2
                WHEN LOWER(COALESCE({$column}, '')) = 'active'   THEN 1
                ELSE 0
            END ASC"
        );
    }

    // List all BOMs (with optional filters)

    public function index(Request $request)
    {
        $with = [
            // isSecretCode/secretCode included so the frontend's secret-name
            // reveal toggle (bom.viewSecretName permission) has the real
            // product name to show for permitted users.
            'product:id,productName,productId,categoryId,subCategoryId,childCategoryId,isSecretCode,secretCode,overHeadCost',
            'creator:id,name,username',
            'updater:id,name,username',
            'submitter:id,name,username',
            'approver:id,name,username',
        ];

        if ($request->boolean('withItems')) {
            // basePrice is required so the BOM list's "Running unit/total
            // cost" columns (today's price vs. the price baked into the
            // recipe) aren't stuck at ৳0.
            $with[] = 'items.product:id,productName,productId,basePrice,isSecretCode,secretCode,overHeadCost';
            $with[] = 'company';
        }

        $query = Bom::query()->with($with);
        

        if ($request->companyId) {
            $query->where('companyId', $request->companyId);
        }

        if ($request->status) {
            $query->where('status', $request->status);
        }

        if ($request->productId) {
            $query->where('productId', $request->productId);
        }

        // scope=feed|other splits Finished Feed BOMs from all others.
        $this->bomService->applyScope($query, $request->input('scope'), 'boms.productId');

        // BOM No — partial, case-insensitive match
        if ($request->filled('bomNo')) {
            $query->where('bomNo', 'ilike', '%' . trim((string) $request->input('bomNo')) . '%');
        }

        // BOM Type / BOM Category — exact match dropdown filters
        if ($request->filled('bomType')) {
            $query->where('bomType', $request->input('bomType'));
        }

        if ($request->filled('bomCategory')) {
            $query->where('bomCategory', $request->input('bomCategory'));
        }

        // Effective date range — filters against boms.effectiveFrom
        if ($request->filled('startDate')) {
            $query->whereDate('effectiveFrom', '>=', $request->input('startDate'));
        }

        if ($request->filled('endDate')) {
            $query->whereDate('effectiveFrom', '<=', $request->input('endDate'));
        }

        // Product hierarchy — filters via the related finished-good product
        if ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId')) {
            $query->whereHas('product', function ($productQuery) use ($request) {
                if ($request->filled('categoryId')) {
                    $productQuery->where('categoryId', $request->input('categoryId'));
                }
                if ($request->filled('subCategoryId')) {
                    $productQuery->where('subCategoryId', $request->input('subCategoryId'));
                }
                if ($request->filled('childCategoryId')) {
                    $productQuery->where('childCategoryId', $request->input('childCategoryId'));
                }
            });
        }

       $limit = $this->resolvePaginationLimit($request, 100, 500);

        $boms = $this->orderByStatusPriority($query, 'boms.status')
            ->orderByDesc('boms.created_at')
            ->orderByDesc('boms.id')
            ->paginate($limit);
            
        return response()->json([
            'message' => 'Success!',
            'data' => $boms->items(),
            'meta' => $this->paginationMeta($boms),
        ], 200);
    }



    // Create BOM
    public function store(Request $request)
    {
        $validator = Validator::make($request->all(), array_merge([
            'companyId' => 'required|integer|exists:companies,id',
            'productId' => 'required|integer|exists:products,id',
            'name' => 'required|string',
            'description' => 'nullable|string',
            'outputQty' => 'nullable|numeric|min:0',
            'bomType' => 'nullable|in:manufacturing,assembly,kit,phantom,template',
            'bomCategory' => 'nullable|string|in:Finished Feed,Engineering,General,Wood Works,Interior',
            'bomAdvisor' => 'nullable|string|max:255',
            'effectiveFrom' => 'nullable|date',
            'effectiveTo' => 'nullable|date|after_or_equal:effectiveFrom',
            'routingSteps' => 'nullable|array',
            'standardHours' => 'nullable|numeric|min:0',
            'overheadRate' => 'nullable|numeric|min:0',
            'expectedYield' => 'nullable|numeric|min:0|max:100',
            'scrapRate' => 'nullable|numeric|min:0|max:100',
        ], $this->bomOutputUomRules()));

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        if (! $this->bomService->productMatchesScope((int) $request->input('productId'), $request->input('scope'))) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => ['productId' => [$this->bomService->scopeMismatchMessage($request->input('scope'))]],
            ], 422);
        }

        try {
            // `scope` is a routing hint, not a column — never mass-assign it.
            $bom = $this->bomService->create(array_merge(
                $request->except('scope'),
                ['createdBy' => auth()->id()]
            ));

            return response()->json([
                'message' => 'BOM created successfully',
                'data' => $bom
            ], 201);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    // Show BOM details
   public function show($id)
{
    $bom = Bom::with([
        'product:id,productName,productId,isSecretCode,secretCode,overHeadCost',
        'items.product:id,productName,productId,basePrice,isSecretCode,secretCode,overHeadCost',
        'company',
    ])->find($id);

    if (!$bom) {
        return response()->json(['message' => 'BOM not found'], 404);
    }

    return response()->json([
        'message' => 'Success',
        'data' => $bom
    ], 200);
}

    // Update BOM
    public function update(Request $request, $id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        $validator = Validator::make($request->all(), array_merge([
            'companyId' => 'sometimes|integer|exists:companies,id',
            'productId' => 'sometimes|integer|exists:products,id',
            'name' => 'sometimes|string',
            'description' => 'nullable|string',
            'outputQty' => 'nullable|numeric|min:0',
            'version' => 'nullable|string',
            'bomCategory' => 'nullable|string|in:Finished Feed,Engineering,General,Wood Works,Interior',
            'bomAdvisor' => 'nullable|string|max:255',
            'effectiveFrom' => 'nullable|date',
            'effectiveTo' => 'nullable|date|after_or_equal:effectiveFrom',
            'expectedYield' => 'nullable|numeric|min:0|max:100',
            'scrapRate' => 'nullable|numeric|min:0|max:100',
            'remarks' => 'nullable|string',
        ], $this->bomOutputUomRules()));

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        $scopeProductId = (int) $request->input('productId', $bom->productId);
        if (! $this->bomService->productMatchesScope($scopeProductId, $request->input('scope'))) {
            return response()->json([
                'message' => 'Validation failed',
                'errors' => ['productId' => [$this->bomService->scopeMismatchMessage($request->input('scope'))]],
            ], 422);
        }

        try {
            $updatedBom = $this->bomService->update($bom, $request->except('scope'));
            return response()->json([
                'message' => 'BOM updated successfully',
                'data' => $updatedBom
            ], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    // Delete BOM
    public function destroy($id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        try {
            $this->bomService->delete($bom);
            return response()->json(['message' => 'BOM deleted successfully'], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    // BOM Items

    public function addItem(Request $request, $bomId)
    {
        $bom = Bom::find($bomId);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        $validator = Validator::make($request->all(), array_merge([
            'productId' => 'required|integer|exists:products,id',
            'quantity' => 'required|numeric|min:0',
            'scrapPercent' => 'nullable|numeric|min:0|max:100',
            'unitCost' => 'nullable|numeric|min:0',
        ], $this->bomItemUomRules()));

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $item = $this->bomService->addItem($bom, $request->all());
            return response()->json([
                'message' => 'BOM item added successfully',
                'data' => $item
            ], 201);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    public function updateItem(Request $request, $bomId, $itemId)
    {
        $item = BomItem::find($itemId);
        if (!$item || $item->bomId != $bomId) {
            return response()->json(['message' => 'BOM Item not found'], 404);
        }

        $validator = Validator::make($request->all(), array_merge([
            'productId' => 'sometimes|integer|exists:products,id',
            'quantity' => 'sometimes|numeric|min:0',
            'scrapPercent' => 'nullable|numeric|min:0|max:100',
            'unitCost' => 'nullable|numeric|min:0',
            'remarks' => 'nullable|string',
        ], $this->bomItemUomRules()));

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $updatedItem = $this->bomService->updateItem($item, $request->all());
            return response()->json([
                'message' => 'BOM item updated successfully',
                'data' => $updatedItem
            ], 200);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    public function removeItem($bomId, $itemId)
    {
        $item = BomItem::find($itemId);
        if (!$item || $item->bomId != $bomId) {
            return response()->json(['message' => 'BOM Item not found'], 404);
        }

        try {
            $this->bomService->removeItem($item);
            return response()->json(['message' => 'BOM item removed successfully'], 200);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    // Workflow

    public function submit($id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        try {
            $this->bomService->submit($bom);
            return response()->json(['message' => 'BOM submitted for approval'], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function approve($id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        try {
            $this->bomService->approve($bom, auth()->id());
            return response()->json(['message' => 'BOM approved successfully'], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function activate($id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        try {
            $this->bomService->activate($bom);
            return response()->json(['message' => 'BOM activated successfully'], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    public function deactivate($id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        try {
            $this->bomService->deactivate($bom);
            return response()->json(['message' => 'BOM deactivated successfully'], 200);
        } catch (Exception $e) {
            return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.');
        }
    }

    // Versions

    public function versions(Bom $bom)
    {
        // Phase H perf: column is `created_at` (snake_case); the previous
        // `createdAt` reference would error in Postgres. Composite index
        // idx_bom_versions_bomId_created keeps this seekable.
        $versions = BomVersion::where('bomId', $bom->id)->orderBy('created_at', 'desc')->get();
        return response()->json([
            'message' => 'BOM versions fetched successfully',
            'data' => $versions
        ], 200);
    }

    public function createVersion(Request $request, $id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        $validator = Validator::make($request->all(), [
            'version' => 'required|string',
            'changeReason' => 'required|string',
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Validation failed', 'errors' => $validator->errors()], 422);
        }

        try {
            $version = $this->bomService->createVersion($bom, $request->version, $request->changeReason);
            return response()->json(['message' => 'BOM version created', 'data' => $version], 201);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    public function restoreVersion($versionId)
    {
        $version = BomVersion::find($versionId);
        if (!$version) {
            return response()->json(['message' => 'BOM Version not found'], 404);
        }

        try {
            $bom = $this->bomService->restoreVersion($version);
            return response()->json(['message' => 'BOM restored to version', 'data' => $bom], 200);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    // Analysis

    public function explosion($id)
    {
        $bom = Bom::with('items')->find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        $tree = $this->bomService->getExplosion($bom);
        return response()->json(['message' => 'BOM Explosion', 'data' => $tree], 200);
    }

    public function materialRequirements(Request $request, $id)
    {
        $bom = Bom::with('items')->find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        $outputQty = $request->input('outputQty', $bom->outputQty);
        $requirements = $this->bomService->getMaterialRequirements($bom, $outputQty);

        return response()->json(['message' => 'Material requirements', 'data' => $requirements], 200);
    }

    public function costBreakdown($id)
    {
        $bom = Bom::find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        $costs = $this->bomService->calculateCosts($bom);
        return response()->json(['message' => 'Cost breakdown', 'data' => $costs], 200);
    }

    // Copy

    public function copy(Request $request, $id)
    {
        $bom = Bom::with('items')->find($id);
        if (!$bom) {
            return response()->json(['message' => 'BOM not found'], 404);
        }

        try {
            $newBom = $this->bomService->copyBom($bom, $request->all());
            return response()->json(['message' => 'BOM copied successfully', 'data' => $newBom], 201);
        } catch (Exception $e) {
            return response()->json(['message' => 'Error: ' . $e->getMessage()], 500);
        }
    }

    public function byProduct(Product $product){
        $boms = Bom::where('productId', $product->id)->get();
        return response()->json([
            'message' => 'BOMs for product',
            'data' => $boms
        ], 200);
    }
    
     public function print(Bom $bom)
    {
        // basePrice needed for the "Running unit/total cost" columns on the print view.
        $bom->load(['items.product:id,productName,productId,basePrice,isSecretCode,secretCode', 'company']);
        return response()->json([
            'message' => 'BOM details fetched for print',
            'data' => $bom
        ], 200);
    }

    

private function applySectorScope($query)
{
    $userId = auth()->id();

    if ($this->adminFilter($userId)) {
        return $query; // admins see everything
    }

    $sectorIds = UserManagesSectors::where('userId', $userId)->pluck('sectorId')->toArray();

    return $query->whereIn('boms.sectorId', $sectorIds);
}
}