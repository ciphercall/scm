<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\DisposalService;
use App\Models\Disposal;
use App\Models\DisposalItem;
use App\Models\Sector;
use App\Models\Wastage;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class DisposalController extends Controller
{
    protected $service;

    public function __construct(DisposalService $service)
    {
        $this->service = $service;
    }

    // List disposals

// App/Http/Controllers/Api/DisposalController.php

public function index(Request $request)
{
    $query = Disposal::with([
    'items.product', 'items.sector', 'sector', 'creator',
    'approvedBy:id,name', 'completedBy:id,name',
]);

    // 1. Separate Field Filters
    if ($request->filled('disposalNo')) {
        $query->where('disposalNo', 'ilike', '%' . $request->input('disposalNo') . '%');
    }

    if ($request->filled('disposalMethod')) {
        $query->where('disposalMethod', $request->input('disposalMethod'));
    }

    if ($request->filled('disposedTo')) {
        $query->where('disposedTo', 'ilike', '%' . $request->input('disposedTo') . '%');
    }

    // 2. Global Search
    if ($request->filled('search')) {
        $search = $request->input('search');

        $query->where(function ($disposalQuery) use ($search) {
            $disposalQuery->where('disposalNo', 'ilike', "%{$search}%")
                ->orWhere('disposalMethod', 'ilike', "%{$search}%")
                ->orWhere('disposedTo', 'ilike', "%{$search}%")
                ->orWhere('description', 'ilike', "%{$search}%")
                ->orWhereHas('sector', function ($sectorQuery) use ($search) {
                    $sectorQuery->where('name', 'ilike', "%{$search}%")
                        ->orWhere('salesPointName', 'ilike', "%{$search}%");
                })
                ->orWhereHas('items.product', function ($productQuery) use ($search) {
                    $productQuery->where('productName', 'ilike', "%{$search}%")
                        ->orWhere('productId', 'ilike', "%{$search}%");
                });
        });
    }

    // Status filter
    if ($request->filled('status')) {
        $query->where('status', $request->input('status'));
    }

    // Category / Sector / Relation filters...
    if ($request->filled('companyId')) {
        $query->where('companyId', $request->input('companyId'));
    }
    if ($request->filled('disposalNo')) {
    $query->where('disposalNo', $request->input('disposalNo'));
}

    if ($request->filled('sectorId')) {
        // A multi-sector disposal matches on its primary sector or any line's sector.
        $filterSectorId = $request->input('sectorId');
        $query->where(function ($sectorQuery) use ($filterSectorId) {
            $sectorQuery->where('sectorId', $filterSectorId)
                ->orWhereHas('items', fn ($itemQuery) => $itemQuery->where('sectorId', $filterSectorId));
        });
    }

    if ($request->filled('productId')) {
        $productId = $request->input('productId');
        $query->whereHas('items', fn ($itemQuery) => $itemQuery->where('productId', $productId));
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

    $this->applyDateRangeFilter($request, $query, 'disposalDate');

    $data = $query->latest()->paginate($this->resolvePaginationLimit($request, 100, 500));

    $this->attachSectorNames($data->items());

    return response()->json([
        'message' => 'Success',
        'data' => $data->items(),
        'meta' => $this->paginationMeta($data),
    ]);
}
    // Create disposal
    public function store(Request $request)
    {
        $request->validate([
            'sectorId' => 'required|exists:sectors,id',
            'sectorIds' => 'nullable|array',
            'sectorIds.*' => 'integer|exists:sectors,id',
            'disposalDate' => 'required|date',
            'disposalMethod' => 'required|string',
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.sectorId' => 'nullable|exists:sectors,id',
            'items.*.quantity' => 'required|numeric|min:0.0001'
        ]);

        $sector = Sector::findOrFail($request->sectorId);
        $this->assertSectorsAllowed($request, (int) $sector->companyId);

        $disposal = $this->service->create(array_merge($request->all(), [
            'companyId' => $sector->companyId,
            'createdBy' => auth()->id(),
        ]));

        return response()->json([
            'message' => 'Disposal created successfully',
            'data' => $disposal
        ], 201);
    }

    // Create from wastage
    public function createFromWastage(Wastage $wastage, Request $request)
    {
        $request->validate([
            'disposalDate' => 'required|date',
            'disposalMethod' => 'required|string',
        ]);

        $disposal = $this->service->createFromWastage($wastage, array_merge($request->all(), [
            'createdBy' => auth()->id(),
        ]));

        return response()->json([
            'message' => 'Disposal created from wastage',
            'data' => $disposal
        ]);
    }

    // Update
    public function update(Request $request, Disposal $disposal)
    {
        $request->validate([
            'disposalDate' => 'sometimes|date',
            'disposalMethod' => 'sometimes|string',
            'sectorId' => 'sometimes|exists:sectors,id',
            'sectorIds' => 'nullable|array',
            'sectorIds.*' => 'integer|exists:sectors,id',
        ]);

        $this->assertSectorsAllowed($request, (int) $disposal->companyId);

        $disposal = $this->service->update($disposal, $request->all());

        return response()->json([
            'message' => 'Updated successfully',
            'data' => $disposal
        ]);
    }

    // Delete
    public function destroy(Disposal $disposal)
    {
        $this->service->delete($disposal);

        return response()->json([
            'message' => 'Deleted successfully'
        ]);
    }

    // Submit
    public function submit(Disposal $disposal)
    {
        $disposal = $this->service->submit($disposal);

        return response()->json([
            'message' => 'Submitted successfully',
            'data' => $disposal
        ]);
    }

    // Approve
    public function approve(Disposal $disposal)
    {
        $disposal = $this->service->approve($disposal, auth()->id());

        return response()->json([
            'message' => 'Approved successfully',
            'data' => $disposal
        ]);
    }

    // Start
    public function start(Disposal $disposal)
    {
        $disposal = $this->service->start($disposal);

        return response()->json([
            'message' => 'Disposal started successfully',
            'data' => $disposal
        ]);
    }

    // Complete
    public function complete(Request $request, Disposal $disposal)
    {
        $request->validate([
            'recoveryValue' => 'nullable|numeric|min:0',
        ]);

        $disposal = $this->service->complete($disposal, auth()->id(), $request->all());

        return response()->json([
            'message' => 'Completed successfully',
            'data' => $disposal
        ]);
    }

    // Cancel
    public function cancel(Disposal $disposal)
    {
        $disposal = $this->service->cancel($disposal);

        return response()->json([
            'message' => 'Cancelled successfully',
            'data' => $disposal
        ]);
    }

    // Show
    public function show(Disposal $disposal)
    {
        $disposal->load(['items.product', 'items.sector', 'sector', 'wastage.items.product', 'creator', 'approvedBy', 'completedBy']);
        $this->attachSectorNames([$disposal]);

        return response()->json([
            'message' => 'Details fetched',
            'data' => $disposal
        ]);
    }

    public function updateItem(Request $request, Disposal $disposal, DisposalItem $item)
    {
        $request->validate([
            'productId' => 'sometimes|exists:products,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'quantity' => 'sometimes|numeric|min:0.0001',
            'bookValue' => 'nullable|numeric|min:0',
            'recoveryValue' => 'nullable|numeric|min:0',
        ]);

        $item = $this->service->updateItem($disposal, $item, $request->all());

        return response()->json([
            'message' => 'Item updated',
            'data' => $item,
        ]);
    }

    public function addItem(Request $request, Disposal $disposal)
    {
        $request->validate([
            'productId' => 'required|exists:products,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'quantity' => 'required|numeric|min:0.0001',
            'bookValue' => 'nullable|numeric|min:0',
            'recoveryValue' => 'nullable|numeric|min:0',
        ]);

        $item = $this->service->addItem($disposal, $request->all());

        return response()->json([
            'message' => 'Item added',
            'data' => $item,
        ]);
    }

    public function removeItem(Disposal $disposal, DisposalItem $item)
    {
        $this->service->removeItem($disposal, $item);

        return response()->json([
            'message' => 'Item removed',
        ]);
    }

    // Every sector named on the request (primary, sectorIds, per-line) must exist in the
    // disposal's company and be one the user manages.
    private function assertSectorsAllowed(Request $request, int $companyId): void
    {
        $ids = collect([$request->input('sectorId')])
            ->merge($request->input('sectorIds', []))
            ->merge(collect($request->input('items', []))->pluck('sectorId'))
            ->filter()->map(fn ($v) => (int) $v)->unique()->values();

        if ($ids->isEmpty()) {
            return;
        }

        $companyIds = Sector::query()->whereIn('id', $ids)->pluck('companyId')->unique();

        if ($companyIds->count() > 1 || ($companyId && $companyIds->first() && (int) $companyIds->first() !== $companyId)) {
            throw ValidationException::withMessages([
                'sectorIds' => ['All disposal sectors must belong to the same company.'],
            ]);
        }

        if (method_exists($this, 'assertManagedSector')) {
            $ids->each(fn ($id) => $this->assertManagedSector($id));
        }
    }

    // Names of every sector a disposal spans (primary first), for list/detail views.
    private function attachSectorNames(iterable $disposals): void
    {
        $disposals = collect($disposals);

        $ids = $disposals
            ->flatMap(fn ($d) => collect($d->sectorIds ?? [])->push($d->sectorId))
            ->filter()->map(fn ($v) => (int) $v)->unique()->values();

        if ($ids->isEmpty()) {
            return;
        }

        $names = Sector::query()->whereIn('id', $ids)->pluck('name', 'id');

        foreach ($disposals as $disposal) {
            $sectorIds = collect([$disposal->sectorId])->merge($disposal->sectorIds ?? [])
                ->filter()->map(fn ($v) => (int) $v)->unique()->values();

            $disposal->setAttribute('sectorNames', $sectorIds->map(fn ($id) => $names[$id] ?? null)->filter()->values()->all());
        }
    }
}