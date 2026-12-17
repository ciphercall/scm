<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use App\Models\MaterialIssue;
use App\Models\Product;
use App\Models\ProductSerial;
use App\Models\Stock;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Serial assignment workspace: entity-held stock lines (custody assignments
 * plus uncovered in-custody "sector stock" leftovers) and the per-item
 * serial numbers attached to them.
 *
 * A line's serials come from three sources, in this order:
 *  1. linked   — inventory_serials.custodyAssignmentId = line id (assigned here)
 *  2. matched  — unlinked held serials of the same holder + product; distributed
 *                across the holder's lines in id order, each line capped at floor(balance)
 *  3. legacy   — tokens already sitting in the custody/stock serialNo blob
 */
class InventorySerialAssignmentService
{
    public const LINE_CUSTODY = 'custody';
    public const LINE_SECTOR_STOCK = 'sector_stock';

    public const LINE_TYPES = [self::LINE_CUSTODY, self::LINE_SECTOR_STOCK];

    private const HELD_STATUSES = [InventorySerial::STATUS_ISSUED, InventorySerial::STATUS_IN_USE];

    private const ACTIVE_ASSIGNMENT_STATUSES = ['active', 'partially_returned'];

    private const HOLDER_SORT = [
        'employee' => 1,
        'department' => 2,
        'vehicle' => 3,
        'project' => 4,
        'flock' => 5,
        'sector' => 6,
    ];

    public function __construct(
        private InventorySerialService $serials,
        private InventorySerialTransactionService $ledger,
        private ProductSerialService $productSerials,
        private SerialVersionResolver $resolver
    ) {
    }

    /**
     * Products of a sector that have entity-held stock waiting for serial numbers.
     * Used by the product dropdown on the assignment page.
     */
    public function assignableProducts(int $sectorId, ?array $sectorIds = null, ?string $search = null): array
    {
        $lines = $this->decorated($this->rawLines([], $sectorId, $sectorIds), $sectorIds);

        $tracked = Product::query()
            ->whereIn('id', $lines->pluck('productId')->unique()->filter()->values())
            ->pluck('hasSerialTracking', 'id');

        $needle = $search !== null ? mb_strtolower(trim($search)) : '';

        return $lines
            ->groupBy('productId')
            ->map(function (Collection $group, $productId) use ($tracked, $needle) {
                if (empty($tracked[(int) $productId])) {
                    return null;
                }

                $first = $group->first();
                $haystack = mb_strtolower(($first['productName'] ?? '') . ' ' . ($first['productCode'] ?? ''));

                if ($needle !== '' && !str_contains($haystack, $needle)) {
                    return null;
                }

                return [
                    'productId' => (int) $productId,
                    'productName' => $first['productName'],
                    'productCode' => $first['productCode'],
                    'lineCount' => $group->count(),
                    'itemCount' => (int) $group->sum('totalItems'),
                    'serialisedCount' => (int) $group->sum('serialsAssigned'),
                    'missingCount' => (int) $group->sum('serialsMissing'),
                ];
            })
            ->filter()
            ->sortBy('productName')
            ->values()
            ->all();
    }

    /** Assigned stock lines of one product in one sector, with serial progress counters. */
    public function lines(int $productId, int $sectorId, ?array $sectorIds = null, ?string $search = null): array
    {
        $lines = $this->decorated($this->rawLines([$productId], $sectorId, $sectorIds), $sectorIds);

        $needle = $search !== null ? mb_strtolower(trim($search)) : '';
        if ($needle !== '') {
            $lines = $lines->filter(function (array $line) use ($needle) {
                $haystack = mb_strtolower(implode(' ', array_filter([
                    $line['holderName'],
                    $line['batchNo'],
                    $line['lotNo'],
                    $line['custodyType'],
                ])));

                return str_contains($haystack, $needle);
            })->values();
        }

        return $lines
            ->sortBy([
                ['lineType', 'asc'],
                ['holderSort', 'asc'],
                ['holderName', 'asc'],
                ['id', 'asc'],
            ])
            ->values()
            ->all();
    }

    /** One line with its per-item slots: locked rows for assigned serials, empty rows for the rest. */
    public function lineItems(int $lineId, string $lineType, ?array $sectorIds = null): array
    {
        $line = $this->rawLine($lineId, $lineType, $sectorIds);
        $state = $this->lineState($line, $sectorIds);

        $items = [];
        $index = 0;

        foreach ($state['serials'] as $entry) {
            $items[] = [
                'index' => ++$index,
                'locked' => true,
                'source' => $entry['source'],
                'serialId' => $entry['serialId'],
                'serial_no' => $entry['serial_no'],
                'barcode_no' => $entry['barcode_no'],
                'status' => $entry['status'],
            ];
        }

        while (count($items) < $state['totalItems']) {
            $items[] = [
                'index' => ++$index,
                'locked' => false,
                'source' => null,
                'serialId' => null,
                'serial_no' => null,
                'barcode_no' => null,
                'status' => null,
            ];
        }

        return [
            'line' => $this->decorateLine($line, $state),
            'items' => $items,
            'summary' => [
                'totalItems' => $state['totalItems'],
                'assignedCount' => $state['assignedCount'],
                'unassignedCount' => $state['unassignedCount'],
                'fractional' => $state['fractional'],
                'countMismatch' => $state['countMismatch'],
            ],
        ];
    }

    /**
     * Attach serial numbers (with optional barcodes, aligned by index) to an
     * entity-held stock line. Serials are globally unique per company, so a
     * serial that is already registered anywhere in the company — held by
     * another holder, in stock, other sector/product, or soft-deleted — is
     * never re-linked: a versioned variant (xxxx_v2, xxxx_v3, ...) is
     * created for the holder instead, and the submitted → assigned mapping
     * is reported in "resolutions". Only a serial already held by this
     * exact holder is skipped (idempotent re-submit).
     *
     * @param  array<int, string>  $serialNumbers
     * @param  array<int, string>  $barcodes
     * @return array{assigned: array, skipped: array<int,string>, resolutions: array<int, array{submitted: string, assigned: string, version: int}>, summary: array}
     */
    public function assign(
        int $lineId,
        string $lineType,
        array $serialNumbers,
        array $barcodes = [],
        ?array $sectorIds = null,
        ?int $userId = null
    ): array {
        return DB::transaction(function () use ($lineId, $lineType, $serialNumbers, $barcodes, $sectorIds, $userId) {
            $line = $this->lockLine($lineId, $lineType, $sectorIds);

            $product = Product::query()->find($line['productId'], ['id', 'productName', 'hasSerialTracking', 'unitId']);
            if (!$product || !$product->hasSerialTracking) {
                throw ValidationException::withMessages([
                    'productId' => ['This product is not marked for serial number tracking.'],
                ]);
            }

            // One assigner at a time per company + product so two screens cannot take the same serial.
            DB::select('select pg_advisory_xact_lock(hashtext(?))', ["serial-assign:{$line['companyId']}:{$line['productId']}"]);

            $state = $this->lineState($line, $sectorIds);

            if ($state['totalItems'] <= 0) {
                throw ValidationException::withMessages([
                    'serial_numbers' => ['This stock line has no whole items to serialise.'],
                ]);
            }

            if (count($serialNumbers) > $state['unassignedCount']) {
                throw ValidationException::withMessages([
                    'serial_numbers' => ["Only {$state['unassignedCount']} item(s) on this line still need a serial number."],
                ]);
            }

            $holderType = $line['custodyType'];
            $holderId = (int) $line['holderId'];

            if ($holderType === 'vehicle') {
                if (!empty($line['vehicleIdConflict'])) {
                    throw ValidationException::withMessages([
                        'lineId' => ['This line points at two different vehicles (the issue document and the custody holder disagree). Fix the source data before assigning serials.'],
                    ]);
                }

                if ($holderId < 1) {
                    throw ValidationException::withMessages([
                        'lineId' => ['The vehicle on this line has no External Transport ID, so serials cannot be attached to it.'],
                    ]);
                }
            }

            $assigned = [];
            $skipped = [];
            $resolutions = [];

            // Full submitted list, reserved up-front so the version
            // resolver never hands out a serial this request is about to take.
            $submittedSerials = array_values($serialNumbers);

            foreach (array_values($serialNumbers) as $index => $serialNo) {
                $serialNo = trim((string) $serialNo);
                if ($serialNo === '') {
                    continue;
                }

                $barcode = trim((string) ($barcodes[$index] ?? ''));

                $existing = InventorySerial::withTrashed()
                    ->where('companyId', $line['companyId'])
                    ->whereRaw('LOWER("serial_no") = LOWER(?)', [$serialNo])
                    ->first();

                // Idempotent re-submit: the serial is already held by
                // this holder — skip it, change nothing.
                if ($existing !== null
                    && in_array($existing->status, self::HELD_STATUSES, true)
                    && $this->normalizeHolderType($existing->holderType) === $holderType
                    && (int) $existing->holderId === $holderId
                ) {
                    $skipped[] = $serialNo;
                    continue;
                }

                if ($barcode !== '' && InventorySerial::withTrashed()
                    ->where('companyId', $line['companyId'])
                    ->where('barcode_no', $barcode)
                    ->exists()) {
                    throw ValidationException::withMessages([
                        'barcodes' => ["Barcode {$barcode} is already registered (it may belong to a deleted record)."],
                    ]);
                }

                // The serial is already registered somewhere in the company
                // (held by another holder, in stock, other sector/product,
                // soft-deleted ...). The existing row stays untouched and a
                // versioned variant (xxxx_v2, xxxx_v3, ...) is created for
                // the holder — serials are globally unique per company.
                $assignedSerialNo = $serialNo;

                if ($existing !== null) {
                    $resolution = $this->resolver->resolve((string) $line['companyId'], $serialNo, $submittedSerials);
                    $assignedSerialNo = $resolution['assigned'];
                    $resolutions[] = $resolution;
                }

                $serial = InventorySerial::query()->create([
                    'companyId' => $line['companyId'],
                    'productId' => $line['productId'],
                    'serial_no' => $assignedSerialNo,
                    'barcode_no' => $barcode !== '' ? $barcode : null,
                    'sectorId' => $line['sectorId'],
                    'stockId' => $line['stockId'],
                    'holderType' => $holderType,
                    'holderId' => $holderId,
                    'custodyAssignmentId' => $lineType === self::LINE_CUSTODY ? $line['id'] : null,
                    'isSoftGen' => false,
                    'status' => InventorySerial::STATUS_ISSUED,
                    'created_by' => $userId,
                    'updated_by' => $userId,
                ]);

                $this->ledger->record(
                    $serial,
                    InventorySerialTransaction::TYPE_CUSTODY_ASSIGN,
                    $lineType === self::LINE_CUSTODY
                        ? InventorySerialTransaction::REFERENCE_STOCK_CUSTODY
                        : InventorySerialTransaction::REFERENCE_STOCK,
                    $line['id'],
                    [
                        'toSectorId' => $line['sectorId'],
                        'toStockId' => $line['stockId'],
                        'toHolderType' => $holderType,
                        'toHolderId' => $holderId,
                        'remarks' => $existing !== null
                            ? "Serial {$serialNo} was already registered — versioned serial {$assignedSerialNo} created and assigned to holder"
                            : 'New serial number assigned to holder',
                    ],
                    $userId
                );

                $assigned[] = $serial;
            }

            $fresh = $this->lineState($line, $sectorIds);
            // Final serial list of the line — versioned variants created
            // above are linked into this fresh state and included here,
            // so the registry and the legacy blobs carry the variants.
            $merged = array_values(array_map(fn (array $entry) => $entry['serial_no'], $fresh['serials']));

            $this->syncSerialBlobs($line, $merged);
            $this->productSerials->upsertSerials((int) $line['productId'], $merged, [
                'companyId' => $line['companyId'],
                'status' => ProductSerial::STATUS_IN_CUSTODY,
                'stockId' => $line['stockId'],
                'stockCondition' => Stock::CONDITION_USED,
                'sectorId' => $line['sectorId'],
                'batchNo' => $line['batchNo'],
                'lotNo' => $line['lotNo'],
            ]);

            return [
                'assigned' => array_map(fn (InventorySerial $serial) => [
                    'id' => $serial->id,
                    'serial_no' => $serial->serial_no,
                    'barcode_no' => $serial->barcode_no,
                ], $assigned),
                'skipped' => $skipped,
                'resolutions' => $resolutions,
                'summary' => [
                    'totalItems' => $fresh['totalItems'],
                    'assignedCount' => $fresh['assignedCount'],
                    'unassignedCount' => $fresh['unassignedCount'],
                ],
            ];
        });
    }

    /** Lock the target line (serialising concurrent submissions) and return it decorated-ready. */
    private function lockLine(int $lineId, string $lineType, ?array $sectorIds): array
    {
        $exists = $lineType === self::LINE_CUSTODY
            ? DB::table('stock_custody_assignments')
                ->where('id', $lineId)
                ->whereNull('deleted_at')
                ->whereIn('status', self::ACTIVE_ASSIGNMENT_STATUSES)
                ->whereRaw('"assignedQty" - COALESCE("returnedQty", 0) > 0')
                ->when($sectorIds !== null, fn ($q) => $q->whereIn('sectorId', $sectorIds))
                ->lockForUpdate()
                ->first(['id'])
            : DB::table('stocks')
                ->where('id', $lineId)
                ->whereNull('deleted_at')
                ->where('stockCondition', Stock::CONDITION_USED)
                ->where('stockPool', Stock::POOL_IN_CUSTODY)
                ->where('quantity', '>', 0)
                ->when($sectorIds !== null, fn ($q) => $q->whereIn('sectorId', $sectorIds))
                ->lockForUpdate()
                ->first(['id']);

        if (!$exists) {
            throw (new ModelNotFoundException())->setModel(InventorySerial::class, [$lineId]);
        }

        return $this->rawLine($lineId, $lineType, $sectorIds);
    }

    // ---------------------------------------------------------------- lines

    /**
     * @param  array<int,int> $productIds
     * @param  array<int,int>|null $sectorIds access scope; null = unrestricted
     * @return Collection<int, array<string,mixed>>
     */
    private function rawLines(array $productIds = [], ?int $sectorId = null, ?array $sectorIds = null): Collection
    {
        $custody = $this->custodyQuery($productIds, $sectorId, $sectorIds)
            ->orderBy('c.id')
            ->get()
            ->map(fn ($row) => $this->custodyLineArray($row));

        $sectorStock = $this->sectorStockQuery($productIds, $sectorId, $sectorIds)
            ->orderBy('s.id')
            ->get()
            ->map(fn ($row) => $this->sectorStockLineArray($row));

        return $custody->concat($sectorStock)->values();
    }

    private function rawLine(int $lineId, string $lineType, ?array $sectorIds): array
    {
        $row = $lineType === self::LINE_CUSTODY
            ? $this->custodyQuery([], null, $sectorIds)->where('c.id', $lineId)->first()
            : $this->sectorStockQuery([], null, $sectorIds)->where('s.id', $lineId)->first();

        if (!$row) {
            throw (new ModelNotFoundException())->setModel(InventorySerial::class, [$lineId]);
        }

        return $lineType === self::LINE_CUSTODY
            ? $this->custodyLineArray($row)
            : $this->sectorStockLineArray($row);
    }

    private function custodyQuery(array $productIds = [], ?int $sectorId = null, ?array $sectorIds = null)
    {
        return DB::table('stock_custody_assignments as c')
            ->leftJoin('products as p', 'p.id', '=', 'c.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'c.sectorId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('employees as emp', function ($join) {
                $join->on('emp.id', '=', 'c.custodyHolderId')->whereIn('c.custodyType', ['employee', 'user', 'custody']);
            })
            ->leftJoin('vehicles as v', function ($join) {
                $join->on('v.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'vehicle');
            })
            ->leftJoin('departments as dep', function ($join) {
                $join->on('dep.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'department');
            })
            ->leftJoin('projects as proj', function ($join) {
                $join->on('proj.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'project');
            })
            ->leftJoin('flock_info as f', function ($join) {
                $join->on('f.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'flock');
            })
            ->leftJoin('sectors as sh', function ($join) {
                $join->on('sh.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'sector');
            })
            ->leftJoin('material_issues as mi', function ($join) {
                $join->on('mi.id', '=', 'c.sourceDocumentId')
                    ->where('c.sourceDocumentType', '=', MaterialIssue::class);
            })
            ->whereNull('c.deleted_at')
            ->whereIn('c.status', self::ACTIVE_ASSIGNMENT_STATUSES)
            ->whereRaw('c."assignedQty" - COALESCE(c."returnedQty", 0) > 0')
            ->when($productIds !== [], fn ($q) => $q->whereIn('c.productId', $productIds))
            ->when($sectorId !== null, fn ($q) => $q->where('c.sectorId', $sectorId))
            ->when($sectorIds !== null, fn ($q) => $q->whereIn('c.sectorId', $sectorIds))
            ->select([
                'c.id',
                'c.companyId',
                'c.custodyType',
                'c.custodyHolderId',
                'c.productId',
                'c.sectorId',
                'c.stockId',
                'c.batchNo',
                'c.lotNo',
                'c.serialNo',
                'c.assignedQty',
                'c.returnedQty',
                'c.assignedAt',
                'c.status as assignmentStatus',
            ])
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as "productCode"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw("COALESCE(
                CASE
                WHEN c.\"custodyType\" = 'vehicle' AND mi.\"issueType\" = 'vehicle' AND mi.\"vehicleId\" IS NOT NULL THEN
                    COALESCE((
                    SELECT MIN(TRIM(v2.\"vehicleNo\"))
                    FROM vehicles v2
                    WHERE CAST(v2.\"externalTransportId\" AS text) = CAST(mi.\"vehicleId\" AS text)
                        AND TRIM(COALESCE(v2.\"vehicleNo\", '')) <> ''
                    HAVING COUNT(DISTINCT LOWER(TRIM(v2.\"vehicleNo\"))) = 1
                    ), 'Vehicle mapping unverified')
                ELSE NULL
                END,
                NULLIF(CONCAT_WS(' ', emp.first_name, emp.last_name), ''),
                v.\"vehicleNo\", dep.name, proj.\"projectName\", f.\"flockName\", sh.name
            ) as \"holderName\"")            ->selectRaw('u.name as uom')
            // External Transport id of the vehicle from two independent sources:
            //  - the material issue that created the custody (mi.vehicleId is EXTERNAL)
            //  - the vehicle row the custody holder id points at
            ->selectRaw('CASE WHEN mi."issueType" = \'vehicle\' AND mi."vehicleId" IS NOT NULL THEN CAST(mi."vehicleId" AS bigint) END as "issueVehicleExternalId"')
            ->selectRaw('CAST(v."externalTransportId" AS bigint) as "holderVehicleExternalId"')
            ->selectRaw('mi."issueNo" as "sourceDocumentNo"');
    }

    private function sectorStockQuery(array $productIds = [], ?int $sectorId = null, ?array $sectorIds = null)
    {
        return DB::table('stocks as s')
            ->leftJoin('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->whereNull('s.deleted_at')
            ->where('s.stockCondition', Stock::CONDITION_USED)
            ->where('s.stockPool', Stock::POOL_IN_CUSTODY)
            ->where('s.quantity', '>', 0)
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))
                    ->from('stock_custody_assignments as ca')
                    ->whereColumn('ca.stockId', 's.id')
                    ->whereIn('ca.status', self::ACTIVE_ASSIGNMENT_STATUSES)
                    ->whereNull('ca.deleted_at')
                    ->whereRaw('ca."assignedQty" - COALESCE(ca."returnedQty", 0) > 0');
            })
            ->when($productIds !== [], fn ($q) => $q->whereIn('s.productId', $productIds))
            ->when($sectorId !== null, fn ($q) => $q->where('s.sectorId', $sectorId))
            ->when($sectorIds !== null, fn ($q) => $q->whereIn('s.sectorId', $sectorIds))
            ->select([
                's.id',
                's.companyId',
                's.productId',
                's.sectorId',
                's.batchNo',
                's.lotNo',
                's.serialNo',
                's.quantity',
            ])
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as "productCode"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw('u.name as uom');
    }

    private function custodyLineArray(object $row): array
    {
        $assignedQty = (float) $row->assignedQty;
        $returnedQty = (float) ($row->returnedQty ?? 0);
        $balance = max($assignedQty - $returnedQty, 0);
        $holderType = $this->normalizeHolderType($row->custodyType);

        // A serial's vehicle holderId is ALWAYS vehicles.externalTransportId, never
        // vehicles.id. The custody row stores its own holder id, so translate it —
        // writing it as-is attaches the serial to whichever vehicle happens to own
        // that number as an external id.
        $holderId = (int) $row->custodyHolderId;
        $vehicleIdConflict = false;

        if ($holderType === 'vehicle') {
            $fromIssue = $row->issueVehicleExternalId !== null ? (int) $row->issueVehicleExternalId : null;
            $fromHolder = $row->holderVehicleExternalId !== null ? (int) $row->holderVehicleExternalId : null;

            $vehicleIdConflict = $fromIssue !== null && $fromHolder !== null && $fromIssue !== $fromHolder;
            $holderId = $fromIssue ?? $fromHolder ?? 0; // 0 = unresolved, assign() refuses it
        }

        return [
            'id' => (int) $row->id,
            'lineType' => self::LINE_CUSTODY,
            'companyId' => (int) $row->companyId,
            'custodyType' => $holderType,
            'custodyHolderId' => (int) $row->custodyHolderId,
            'vehicleIdConflict' => $vehicleIdConflict,
            'holderId' => $holderId,
            'holderName' => $row->holderName,
            'holderSort' => self::HOLDER_SORT[$holderType] ?? 99,
            'productId' => (int) $row->productId,
            'productName' => $row->productName,
            'productCode' => $row->productCode,
            'sectorId' => (int) $row->sectorId,
            'sectorName' => $row->sectorName,
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'uom' => $row->uom,
            'stockId' => $row->stockId ? (int) $row->stockId : null,
            'assignedQty' => $assignedQty,
            'returnedQty' => $returnedQty,
            'balanceQty' => $balance,
            'serialNo' => $row->serialNo,
            'assignedAt' => $row->assignedAt ? substr((string) $row->assignedAt, 0, 10) : null,
            'sourceDocumentNo' => $row->sourceDocumentNo,
            'status' => $row->assignmentStatus,
        ];
    }

    private function sectorStockLineArray(object $row): array
    {
        $balance = max((float) $row->quantity, 0);

        return [
            'id' => (int) $row->id,
            'lineType' => self::LINE_SECTOR_STOCK,
            'companyId' => (int) $row->companyId,
            'custodyType' => 'sector',
            'holderId' => (int) $row->sectorId,
            'holderName' => $row->sectorName,
            'holderSort' => self::HOLDER_SORT['sector'] ?? 99,
            'productId' => (int) $row->productId,
            'productName' => $row->productName,
            'productCode' => $row->productCode,
            'sectorId' => (int) $row->sectorId,
            'sectorName' => $row->sectorName,
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'uom' => $row->uom,
            'stockId' => (int) $row->id,
            'assignedQty' => $balance,
            'returnedQty' => 0.0,
            'balanceQty' => $balance,
            'serialNo' => $row->serialNo,
            'assignedAt' => null,
            'sourceDocumentNo' => null,
            'status' => null,
        ];
    }

    private function decorated(Collection $lines, ?array $sectorIds = null): Collection
    {
        if ($lines->isEmpty()) {
            return $lines;
        }

        $state = $this->resolveState($lines, $sectorIds);

        return $lines->map(fn (array $line) => $this->decorateLine($line, $state));
    }

    private function decorateLine(array $line, array $state): array
    {
        $key = $this->lineKey($line);
        $fallbackTotal = (int) floor($line['balanceQty'] + 0.000001);
        $s = $state[$key] ?? [
            'totalItems' => $fallbackTotal,
            'assignedCount' => 0,
            'unassignedCount' => $fallbackTotal,
            'countMismatch' => false,
            'fractional' => ($line['balanceQty'] - $fallbackTotal) > 0.000001,
            'serials' => [],
        ];

        return $line + [
            'totalItems' => $s['totalItems'],
            'serialsAssigned' => $s['assignedCount'],
            'serialsMissing' => $s['unassignedCount'],
            'fullySerialised' => $s['totalItems'] > 0 && $s['unassignedCount'] === 0,
            'countMismatch' => $s['countMismatch'],
            'fractional' => $s['fractional'],
        ];
    }

    private function lineState(array $line, ?array $sectorIds = null): array
    {
        $state = $this->resolveState(collect([$line]), $sectorIds);
        $key = $this->lineKey($line);

        if (isset($state[$key])) {
            return $state[$key];
        }

        $total = (int) floor($line['balanceQty'] + 0.000001);

        return [
            'totalItems' => $total,
            'assignedCount' => 0,
            'unassignedCount' => $total,
            'countMismatch' => false,
            'fractional' => ($line['balanceQty'] - $total) > 0.000001,
            'serials' => [],
        ];
    }

    /**
     * Complete serial picture for every live line of the same (holder, product)
     * groups as the given targets. Sibling lines are resolved together so
     * unlinked serials are distributed deterministically in line-id order.
     *
     * @return array<string, array{totalItems:int, assignedCount:int, unassignedCount:int, countMismatch:bool, fractional:bool, serials:array}>
     */
    private function resolveState(Collection $targets, ?array $sectorIds = null): array
    {
        $productIds = $targets->pluck('productId')->unique()->filter()->values()->all();
        if ($productIds === []) {
            return [];
        }

        $universe = $this->rawLines($productIds, null, $sectorIds);
        if ($universe->isEmpty()) {
            return [];
        }

        $linkedByAssignment = [];
        $custodyIds = $universe->where('lineType', self::LINE_CUSTODY)->pluck('id')->all();
        if ($custodyIds !== []) {
            $linkedByAssignment = InventorySerial::query()
                ->whereIn('custodyAssignmentId', $custodyIds)
                ->orderBy('id')
                ->get()
                ->groupBy('custodyAssignmentId');
        }

        $candidates = InventorySerial::query()
            ->whereIn('productId', $productIds)
            ->whereIn('status', self::HELD_STATUSES)
            ->whereNull('custodyAssignmentId')
            ->whereNotNull('holderType')
            ->whereNotNull('holderId')
            ->orderBy('id')
            ->get();

        $state = [];

        foreach ($universe->groupBy(fn (array $line) => $this->groupKey($line)) as $key => $groupLines) {
            $groupLines = $groupLines->sortBy('id')->values();

            $buckets = [];
            foreach ($groupLines as $line) {
                $lineKey = $this->lineKey($line);
                $totalItems = (int) floor($line['balanceQty'] + 0.000001);
                $bucket = ['line' => $line, 'serials' => [], 'seen' => [], 'totalItems' => $totalItems];

                foreach ($linkedByAssignment[$line['id']] ?? [] as $serial) {
                    $lower = mb_strtolower((string) $serial->serial_no);
                    if (isset($bucket['seen'][$lower])) {
                        continue;
                    }
                    $bucket['seen'][$lower] = true;
                    $bucket['serials'][] = $this->serialEntry($serial, 'linked');
                }

                foreach ($this->productSerials->parseSerials($line['serialNo']) as $token) {
                    $lower = mb_strtolower($token);
                    if (isset($bucket['seen'][$lower])) {
                        continue;
                    }
                    $bucket['seen'][$lower] = true;
                    $bucket['serials'][] = [
                        'serialId' => null,
                        'serial_no' => $token,
                        'barcode_no' => null,
                        'status' => null,
                        'source' => 'legacy',
                    ];
                }

                $buckets[$lineKey] = $bucket;
            }

            [$holderType, $holderId, $productId] = explode(':', $key);

            // Serials already claimed by any sibling line (linked or legacy text) must not be re-used from the pool.
            $claimed = [];
            foreach ($buckets as $b) {
                foreach (array_keys($b['seen']) as $lower) {
                    $claimed[$lower] = true;
                }
            }

            $pool = $candidates->filter(fn (InventorySerial $serial) => (int) $serial->productId === (int) $productId
                && (int) $serial->holderId === (int) $holderId
                && $this->normalizeHolderType($serial->holderType) === $holderType
                && !isset($claimed[mb_strtolower((string) $serial->serial_no)])
            )->values()->all();

            // Leftover sector rows claim serials that point at their exact stock row first.
            foreach ($groupLines as $line) {
                if ($line['lineType'] !== self::LINE_SECTOR_STOCK || !$line['stockId']) {
                    continue;
                }

                $lineKey = $this->lineKey($line);
                foreach ($pool as $index => $serial) {
                    if (!$serial->stockId || (int) $serial->stockId !== (int) $line['stockId']) {
                        continue;
                    }
                    if ($this->bucketFull($buckets[$lineKey])) {
                        break;
                    }
                    $this->pushCandidate($buckets[$lineKey], $serial);
                    unset($pool[$index]);
                }
                $pool = array_values($pool);
            }

            // The rest fill the holder's lines in id order, each capped at floor(balance).
            foreach ($groupLines as $line) {
                $lineKey = $this->lineKey($line);
                foreach ($pool as $index => $serial) {
                    if ($this->bucketFull($buckets[$lineKey])) {
                        break;
                    }
                    $this->pushCandidate($buckets[$lineKey], $serial);
                    unset($pool[$index]);
                }
                $pool = array_values($pool);
                if ($pool === []) {
                    break;
                }
            }

            foreach ($buckets as $lineKey => $bucket) {
                $assignedCount = count($bucket['serials']);
                $state[$lineKey] = [
                    'totalItems' => $bucket['totalItems'],
                    'assignedCount' => $assignedCount,
                    'unassignedCount' => max(0, $bucket['totalItems'] - $assignedCount),
                    'countMismatch' => $assignedCount > $bucket['totalItems'],
                    'fractional' => ($bucket['line']['balanceQty'] - $bucket['totalItems']) > 0.000001,
                    'serials' => $bucket['serials'],
                ];
            }
        }

        return $state;
    }

    private function bucketFull(array $bucket): bool
    {
        return count($bucket['serials']) >= $bucket['totalItems'];
    }

    private function pushCandidate(array &$bucket, InventorySerial $serial): void
    {
        $lower = mb_strtolower((string) $serial->serial_no);
        if (isset($bucket['seen'][$lower])) {
            return;
        }

        $bucket['seen'][$lower] = true;
        $bucket['serials'][] = $this->serialEntry($serial, 'matched');
    }

    private function serialEntry(InventorySerial $serial, string $source): array
    {
        return [
            'serialId' => $serial->id,
            'serial_no' => $serial->serial_no,
            'barcode_no' => $serial->barcode_no,
            'status' => $serial->status,
            'source' => $source,
        ];
    }

    // ------------------------------------------------------------- blobs

    /** Keep the legacy comma-separated blobs on the custody line and the stock row in step. */
    private function syncSerialBlobs(array $line, array $mergedSerials): void
    {
        if ($line['lineType'] === self::LINE_CUSTODY) {
            DB::table('stock_custody_assignments')
                ->where('id', $line['id'])
                ->update(['serialNo' => $mergedSerials === [] ? null : implode(', ', $mergedSerials)]);

            if ($line['stockId']) {
                $siblingBlobs = DB::table('stock_custody_assignments')
                    ->where('stockId', $line['stockId'])
                    ->whereNull('deleted_at')
                    ->whereIn('status', self::ACTIVE_ASSIGNMENT_STATUSES)
                    ->pluck('serialNo')
                    ->all();

                // The stock row blob is the union of its assignments: keep serials that
                // already live on the row but are not attributed to an assignment yet.
                $stock = Stock::query()->find((int) $line['stockId']);
                if ($stock && (string) $stock->serialNo !== '') {
                    array_unshift($siblingBlobs, (string) $stock->serialNo);
                }

                $this->updateStockBlob((int) $line['stockId'], $this->mergeSerialLists($siblingBlobs));

                return;
            }

            return;
        }

        $this->updateStockBlob((int) $line['stockId'], $mergedSerials);
    }

    private function updateStockBlob(int $stockId, array $serials): void
    {
        $stock = Stock::query()->find($stockId);
        if (!$stock) {
            return;
        }

        $blob = $serials === [] ? null : implode(', ', $serials);
        if ((string) $stock->serialNo === (string) $blob) {
            return;
        }

        $stock->serialNo = $blob;
        $stock->save(); // StockObserver syncs the per-serial registry
    }

    /** @param array<int, ?string> $lists */
    private function mergeSerialLists(array $lists): array
    {
        $seen = [];
        $out = [];

        foreach ($lists as $list) {
            foreach ($this->productSerials->parseSerials($list) as $token) {
                $lower = mb_strtolower($token);
                if (isset($seen[$lower])) {
                    continue;
                }
                $seen[$lower] = true;
                $out[] = $token;
            }
        }

        return $out;
    }

    // ------------------------------------------------------------- helpers

    private function lineKey(array $line): string
    {
        return $line['lineType'] . ':' . $line['id'];
    }

    private function groupKey(array $line): string
    {
        return $line['custodyType'] . ':' . (int) $line['holderId'] . ':' . (int) $line['productId'];
    }

    private function normalizeHolderType(?string $type): ?string
    {
        if ($type === null || $type === '') {
            return null;
        }

        return InventorySerial::HOLDER_TYPE_ALIASES[$type] ?? $type;
    }
}