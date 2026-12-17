<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\AssignInventorySerialRequest;
use App\Http\Requests\ResolveInventorySerialDuplicatesRequest;
use App\Http\Requests\StoreInventorySerialRequest;
use App\Http\Requests\UpdateInventorySerialRequest;
use App\Http\Resources\InventorySerialResource;
use App\Http\Resources\InventorySerialTransactionResource;
use App\Services\InventorySerialService;
use App\Services\InventorySerialSourceService;
use App\Services\InventorySerialTransactionService;
use App\Services\SerialVersionResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventorySerialController extends Controller
{
    public function __construct(private InventorySerialService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $filters = $request->all();
        $sectorScope = $this->sectorScope($request);
        $result = $this->service->list($filters, $sectorScope);

        if ($result instanceof \Illuminate\Pagination\LengthAwarePaginator) {
            return response()->json([
                'success' => true,
                'data'    => InventorySerialResource::collection($result->getCollection())->resolve(),
                'meta'    => [
                    'current_page' => $result->currentPage(),
                    'last_page'    => $result->lastPage(),
                    'per_page'     => $result->perPage(),
                    'total'        => $result->total(),
                ],
                'summary' => $this->service->summary($filters, $sectorScope),
            ]);
        }

        return response()->json([
            'success' => true,
            'data'    => InventorySerialResource::collection($result)->resolve(),
            'summary' => $this->service->summary($filters, $sectorScope),
        ]);
    }

    /** In-stock serials of a product in a sector that an open issue line can still pick. */
    public function available(Request $request, \App\Services\InventorySerialIssueService $issueSerials): JsonResponse
    {
        $v = $request->validate([
            'productId' => ['required', 'integer'],
            'sectorId'  => ['required', 'integer'],
            'itemId'    => ['nullable', 'integer'],
            'search'    => ['nullable', 'string', 'max:128'],
        ]);

        return response()->json([
            'success' => true,
            'data'    => $issueSerials->available(
                (int) $v['productId'],
                (int) $v['sectorId'],
                isset($v['itemId']) ? (int) $v['itemId'] : null,
                $v['search'] ?? null
            ),
        ]);
    }

    /** Serials currently held (issued / in use) by one entity for a product, e.g. a vehicle. */
    public function held(Request $request): JsonResponse
    {
        $v = $request->validate([
            'productId'  => ['required', 'integer'],
            'holderType' => ['required', 'string', 'max:32'],
            'holderId'   => ['required', 'integer'],
            // Quarantine's sourceId is vehicles.id; serial holderId is EXTERNAL.
            // Explicit vehicleLocalId is required to translate that local id.
            'vehicleLocalId' => ['nullable', 'integer', 'min:1'],
            'search'     => ['nullable', 'string', 'max:128'],
        ]);



        // Legacy custody rows use 'user' for 'employee'; match both spellings.
        $types = array_values(array_unique(array_merge(
            [$v['holderType']],
            array_keys(array_filter(
                \App\Models\InventorySerial::HOLDER_TYPE_ALIASES,
                fn ($target) => $target === $v['holderType']
            ))
        )));

        $sectorScope = $this->sectorScope($request);

        $product = \App\Models\Product::query()->findOrFail((int) $v['productId']);
        $companyId = (int) $product->companyId;
        $serialTracking = (bool) $product->hasSerialTracking;
        $externalHolderId = (int) $v['holderId'];

        if ($v['holderType'] === 'vehicle' && !empty($v['vehicleLocalId'])) {
            $vehicle = \App\Models\Vehicle::query()
                ->where('companyId', $companyId)
                ->findOrFail((int) $v['vehicleLocalId']);
            if (!$vehicle->externalTransportId) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'vehicleLocalId' => ['Selected vehicle has no external transport ID.'],
                ]);
            }
            $externalHolderId = (int) $vehicle->externalTransportId;
        }

        if (!empty($f['holderType'])) {
            $types = array_values(array_unique(array_merge(
                [$f['holderType']],
                array_keys(array_filter(
                    InventorySerial::HOLDER_TYPE_ALIASES,
                    fn ($target) => $target === $f['holderType']
                ))
            )));
            $q->whereIn('holderType', $types);
        }


        $rows = \App\Models\InventorySerial::query()
            ->where('productId', (int) $v['productId'])
            ->where('companyId', $companyId)
            ->whereIn('holderType', $types)
            ->where('holderId', $externalHolderId)
            ->whereIn('status', [
                \App\Models\InventorySerial::STATUS_ISSUED,
                \App\Models\InventorySerial::STATUS_IN_USE,
            ])
            ->when($sectorScope !== null, fn ($q) => $q->whereIn('sectorId', $sectorScope))
            ->when(!empty($v['search']), fn ($q) => $q->where('serial_no', 'ilike', '%' . trim($v['search']) . '%'))
            ->orderBy('serial_no')
            ->get(['id', 'serial_no', 'barcode_no', 'sectorId', 'stockId', 'batchId']);

        return response()->json([
            'success' => true,
            'hasSerialTracking' => $serialTracking,
            'matchingHolderCount' => $rows->count(),
            'resolvedExternalHolderId' => $v['holderType'] === 'vehicle' ? $externalHolderId : null,
            'data' => $rows,
        ]);
    }

    /** Dropdown data: products, sectors and the holder lists (departments, employees, ...). */
    public function options(Request $request): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => $this->service->options($this->sectorScope($request)),
        ]);
    }

    /** Full history of one serial, newest first. */
    public function transactions(int $id, InventorySerialTransactionService $ledger): JsonResponse
    {
        $this->service->find($id); // 404 if it doesn't exist

        return response()->json([
            'success' => true,
            'data'    => InventorySerialTransactionResource::collection($ledger->history($id))->resolve(),
        ]);
    }

    /** Documents (received / issued / transferred) to pick from. ?source=receive|issue|transfer&search=...&issueType=... */
    public function sourceDocuments(Request $request, InventorySerialSourceService $sources): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => $sources->documents(
                (string) $request->query('source'),
                $request->query('search'),
                $this->sectorScope($request),
                $request->query('issueType')
            ),
        ]);
    }

    /** Lines of one document with quantity, already-assigned and remaining counts. */
    public function sourceItems(Request $request, string $source, int $documentId, InventorySerialSourceService $sources): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => $sources->items($source, $documentId),
        ]);
    }

    /** Manually assign serial numbers to a line of an existing receive / issue / transfer. */
    public function assign(AssignInventorySerialRequest $request, InventorySerialSourceService $sources): JsonResponse
    {
        $v = $request->validated();

        $created = $sources->assign(
            $v['source'],
            (int) $v['documentId'],
            (int) $v['itemId'],
            $v['serial_numbers'],
            $v['batchId'] ?? null,
            $request->user()
        );

        // The service return carries a flat "resolutions" key alongside the
        // created serials — split it off before building the response so the
        // resource collection only ever sees serial rows.
        $resolutions = $created['resolutions'] ?? [];
        unset($created['resolutions']);

        return response()->json([
            'success' => true,
            'message' => count($created) . ' serial number(s) assigned successfully.',
            'data'    => InventorySerialResource::collection(collect($created))->resolve(),
            'resolutions' => $resolutions,
        ], 201);
    }

    public function show(int $id): JsonResponse
    {
        return response()->json([
            'success' => true,
            'data'    => new InventorySerialResource($this->service->find($id)),
        ]);
    }

    /**
     * Register manual serial number(s).
     *
     * Accepts either a single `serial_no` payload or a bulk `serial_numbers[]`
     * payload (with an optional parallel `barcodes[]` array) from the
     * add-serial page's product card. Serial numbers that are already
     * registered for the company are not rejected: they are stored as the
     * next free versioned variant (SN-1 -> SN-1_v2, ...).
     */
    public function store(StoreInventorySerialRequest $request): JsonResponse
    {
        $v = $request->validated();

        // Same derivation as StoreInventorySerialRequest::prepareForValidation().
        $companyId = app(InventorySerialService::class)->resolveCompanyId(
            $request->input('companyId'),
            $request->input('productId'),
            $request->user()
        );

        $submitted = !empty($v['serial_numbers'])
            ? array_values($v['serial_numbers'])
            : [trim((string) ($v['serial_no'] ?? ''))];

        // Already-registered serials are renamed to the next free version;
        // the submitted list doubles as the reserved set so case-variant
        // duplicates inside one batch don't collide.
        $resolutions = app(SerialVersionResolver::class)->resolveMany((string) $companyId, $submitted, $submitted);

        $variants = [];
        foreach ($resolutions as $resolution) {
            $variants[strtolower($resolution['submitted'])] = $resolution['assigned'];
        }

        $serialNos = array_map(function ($serialNo) use ($variants) {
            $trimmed = trim((string) $serialNo);

            return $variants[strtolower($trimmed)] ?? $trimmed;
        }, $submitted);

        if (!empty($v['serial_numbers'])) {
            $serials = $this->service->createManyManual(
                $v,
                $serialNos,
                $v['barcodes'] ?? [],
                $request->user()?->id
            );

            return response()->json([
                'success'    => true,
                'message'    => count($serials) . ' inventory serial number(s) created successfully.',
                'data'       => InventorySerialResource::collection(collect($serials))->resolve(),
                'resolutions' => $resolutions,
            ], 201);
        }

        $v['serial_no'] = $serialNos[0];

        $serial = $this->service->create($v, $request->user()?->id);

        return response()->json([
            'success'    => true,
            'message'    => 'Inventory serial created successfully.',
            'data'       => new InventorySerialResource($serial),
            'resolutions' => $resolutions,
        ], 201);
    }

    /**
     * Preview how duplicate serial numbers would be resolved: for every
     * submitted serial that is already registered for the company, the
     * versioned variant it would be stored as.
     */
    public function resolveDuplicates(ResolveInventorySerialDuplicatesRequest $request): JsonResponse
    {
        // Same derivation as StoreInventorySerialRequest::prepareForValidation().
        $companyId = app(InventorySerialService::class)->resolveCompanyId(
            $request->input('companyId'),
            $request->input('productId'),
            $request->user()
        );

        $v = $request->validated();

        $resolutions = app(SerialVersionResolver::class)->resolveMany(
            (string) $companyId,
            $v['serials'],
            $v['reserved'] ?? []
        );

        return response()->json([
            'success' => true,
            'data'    => [
                'resolutions' => $resolutions,
            ],
        ]);
    }

    public function update(UpdateInventorySerialRequest $request, int $id): JsonResponse
    {
        $serial = $this->service->update($id, $request->validated(), $request->user()?->id);

        return response()->json([
            'success' => true,
            'message' => 'Inventory serial updated successfully.',
            'data'    => new InventorySerialResource($serial),
        ]);
    }

    public function destroy(int $id): JsonResponse
    {
        $this->service->delete($id);

        return response()->json([
            'success' => true,
            'message' => 'Inventory serial deleted successfully.',
        ]);
    }

    /** Same sector scoping used elsewhere in the SCM modules; adjust the call to match your implementation. */
    private function sectorScope(Request $request): ?array
    {
        $user = $request->user();

        return $user && method_exists($user, 'resolveAccessibleSectorIds')
            ? $user->resolveAccessibleSectorIds()
            : null;
    }
}