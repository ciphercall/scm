<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreQcParameterRequest;
use App\Http\Requests\UpdateQcParameterRequest;
use App\Http\Resources\QcParameterResource;
use App\Models\Product;
use App\Models\QcParameter;
use App\Services\QcService;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;

class QcParameterController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request): AnonymousResourceCollection|JsonResponse
    {
        $query = QcParameter::query()->with(['category', 'product', 'creator', 'updater', 'submitter', 'approver']);

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $query->where(function ($builder) use ($search) {
                $builder->where('parameterCode', 'like', "%{$search}%")
                    ->orWhere('parameterName', 'like', "%{$search}%")
                    ->orWhere('parameterNameBn', 'like', "%{$search}%")
                    ->orWhere('unit', 'like', "%{$search}%");
            });
        }
        if ($request->filled('productId')) {
            $query->where('productId', $request->input('productId'));
        } elseif ($request->filled('subCategoryId') || $request->filled('childCategoryId')) {
            $categoryId = $request->input('categoryId');
            $subCategoryId = $request->input('subCategoryId');
            $childCategoryId = $request->input('childCategoryId');
            $query->where(function ($builder) use ($categoryId, $subCategoryId, $childCategoryId) {
                $builder->whereHas('product', function ($productQuery) use ($categoryId, $subCategoryId, $childCategoryId) {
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
                if ($categoryId) {
                    $builder->orWhere('categoryId', $categoryId);
                }
            });
        } elseif ($request->filled('categoryId')) {
            $query->where('categoryId', $request->input('categoryId'));
        }
        if ($request->filled('isActive')) {
            $query->where('isActive', (int) $request->input('isActive'));
        }

        $parameters = $query->latest()->get();

        if ($parameters->isEmpty()) {
            return response()->json(['message' => 'No QC parameters found', 'data' => []], 200);
        }

        return QcParameterResource::collection($parameters);
    }

    /**
     * Store a newly created resource in storage.
     */
    // public function store(StoreQcParameterRequest $request): JsonResponse
    // {
    //     try {
    //         $validated = $request->validated();

    //         $categoryId = isset($validated['categoryId']) && $validated['categoryId'] !== ''
    //             ? (int) $validated['categoryId']
    //             : null;
    //         $productId = isset($validated['productId']) && $validated['productId'] !== ''
    //             ? (int) $validated['productId']
    //             : null;

    //         $createdBy = auth()->id();
    //         $isMandatory = $request->boolean('isMandatory', true);
    //         $failOnOutOfRange = $request->boolean('failOnOutOfRange', true);
    //         $isActive = $request->boolean('isActive', true);

    //         // Race-safe code generation:
    //         //   1. `generateParameterCode` runs under a pessimistic row lock,
    //         //      filtered to the scope-specific prefix so two requests for
    //         //      the same scope serialize on the existing set.
    //         //   2. The empty-set case (first ever code for a scope) can't be
    //         //      covered by FOR UPDATE, so if a parallel request still wins
    //         //      the insert race the unique constraint surfaces SQLSTATE
    //         //      23505 and `retry()` re-enters the transaction with a fresh
    //         //      max() lookup. Three attempts is plenty in practice.
    //         $parameter = retry(
    //             3,
    //             function () use (
    //                 $validated,
    //                 $categoryId,
    //                 $productId,
    //                 $createdBy,
    //                 $isMandatory,
    //                 $failOnOutOfRange,
    //                 $isActive
    //             ) {
    //                 return DB::transaction(function () use (
    //                     $validated,
    //                     $categoryId,
    //                     $productId,
    //                     $createdBy,
    //                     $isMandatory,
    //                     $failOnOutOfRange,
    //                     $isActive
    //                 ) {
    //                     $code = QcParameter::generateParameterCode($categoryId, $productId);

    //                     $parameterData = $validated;
    //                     $parameterData['parameterCode'] = $code;
    //                     $parameterData['createdBy'] = $createdBy;
    //                     $parameterData['isMandatory'] = $isMandatory;
    //                     $parameterData['failOnOutOfRange'] = $failOnOutOfRange;
    //                     $parameterData['isActive'] = $isActive;

    //                     return QcParameter::create($parameterData);
    //                 });
    //             },
    //             25,
    //             fn (\Throwable $e) => $e instanceof QueryException && $e->getCode() === '23505',
    //         );

    //         return response()->json([
    //             'message' => 'QC parameter created successfully',
    //             'data' => new QcParameterResource($parameter->load(['category', 'product', 'creator', 'updater', 'submitter', 'approver'])),
    //         ], 200);

    //     } catch (\Exception $exception) {
    //         return \App\Support\ApiError::from($exception, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    //     }
    // }

    public function store(StoreQcParameterRequest $request): JsonResponse
{
    try {
        $validated = $request->validated();

        $categoryId = !empty($validated['categoryId'])
            ? (int) $validated['categoryId']
            : null;

        $productIds = collect($validated['productIds'] ?? [])
            ->map(fn ($id) => (int) $id)
            ->filter()
            ->unique()
            ->values();

        $createdBy = auth()->id();

        $isMandatory = $request->boolean('isMandatory', true);
        $failOnOutOfRange = $request->boolean('failOnOutOfRange', true);
        $isActive = $request->boolean('isActive', true);

        $parameters = DB::transaction(function () use (
            $validated,
            $categoryId,
            $productIds,
            $createdBy,
            $isMandatory,
            $failOnOutOfRange,
            $isActive
        ) {
            $created = collect();

            /*
            |--------------------------------------------------------------------------
            | CATEGORY SCOPE
            |--------------------------------------------------------------------------
            */
            if ($categoryId !== null) {

                $parameter = retry(
                    3,
                    function () use (
                        $validated,
                        $categoryId,
                        $createdBy,
                        $isMandatory,
                        $failOnOutOfRange,
                        $isActive
                    ) {
                        $code = QcParameter::generateParameterCode(
                            $categoryId,
                            null
                        );

                        $parameterData = $validated;

                        // Not DB columns
                        unset($parameterData['productIds']);

                        $parameterData['categoryId'] = $categoryId;
                        $parameterData['productId'] = null;

                        $parameterData['parameterCode'] = $code;
                        $parameterData['createdBy'] = $createdBy;
                        $parameterData['isMandatory'] = $isMandatory;
                        $parameterData['failOnOutOfRange'] = $failOnOutOfRange;
                        $parameterData['isActive'] = $isActive;

                        return QcParameter::create($parameterData);
                    },
                    25,
                    fn (\Throwable $e) =>
                        $e instanceof QueryException &&
                        $e->getCode() === '23505'
                );

                $created->push($parameter);

                return $created;
            }

            /*
            |--------------------------------------------------------------------------
            | PRODUCT SCOPE - MULTI PRODUCT
            |--------------------------------------------------------------------------
            */
            foreach ($productIds as $productId) {

                $parameter = retry(
                    3,
                    function () use (
                        $validated,
                        $productId,
                        $createdBy,
                        $isMandatory,
                        $failOnOutOfRange,
                        $isActive
                    ) {
                        $code = QcParameter::generateParameterCode(
                            null,
                            $productId
                        );

                        $parameterData = $validated;

                        // productIds is only request data,
                        // not a qc_parameters column
                        unset($parameterData['productIds']);

                        $parameterData['categoryId'] = null;
                        $parameterData['productId'] = $productId;

                        $parameterData['parameterCode'] = $code;
                        $parameterData['createdBy'] = $createdBy;
                        $parameterData['isMandatory'] = $isMandatory;
                        $parameterData['failOnOutOfRange'] = $failOnOutOfRange;
                        $parameterData['isActive'] = $isActive;

                        return QcParameter::create($parameterData);
                    },
                    25,
                    fn (\Throwable $e) =>
                        $e instanceof QueryException &&
                        $e->getCode() === '23505'
                );

                $created->push($parameter);
            }

            return $created;
        });

        $parameters->each(function ($parameter) {
            $parameter->load([
                'category',
                'product',
                'creator',
                'updater',
                'submitter',
                'approver',
            ]);
        });

        return response()->json([
            'message' => $parameters->count() > 1
                ? 'QC parameters created successfully for selected products'
                : 'QC parameter created successfully',

            'count' => $parameters->count(),

            'data' => QcParameterResource::collection($parameters),
        ], 200);

    } catch (\Exception $exception) {

        return response()->json([
            'message' => 'An error occurred: ' . $exception->getMessage(),
        ], 500);
    }
}

    /**
     * Display the specified resource.
     */
    public function show(QcParameter $qcParameter): QcParameterResource|JsonResponse
    {
        if (!$qcParameter) {
            return response()->json(['message' => 'QC parameter not found'], 404);
        }

        return new QcParameterResource($qcParameter->load(['category', 'product', 'creator', 'updater', 'submitter', 'approver']));
    }

    /**
     * Update the specified resource in storage.
     */
        public function update(UpdateQcParameterRequest $request, QcParameter $qcParameter): JsonResponse
        {
            $data = $request->validated();

            if (isset($data['createdBy']) && !is_numeric($data['createdBy'])) {
                unset($data['createdBy']);
            }

            // Scope is xor — when the caller switches scope, clear the inactive side so the
            // record stays in a valid "exactly one of categoryId/productId" state.
            if (array_key_exists('categoryId', $data) && !empty($data['categoryId'])) {
                $data['productId'] = null;
            }
            if (array_key_exists('productId', $data) && !empty($data['productId'])) {
                $data['categoryId'] = null;
            }

            $data['updatedBy'] = auth()->id();
            $qcParameter->update($data);

            return response()->json([
                'message' => 'QC parameter updated successfully',
                'data' => new QcParameterResource($qcParameter->load(['category', 'product', 'creator', 'updater', 'submitter', 'approver'])),
            ], 200);
        }
    /**
     * Remove the specified resource from storage.
     */
    public function destroy(QcParameter $qcParameter): JsonResponse
    {
        if (!$qcParameter) {
            return response()->json(['message' => 'QC parameter not found'], 404);
        }

        $qcParameter->delete();

        return response()->json([
            'message' => 'QC parameter deleted successfully',
        ], 200);
    }

    public function getByCategory(int $categoryId): AnonymousResourceCollection|JsonResponse
    {
        $parameters = QcParameter::query()
            ->with(['category', 'product', 'creator', 'updater', 'submitter', 'approver'])
            ->where('categoryId', $categoryId)
            ->latest()
            ->get();

        if ($parameters->isEmpty()) {
            return response()->json(['message' => 'No QC parameters found', 'data' => []], 200);
        }

        return QcParameterResource::collection($parameters);
    }

    public function getByProduct(int $productId): AnonymousResourceCollection|JsonResponse
    {
        $parameters = QcParameter::query()
            ->with(['category', 'product', 'creator', 'updater', 'submitter', 'approver'])
            ->where('productId', $productId)
            ->latest()
            ->get();

        if ($parameters->isEmpty()) {
            return response()->json(['message' => 'No QC parameters found', 'data' => []], 200);
        }

        return QcParameterResource::collection($parameters);
    }

    /**
     * Resolve the deduped set of QC parameters that apply to a product:
     * union of (productId = product.id) ∪ (categoryId = product.categoryId), with
     * product-scoped rows winning when a parameterName collides (case-insensitive).
     *
     * Wired to `GET /api/v2/qc-parameters/for-product/{product}` — used by the
     * inspection form to auto-seed QcInspectionDetail rows after PO line selection.
     */
    public function forProduct(Product $product, QcService $qcService): AnonymousResourceCollection|JsonResponse
    {
        $parameters = $qcService->resolveForProduct($product);

        if ($parameters->isEmpty()) {
            return response()->json(['message' => 'No QC parameters found for this product', 'data' => []], 200);
        }

        return QcParameterResource::collection($parameters);
    }

    public function statusUpdate(Request $request, $id)
{
    try {
        $parameter = QcParameter::findOrFail($id);

        $status = $request->input('status');

if (!in_array($status, [0,1,'0','1',true,false], true)) {
    return response()->json(['message'=>'Invalid status value'], 422);
}

$parameter->isActive = (bool)$status;
$parameter->updatedBy = auth()->id();
$parameter->save();
        return response()->json([
            'success' => true,
            'message' => 'Status updated successfully',
            'data' => $parameter,
        ]);
    } catch (\Exception $e) {
        \Log::error('Status update failed: ' . $e->getMessage());
        return response()->json(['message' => 'Internal Server Error'], 500);
    }
}
}
