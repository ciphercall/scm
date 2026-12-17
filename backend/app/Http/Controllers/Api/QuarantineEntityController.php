<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Services\CustodyService;
use App\Services\Integration\TransportVehicleEnsureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class QuarantineEntityController extends Controller
{
    public const ENTITY_SOURCES = [
        'sector',
        'department',
        'employee',
        'vehicle',
        'project',
        'flock',
    ];

    public const CUSTODY_TYPES = [
        'user',
        'vehicle',
        'employee',
        'department',
        'project',
        'flock',
        'sector',
    ];

    public function __construct(
        private readonly TransportVehicleEnsureService $transportEnsureService,
        private readonly CustodyService $custodyService
    ) {
    }

    /**
     * Upsert/resolve holder for an entity quarantine source and return open custody.
     */
    public function ensure(Request $request): JsonResponse
    {
        $data = $request->validate([
            'source' => 'required|in:' . implode(',', self::ENTITY_SOURCES),
            'sectorId' => 'required|integer|exists:sectors,id',
            'entityId' => 'required|integer|min:1',
            'label' => 'nullable|string|max:255',
            // Vehicle extras (transport)
            'externalTransportId' => 'nullable|integer|min:1',
            'tVehicleNo' => 'nullable|string|max:150',
            'numberPlate' => 'nullable|string|max:150',
            'purchaseDate' => 'nullable|date',
        ]);

        $sector = Sector::query()->findOrFail((int) $data['sectorId']);
        $companyId = (int) ($sector->companyId ?? 0);
        if ($companyId <= 0) {
            throw ValidationException::withMessages([
                'sectorId' => ['The selected sector is not linked to a company.'],
            ]);
        }

        $source = $data['source'];
        $entityId = (int) $data['entityId'];
        $holderId = $entityId;
        $label = $data['label'] ?? (string) $entityId;
        $sourceType = null;
        $transport = null;

        if ($source === 'vehicle') {
            $externalId = (int) ($data['externalTransportId'] ?? $entityId);
            $payload = $this->transportEnsureService->resolveTransportPayload($externalId, [
                'id' => $externalId,
                'tVehicleNo' => $data['tVehicleNo'] ?? null,
                'numberPlate' => $data['numberPlate'] ?? null,
                'purchaseDate' => $data['purchaseDate'] ?? null,
            ]);
            $result = $this->transportEnsureService->ensure($companyId, $payload, (int) $data['sectorId']);
            $holderId = (int) $result['vehicle']->id;
            $label = $result['vehicle']->vehicleNo
                ?: $result['vehicle']->registrationNo
                ?: (string) $holderId;
            $sourceType = 'App\\Models\\Vehicle';
            $transport = [
                'id' => $externalId,
                'tVehicleNo' => $payload['tVehicleNo'] ?? null,
                'numberPlate' => $payload['numberPlate'] ?? null,
                'purchaseDate' => $payload['purchaseDate'] ?? null,
            ];
            $assignments = $result['custodyAssignments'];
        } else {
            $custodyType = $this->custodyTypeForSource($source);
            $assignments = $this->openCustody(
                $companyId,
                $custodyType,
                $holderId,
                (int) $data['sectorId']
            );
            $sourceType = match ($source) {
                'sector' => 'App\\Models\\Sector',
                'department' => 'App\\Models\\Department',
                'employee' => 'App\\Models\\Employee',
                'project' => 'App\\Models\\Project',
                'flock' => 'App\\Models\\Flock',
                default => null,
            };
        }

        $mapped = $assignments->map(fn (StockCustodyAssignment $row) => $this->mapAssignment($row))->values();

        return response()->json([
            'success' => true,
            'data' => [
                'source' => $source,
                'holderId' => $holderId,
                'custodyType' => $this->custodyTypeForSource($source),
                'label' => $label,
                'sourceType' => $sourceType,
                'sourceId' => $holderId,
                'sourceReference' => $label,
                'hasOpenCustody' => $mapped->isNotEmpty(),
                'custodyAssignments' => $mapped,
                'transport' => $transport,
            ],
        ]);
    }

    /**
     * Open custody for a holder, optionally filtered by product.
     */
    // public function custody(Request $request): JsonResponse
    // {
    //     $data = $request->validate([
    //         'source' => 'required|in:' . implode(',', self::ENTITY_SOURCES),
    //         'holderId' => 'required|integer|min:1',
    //         'sectorId' => 'nullable|integer|exists:sectors,id',
    //         'productId' => 'nullable|integer|exists:products,id',
    //         'companyId' => 'nullable|integer|exists:companies,id',
    //     ]);

    //     $companyId = (int) ($data['companyId'] ?? 0);
    //     if ($companyId <= 0 && !empty($data['sectorId'])) {
    //         $companyId = (int) (Sector::query()->whereKey($data['sectorId'])->value('companyId') ?? 0);
    //     }
    //     if ($companyId <= 0) {
    //         throw ValidationException::withMessages([
    //             'companyId' => ['companyId or sectorId with a company is required.'],
    //         ]);
    //     }

    //     $query = StockCustodyAssignment::query()
    //         ->with(['product:id,productName,productId', 'stock', 'sector:id,name'])
    //         ->where('companyId', $companyId)
    //         ->where('custodyType', $this->custodyTypeForSource($data['source']))
    //         ->where('custodyHolderId', (int) $data['holderId'])
    //         ->whereIn('status', ['active', 'partially_returned'])
    //         ->when(!empty($data['sectorId']), fn ($q) => $q->where('sectorId', (int) $data['sectorId']))
    //         ->when(!empty($data['productId']), fn ($q) => $q->where('productId', (int) $data['productId']))
    //         ->orderByDesc('assignedAt');

    //     $rows = $query->get()->filter(fn (StockCustodyAssignment $row) => $row->balanceQty() > 0)->values();

    //     $mapped = $rows->map(fn (StockCustodyAssignment $row) => $this->mapAssignment($row))->values();

    //     $grouped = $mapped
    //         ->groupBy(fn ($row) => (string) ($row['productId'] ?? '0'))
    //         ->map(function ($items, $productId) {
    //             $first = $items->first();
    //             return [
    //                 'productId' => (int) $productId,
    //                 'productName' => $first['productName'] ?? '',
    //                 'sku' => $first['sku'] ?? '',
    //                 'balanceQty' => $items->sum(fn ($i) => (float) ($i['balanceQty'] ?? 0)),
    //                 'assignments' => $items->values(),
    //             ];
    //         })
    //         ->values();

    //     return response()->json([
    //         'success' => true,
    //         'data' => [
    //             'items' => $mapped,
    //             'groupedByProduct' => $grouped,
    //             'hasOpenCustody' => $mapped->isNotEmpty(),
    //             'hasProductCustody' => !empty($data['productId']) ? $mapped->isNotEmpty() : null,
    //         ],
    //     ]);
    // }

      public function custody(Request $request): JsonResponse
    {
        $data = $request->validate([
            'source' => 'required|in:' . implode(',', self::ENTITY_SOURCES),
            'holderId' => 'required|integer|min:1',
            'sectorId' => 'nullable|integer|exists:sectors,id',
            'productId' => 'nullable|integer|exists:products,id',
            'companyId' => 'nullable|integer|exists:companies,id',
        ]);

        $companyId = (int) ($data['companyId'] ?? 0);
        if ($companyId <= 0 && !empty($data['sectorId'])) {
            $companyId = (int) (Sector::query()->whereKey($data['sectorId'])->value('companyId') ?? 0);
        }
        if ($companyId <= 0) {
            throw ValidationException::withMessages([
                'companyId' => ['companyId or sectorId with a company is required.'],
            ]);
        }

        $custodyType = $this->custodyTypeForSource($data['source']);
        // Vehicle custody is historically keyed by either the local
        // vehicles.id or the external transport id — match both.
        $holderIds = $custodyType === 'vehicle'
            ? $this->transportEnsureService->custodyHolderIds((int) $data['holderId'], $companyId)
            : [(int) $data['holderId']];
        $sectorId = !empty($data['sectorId']) ? (int) $data['sectorId'] : null;
        $productId = !empty($data['productId']) ? (int) $data['productId'] : null;

        // Custody/stock rows carry the PRODUCT's company, which can differ from the
        // sector's company (e.g. sector under company 7, stock + custody under 3).
        // Accept both so an existing custody is not hidden by the company filter.
        $companyIds = array_values(array_unique(array_filter(array_merge(
            [
                $companyId,
                $productId ? (int) Product::query()->whereKey($productId)->value('companyId') : null,
            ],
            // ...and the company the stock rows of this product actually carry in the sector.
            ($sectorId && $productId)
                ? Stock::query()
                    ->where('sectorId', $sectorId)
                    ->where('productId', $productId)
                    ->pluck('companyId')
                    ->map(fn ($id) => (int) $id)
                    ->all()
                : []
        ))));

        $openQuery = fn () => StockCustodyAssignment::query()
            ->with(['product', 'stock', 'sector:id,name']) // Load product without restricting columns
            ->whereIn('companyId', $companyIds)
            ->where('custodyType', $custodyType)
            ->whereIn('custodyHolderId', $holderIds)
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereHas('stock')
            ->when($productId, fn ($q) => $q->where('productId', $productId))
            ->orderByDesc('assignedAt');

        $rows = $openQuery()
            ->when($sectorId, fn ($q) => $q->where('sectorId', $sectorId))
            ->get()
            ->filter(fn (StockCustodyAssignment $row) => $row->balanceQty() > 0)
            ->values();

        // Open custody parked under a different sector than the requested
        // origin sector — surfaced so the UI can explain it instead of
        // offering the record-stock settlement.
        $otherSectorRows = $sectorId
            ? $openQuery()
                ->where('sectorId', '!=', $sectorId)
                ->get()
                ->filter(fn (StockCustodyAssignment $row) => $row->balanceQty() > 0)
                ->values()
            : collect();

        $mapped = $rows->map(fn (StockCustodyAssignment $row) => $this->mapAssignment($row))->values();

        $grouped = $mapped
            ->groupBy(fn ($row) => (string) ($row['productId'] ?? '0'))
            ->map(function ($items, $productId) {
                $first = $items->first();
                return [
                    'productId' => (int) $productId,
                    'productName' => $first['productName'] ?? '',
                    'sku' => $first['sku'] ?? '',
                    'balanceQty' => $items->sum(fn ($i) => (float) ($i['balanceQty'] ?? 0)),
                    'assignments' => $items->values(),
                ];
            })
            ->values();

        // Any non-deleted assignment for this holder (+product when given),
        // ignoring status/balance/stock/sector — proves the opening balance
        // was already settled once, so it must never be recorded again.
        $hasPriorCustody = StockCustodyAssignment::query()
            ->whereIn('companyId', $companyIds)
            ->where('custodyType', $custodyType)
            ->whereIn('custodyHolderId', $holderIds)
            ->when($productId, fn ($q) => $q->where('productId', $productId))
            ->exists();

        return response()->json([
            'success' => true,
            'data' => [
                'items' => $mapped,
                'groupedByProduct' => $grouped,
                'hasOpenCustody' => $mapped->isNotEmpty(),
                'hasProductCustody' => !empty($data['productId']) ? $mapped->isNotEmpty() : null,
                'hasPriorCustody' => $hasPriorCustody,
                'openCustodySectorIds' => $otherSectorRows->pluck('sectorId')->filter()->unique()->values(),
                'openCustodySectorNames' => $otherSectorRows
                    ->map(fn (StockCustodyAssignment $row) => $row->sector?->name)
                    ->filter()
                    ->unique()
                    ->values(),
            ],
        ]);
    }

    /**
     * Record previously unrecorded entity stock: add sector used + custody (no good deduction).
     */
    // public function recordStock(Request $request): JsonResponse
    // {
    //     $data = $request->validate([
    //         'source' => 'nullable|in:' . implode(',', self::ENTITY_SOURCES),
    //         'custodyType' => 'nullable|in:' . implode(',', self::CUSTODY_TYPES),
    //         'custodyHolderId' => 'required|integer|min:1',
    //         'productId' => 'required|integer|exists:products,id',
    //         'sectorId' => 'required|integer|exists:sectors,id',
    //         'assignedQty' => 'required|numeric|min:0.0001',
    //         'uomId' => 'nullable|integer|exists:units,id',
    //         'batchNo' => 'nullable|string|max:100',
    //         'remarks' => 'nullable|string|max:2000',
    //         'expectedReturnAt' => 'nullable|date',
    //     ]);

    //     $custodyType = $data['custodyType']
    //         ?? ($data['source'] ? $this->custodyTypeForSource($data['source']) : null);
    //     if (!$custodyType) {
    //         throw ValidationException::withMessages([
    //             'custodyType' => ['custodyType or source is required.'],
    //         ]);
    //     }

    //     $assignment = $this->custodyService->recordUnrecordedEntityStock([
    //         'custodyType' => $custodyType,
    //         'custodyHolderId' => (int) $data['custodyHolderId'],
    //         'productId' => (int) $data['productId'],
    //         'sectorId' => (int) $data['sectorId'],
    //         'assignedQty' => (float) $data['assignedQty'],
    //         'uomId' => $data['uomId'] ?? null,
    //         'batchNo' => $data['batchNo'] ?? null,
    //         'remarks' => $data['remarks'] ?? 'Recorded unrecorded entity stock from quarantine intake',
    //         'expectedReturnAt' => $data['expectedReturnAt'] ?? null,
    //         'assignedBy' => $request->user()->id,
    //     ]);

    //     $assignment->load(['product:id,productName,productId', 'stock', 'sector:id,name']);

    //     return response()->json([
    //         'success' => true,
    //         'data' => $this->mapAssignment($assignment),
    //     ], 201);
    // }

    private function custodyTypeForSource(string $source): string
    {
        return match ($source) {
            'vehicle' => 'vehicle',
            'employee' => 'employee',
            'department' => 'department',
            'project' => 'project',
            'flock' => 'flock',
            'sector' => 'sector',
            default => $source,
        };
    }

    /**
     * @return \Illuminate\Support\Collection<int, StockCustodyAssignment>
     */
   private function openCustody(int $companyId, string $custodyType, int $holderId, ?int $sectorId = null)
    {
        return StockCustodyAssignment::query()
            ->with(['product', 'stock', 'sector:id,name'])
            // When a sector is given it already scopes the lookup; custody rows may carry
            // a different company id than the sector, so only pin the company without one.
            ->when(!$sectorId, fn ($q) => $q->where('companyId', $companyId))
            ->where('custodyType', $custodyType)
            ->where('custodyHolderId', $holderId)
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereHas('stock')
            ->when($sectorId, fn ($q) => $q->where('sectorId', $sectorId))
            ->orderByDesc('assignedAt')
            ->get()
            ->filter(fn (StockCustodyAssignment $row) => $row->balanceQty() > 0)
            ->values();
    }


    // private function mapAssignment(StockCustodyAssignment $row): array
    // {
    //     return [
    //         'id' => $row->id,
    //         'productId' => $row->productId,
    //         'productName' => $row->product?->productName,
    //         'sku' => $row->product?->productId,
    //         'stockId' => $row->stockId,
    //         'sectorId' => $row->sectorId,
    //         'batchNo' => $row->batchNo,
    //         'lotNo' => $row->lotNo,
    //         'serialNo' => $row->serialNo,
    //         'unitCost' => (float) $row->unitCost,
    //         'stockCondition' => $row->stockCondition,
    //         'assignedQty' => (float) $row->assignedQty,
    //         'returnedQty' => (float) $row->returnedQty,
    //         'balanceQty' => $row->balanceQty(),
    //         'status' => $row->status,
    //         'uomId' => $row->product?->unitId,
    //     ];
    // }

  public function recordStock(Request $request): JsonResponse
    {
        $data = $request->validate([
            'source' => 'nullable|in:' . implode(',', self::ENTITY_SOURCES),
            'custodyType' => 'nullable|in:' . implode(',', self::CUSTODY_TYPES),
            'custodyHolderId' => 'required|integer|min:1',
            'productId' => 'required|integer|exists:products,id',
            'sectorId' => 'required|integer|exists:sectors,id',
            'assignedQty' => 'required|numeric|min:0.0001',
            'unitCost' => 'nullable|numeric|min:0',
            'uomId' => 'nullable|integer|exists:units,id',
            'batchNo' => 'nullable|string|max:100',
            'remarks' => 'nullable|string|max:2000',
            'expectedReturnAt' => 'nullable|date',
        ]);

        $custodyType = $data['custodyType']
            ?? ($data['source'] ? $this->custodyTypeForSource($data['source']) : null);
        if (!$custodyType) {
            throw ValidationException::withMessages([
                'custodyType' => ['custodyType or source is required.'],
            ]);
        }

        if ($custodyType !== 'vehicle') {
            throw ValidationException::withMessages([
                'source' => ['Recording unrecorded entity stock is only permitted for vehicle source.'],
            ]);
        }

        $assignment = $this->custodyService->recordUnrecordedEntityStock([
            'custodyType' => $custodyType,
            'custodyHolderId' => (int) $data['custodyHolderId'],
            'productId' => (int) $data['productId'],
            'sectorId' => (int) $data['sectorId'],
            'assignedQty' => (float) $data['assignedQty'],
            'unitCost' => isset($data['unitCost']) ? (float) $data['unitCost'] : null,
            'uomId' => $data['uomId'] ?? null,
            'batchNo' => $data['batchNo'] ?? null,
            'remarks' => $data['remarks'] ?? 'Recorded unrecorded entity stock from quarantine intake',
            'expectedReturnAt' => $data['expectedReturnAt'] ?? null,
            'assignedBy' => $request->user()->id,
        ]);

        // Load relationships safely
        $assignment->load(['product', 'stock', 'sector:id,name']);

        if (! $assignment->stock) {
            throw ValidationException::withMessages([
                'stockId' => ['The recorded entity stock could not be linked to an active stock row.'],
            ]);
        }

        return response()->json([
            'success' => true,
            'data' => $this->mapAssignment($assignment),
        ], 201);
    }

   private function mapAssignment(StockCustodyAssignment $row): array
    {
        $unitCost = (float) $row->unitCost;

        // 1. Fallback to underlying stock record unitCost
        if ($unitCost <= 0 && $row->stock) {
            $unitCost = (float) ($row->stock->unitCost ?? 0);
        }

        // 2. Fallback to product model attributes safely
        if ($unitCost <= 0 && $row->product) {
            $product = $row->product;
            $unitCost = (float) (
                $product->unitCost
                ?? $product->unit_cost
                ?? $product->lastPurchasePrice
                ?? $product->last_purchase_price
                ?? $product->averageCost
                ?? $product->average_cost
                ?? 0
            );
        }

        return [
            'id' => $row->id,
            'productId' => $row->productId,
            'productName' => $row->product?->productName ?? $row->product?->name,
            'sku' => $row->product?->productId ?? $row->product?->sku,
            'stockId' => $row->stockId,
            'sectorId' => $row->sectorId,
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'serialNo' => $row->serialNo,
            'unitCost' => $unitCost,
            'stockCondition' => $row->stockCondition,
            'assignedQty' => (float) $row->assignedQty,
            'returnedQty' => (float) $row->returnedQty,
            'balanceQty' => $row->balanceQty(),
            'status' => $row->status,
            'uomId' => $row->product?->unitId,
        ];
    }
    
}
