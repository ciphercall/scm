<?php

namespace App\Services;

use App\Models\{MaterialIssue, MaterialIssueItem, MaterialReturn, MaterialReturnItem, QuarantineEntry, Stock, StockCustodyAssignment, StockLedger, Vehicle};
use App\Services\Integration\TransportVehicleEnsureService;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class MaterialReturnService
{
    /**
     * Issue/entity types used in the Material Return form. Used/in-custody stock
     * covered by an active assignment with one of these custody types is not
     * shown in the "Others" (non-entity) product dropdown.
     */
    private const ENTITY_CUSTODY_TYPES = ['department', 'project', 'employee', 'flock', 'vehicle', 'sector', 'user', 'custody'];

    /**
     * Map an issue type to the custody types that represent it in
     * stock_custody_assignments. Employee has legacy 'user'/'custody' variants.
     */
    private function issueTypeToCustodyTypes(string $issueType): array
    {
        return match ($issueType) {
            'employee' => ['employee', 'user', 'custody'],
            'department' => ['department'],
            'project' => ['project'],
            'flock' => ['flock'],
            'vehicle' => ['vehicle'],
            'sector' => ['sector'],
            default => [],
        };
    }

    public function __construct(
        protected StockService $stockService,
        protected CustodyService $custodyService,
        protected TransportVehicleEnsureService $transportEnsureService
    ) {
    }

    /**
     * Vehicle custody may be keyed by the local vehicles.id or the external
     * transport id — expand a holder filter to cover both id spaces.
     *
     * @param  array<int, string>  $custodyTypes
     * @return array<int, int>
     */
    private function holderIdsForCustodyTypes(array $custodyTypes, int $holderId, ?int $companyId = null): array
    {
        if (in_array('vehicle', $custodyTypes, true)) {
            return $this->transportEnsureService->custodyHolderIdsForExternalId($holderId, $companyId);
        }

        return [$holderId];
    }

    /**
     * Restrict a stock_custody_assignments query to ONE holder.
     *
     * Vehicle custody is keyed by two id spaces: material issues store the
     * EXTERNAL transport id, while opening balances / the vehicle-stock page /
     * quarantine store the LOCAL vehicles.id. The two spaces overlap (e.g.
     * external 45 = DM-DA-12-6486, local 45 = DM-DA-11-9908), so a bare number
     * can belong to two different vehicles. Where a number is ambiguous, the
     * source document decides: MaterialIssue rows are external-keyed, every
     * other row is local-keyed. Non-ambiguous numbers accept any row.
     *
     * $holderId is the EXTERNAL transport id (what the vehicle dropdown sends).
     * $prefix is the column prefix for aliased queries (e.g. "ca.").
     */
    private function scopeCustodyHolder($query, array $custodyTypes, int $holderId, ?int $companyId = null, string $prefix = '')
    {
        $holderCol = $prefix . 'custodyHolderId';

        if (!in_array('vehicle', $custodyTypes, true)) {
            return $query->whereIn($holderCol, [$holderId]);
        }

        $vehicles = fn () => Vehicle::query()->when($companyId, fn ($q) => $q->where('companyId', $companyId));

        // Every local vehicles.id carrying this external id (duplicate vehicle
        // records for one transport id exist, so this can be more than one).
        $localIds = $vehicles()
            ->where('externalTransportId', $holderId)
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();

        // external id is also the local id of a DIFFERENT vehicle
        $externalAmbiguous = $vehicles()
            ->where('id', $holderId)
            ->whereNotIn('id', $localIds ?: [0])
            ->exists();

        // a local id is also the external id of a DIFFERENT vehicle
        $localAmbiguous = !empty($localIds) && $vehicles()
            ->whereIn('externalTransportId', $localIds)
            ->whereNotIn('id', $localIds)
            ->exists();

        $localIds = array_values(array_diff($localIds, [$holderId]));

        $isIssueSource = 'COALESCE(' . $prefix . '"sourceDocumentType", \'\') LIKE \'%MaterialIssue\'';

        return $query->where(function ($w) use ($holderCol, $holderId, $localIds, $externalAmbiguous, $localAmbiguous, $isIssueSource) {
            $w->where(function ($x) use ($holderCol, $holderId, $externalAmbiguous, $isIssueSource) {
                $x->where($holderCol, $holderId);
                if ($externalAmbiguous) {
                    $x->whereRaw($isIssueSource);
                }
            });

            if (!empty($localIds)) {
                $w->orWhere(function ($x) use ($holderCol, $localIds, $localAmbiguous, $isIssueSource) {
                    $x->whereIn($holderCol, $localIds);
                    if ($localAmbiguous) {
                        $x->whereRaw('NOT (' . $isIssueSource . ')');
                    }
                });
            }
        });
    }

    public function unassignedUsedStockForSector(
        ?int $companyId,
        ?array $effectiveSectorIds,
        int $sectorId,
        ?string $search = null,
        ?int $productId = null
    ): array {
        $query = DB::table('stocks as s')
            ->join('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->whereNull('s.deleted_at')
            ->where('s.stockCondition', Stock::CONDITION_USED)
            ->where('s.stockPool', Stock::POOL_IN_CUSTODY)
            ->where('s.quantity', '>', 0)
            ->where('s.sectorId', $sectorId)
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))
                    ->from('stock_custody_assignments as ca')
                    ->whereColumn('ca.stockId', 's.id')
                    ->whereNull('ca.deleted_at')
                    ->whereIn('ca.status', ['active', 'partially_returned'])
                    ->whereIn('ca.custodyType', self::ENTITY_CUSTODY_TYPES)
                    ->whereRaw('ca."assignedQty" - COALESCE(ca."returnedQty", 0) > 0');
            });

        if ($companyId !== null) {
            $query->where('s.companyId', $companyId);
        }

        if ($effectiveSectorIds !== null && count($effectiveSectorIds) > 0) {
            $query->whereIn('s.sectorId', $effectiveSectorIds);
        }

        if ($productId !== null) {
            $query->where('s.productId', $productId);
        }

        if (!empty($search)) {
            $term = '%' . trim($search) . '%';
            $query->where(function ($q) use ($term) {
                $q->where('p.productName', 'ilike', $term)
                    ->orWhere('p.productId', 'ilike', $term)
                    ->orWhere('s.batchNo', 'ilike', $term)
                    ->orWhere('s.lotNo', 'ilike', $term)
                    ->orWhere('s.serialNo', 'ilike', $term);
            });
        }

        $rows = $query
            ->selectRaw('s.id as "stockId"')
            ->selectRaw('s."productId"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as "sku"')
            ->selectRaw('s."sectorId"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw('s."batchNo"')
            ->selectRaw('s."lotNo"')
            ->selectRaw('s."serialNo"')
            ->selectRaw('s.quantity as "qty"')
            ->selectRaw('s."unitCost"')
            ->selectRaw('u.name as "uom"')
            ->selectRaw('u.id as "uomId"')
            ->orderBy('p.productName')
            ->orderByRaw('s."batchNo"')
            ->orderByRaw('s."lotNo"')
            ->limit(500)
            ->get();

        return $rows->map(fn (object $row) => [
            'stockId' => (int) $row->stockId,
            'productId' => (int) $row->productId,
            'productName' => (string) $row->productName,
            'sku' => (string) $row->sku,
            'sectorId' => (int) $row->sectorId,
            'sectorName' => (string) ($row->sectorName ?? '-'),
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'serialNo' => $row->serialNo,
            'qty' => (float) $row->qty,
            'unitCost' => (float) ($row->unitCost ?? 0),
            'uom' => (string) ($row->uom ?? ''),
            'uomId' => $row->uomId ? (int) $row->uomId : null,
        ])->all();
    }

    /**
     * Return a list of used/in-custody stock rows for a given sector and
     * issue/custody type, mirroring the Current Stock used-by-recipient
     * split. Each custody-backed stock row is its own entry (a product can
     * appear multiple times — once per backing stock row/batch), matching
     * what Current Stock shows under that holder type.
     */
    public function custodyProductsForSector(
        ?int $companyId,
        ?array $effectiveSectorIds,
        int $sectorId,
        string $issueType,
        ?int $custodyHolderId = null,
        ?string $search = null,
        ?int $productId = null,
    ): array {
        $custodyTypes = $this->issueTypeToCustodyTypes($issueType);

        if (empty($custodyTypes)) {
            return [];
        }

        $perStockQuery = DB::table('stock_custody_assignments as ca')
            ->join('stocks as s', 's.id', '=', 'ca.stockId')
            ->join('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->whereNull('s.deleted_at')
            ->whereNull('ca.deleted_at')
            ->where('s.stockCondition', Stock::CONDITION_USED)
            ->where('s.stockPool', Stock::POOL_IN_CUSTODY)
            ->where('s.quantity', '>', 0)
            ->where('s.sectorId', $sectorId)
            ->where('ca.sectorId', $sectorId)
            ->whereIn('ca.status', ['active', 'partially_returned'])
            ->whereIn('ca.custodyType', $custodyTypes)
            ->whereRaw('ca."assignedQty" - COALESCE(ca."returnedQty", 0) > 0')
            ->when($custodyHolderId !== null, fn ($q) => $this->scopeCustodyHolder($q, $custodyTypes, $custodyHolderId, $companyId, 'ca.'))
            ->when($companyId !== null, fn ($q) => $q->where('s.companyId', $companyId))
            ->when($effectiveSectorIds !== null && count($effectiveSectorIds) > 0, fn ($q) => $q->whereIn('s.sectorId', $effectiveSectorIds))
            ->when($productId !== null, fn ($q) => $q->where('s.productId', $productId))
            ->when(!empty($search), function ($q) use ($search) {
                $term = '%' . trim($search) . '%';
                $q->where(function ($sq) use ($term) {
                    $sq->where('p.productName', 'ilike', $term)
                        ->orWhere('p.productId', 'ilike', $term)
                        ->orWhere('s.batchNo', 'ilike', $term);
                });
            })
            ->groupBy(
                's.id',
                's.productId',
                's.quantity',
                'p.id',
                'p.productName',
                'p.productId',
                's.sectorId',
                'sec.name',
                'sec.salesPointName',
                's.batchNo',
                's.lotNo',
                's.serialNo',
                's.unitCost',
                'u.name',
                'u.id'
            )
            ->selectRaw('s.id as "stockId"')
            ->selectRaw('s."productId"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as "sku"')
            ->selectRaw('s."sectorId"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw('s."batchNo"')
            ->selectRaw('s."lotNo"')
            ->selectRaw('s."serialNo"')
            ->selectRaw('s."unitCost"')
            ->selectRaw('u.name as "uom"')
            ->selectRaw('u.id as "uomId"')
            // Outstanding type-matched custody, clamped to the physical stock
            // row — a stale over-stated assignment can never offer more than
            // what is actually held in custody.
            ->selectRaw('LEAST(SUM(ca."assignedQty" - COALESCE(ca."returnedQty", 0)), s.quantity) as "qty"')
            ->selectRaw('s.quantity as "stockQuantity"')
            // Outstanding custody NOT created by a Material Issue (opening
            // balance / convergence / any legacy row). Derived dynamically
            // from sourceDocumentType, so no data migration or label column
            // is needed — any assignment without an issue source counts.
            ->selectRaw('COALESCE(SUM(CASE WHEN COALESCE(ca."sourceDocumentType", \'\') NOT LIKE \'%MaterialIssue\' THEN ca."assignedQty" - COALESCE(ca."returnedQty", 0) ELSE 0 END), 0) as "nonIssueQty"')
            ->selectRaw('SUM(ca."assignedQty" - COALESCE(ca."returnedQty", 0)) as "outstandingQty"')
            ->orderBy('s.productId')
            ->orderByRaw('SUM(ca."assignedQty" - COALESCE(ca."returnedQty", 0)) DESC');

        $rows = $perStockQuery->get();

        return collect($rows)->map(fn (object $row) => [
            'stockId' => (int) $row->stockId,
            'productId' => (int) $row->productId,
            'productName' => (string) $row->productName,
            'sku' => (string) $row->sku,
            'sectorId' => (int) $row->sectorId,
            'sectorName' => (string) ($row->sectorName ?? '-'),
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'serialNo' => $row->serialNo,
            'qty' => (float) $row->qty,
            'stockQuantity' => (float) ($row->stockQuantity ?? 0),
            'unitCost' => (float) ($row->unitCost ?? 0),
            'uom' => (string) ($row->uom ?? ''),
            'uomId' => $row->uomId ? (int) $row->uomId : null,
            // 'issue'            -> every outstanding unit came from a Material Issue
            // 'opening_balance'  -> none of it is tied to an issue (return via direct custody)
            // 'mixed'            -> part issue-backed, part not
            'sourceKind' => $this->custodySourceKind(
                (float) ($row->nonIssueQty ?? 0),
                (float) ($row->outstandingQty ?? 0),
            ),
        ])->all();
    }

    private function custodySourceKind(float $nonIssueQty, float $outstandingQty): string
    {
        if ($nonIssueQty <= 0.00005) {
            return 'issue';
        }

        return $nonIssueQty >= $outstandingQty - 0.00005 ? 'opening_balance' : 'mixed';
    }

    public function create(array $data): MaterialReturn
    {
        return DB::transaction(function () use ($data) {

            // `issueIds` (the full multi-issue selection) is NOT a column on
            // material_returns — only `issueId` (the primary/first issue)
            // is. With $guarded = [] on the model, leaving `issueIds` in
            // $data would make Eloquent try to INSERT a non-existent
            // "issueIds" column and blow up. Pull it out here and store it
            // via the material_return_issues pivot instead.
            $issueIds = $this->normalizeIssueIds($data['issueIds'] ?? null);
            unset($data['issueIds']);

            // Fall back to the primary issue if issueIds wasn't sent at all
            // (e.g. an older client, or a single-issue return).
            if (empty($issueIds) && !empty($data['issueId'])) {
                $issueIds = [(int) $data['issueId']];
            }

            // Keep issueId (the single FK column) pointed at the first
            // selected issue, exactly like before — nothing about that
            // column's meaning changes.
            if (!empty($issueIds)) {
                $data['issueId'] = $issueIds[0];
            }

            $data['status'] = $data['status'] ?? 'draft';
            $data['returnType'] = $data['returnType'] ?? 'excess_return';

            $data['returnNo'] = $this->generateReturnNo();

            $materialReturn = MaterialReturn::create($data);

            if (!empty($issueIds)) {
                $materialReturn->issues()->sync($issueIds);
            }

            return $materialReturn;
        });
    }

    private function generateReturnNo(): string
    {
        $year = now()->format('y');
        $month = now()->format('m');
        $prefix = "MR-{$year}{$month}";
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = MaterialReturn::withTrashed()
            ->where('returnNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $nextSequence = $last
            ? ((int) substr($last->returnNo, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
    }

    /**
     * Accepts whatever shape the client sent (array of ids, array of
     * numeric strings, comma-separated string, etc.) and returns a clean
     * array of unique positive ints, or [] if nothing usable was sent.
     */
    private function normalizeIssueIds($issueIds): array
    {
        if (empty($issueIds)) {
            return [];
        }

        if (is_string($issueIds)) {
            $issueIds = explode(',', $issueIds);
        }

        return collect($issueIds)
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();
    }

    // Locate createFromIssue inside MaterialReturnService.php
    public function createFromIssue(MaterialIssue $issue, int $userId, array $items): MaterialReturn
    {
        return DB::transaction(function () use ($issue, $userId, $items) {

            $return = $this->create([
                'companyId'    => $issue->companyId,
                'sectorId'     => $issue->sectorId,      // Correctly aligns with Issue Sector
                'departmentId' => $issue->departmentId,  // Correctly aligns with Issue Department
                'issueId'      => $issue->id,
                'projectId'    => $issue->projectId,
                'returnedBy'   => $userId,
                'createdBy'    => $userId,
                'returnDate'   => now(),
                'status'       => 'draft',
                
                // Newly introduced metadata tracking dimensions
                'returnTypeId' => $issue->returnTypeId ?? null,
                'flockId'      => $issue->flockId ?? null,
                'vehicleId'    => $issue->vehicleId ?? null,
                'employeeId'   => $issue->employeeId ?? null,
            ]);

            foreach ($items as $itemData) {
                $this->addItem($return, $itemData);
            }

            return $return;
        });
    }

    public function update(MaterialReturn $return, array $data): MaterialReturn
    {
        $this->ensureStatus($return, ['draft', 'pending_inspection'], 'Only draft or pending inspection returns can be edited.');

        $issueIds = $this->normalizeIssueIds($data['issueIds'] ?? null);
        unset($data['issueIds']);

        if (!empty($issueIds)) {
            $data['issueId'] = $issueIds[0];
        }

        $return->update($data);

        if (!empty($issueIds)) {
            $return->issues()->sync($issueIds);
        }

        return $return;
    }

    public function delete(MaterialReturn $return): bool
    {
        $this->ensureStatus($return, ['draft', 'pending_inspection'], 'Only draft or pending inspection returns can be deleted.');
        return $return->delete();
    }


    private function validateDraftReturnSerials(MaterialReturn $return, array $payload, ?MaterialReturnItem $existing = null): void
    {
        $product = \App\Models\Product::query()->find((int) ($payload['productId'] ?? $existing?->productId ?? 0));
        if (!filter_var($product?->hasSerialTracking ?? false, FILTER_VALIDATE_BOOLEAN)) return;
        $qty = (float) ($payload['returnedQty'] ?? $existing?->returnedQty ?? 0);
        if ($qty <= 0.0001) return;
        $raw = trim((string) ($payload['serialNo'] ?? $existing?->serialNo ?? ''));
        // Serial numbers are mandatory for serial-tracked products.
        if ($raw === '') {
            throw ValidationException::withMessages(['serialNo' => ["{$product->productName}: select {$qty} serial number(s) to return."]]);
        }
        $names = array_values(array_filter(array_map('trim', explode(',', $raw))));
        if (abs(count($names) - $qty) > 0.0001) {
            throw ValidationException::withMessages(['serialNo' => ['Selected serial count must equal returned quantity.']]);
        }
        if (count(array_unique(array_map('strtolower', $names))) !== count($names)) {
            throw ValidationException::withMessages(['serialNo'=>['Duplicate serial selection.']]);
        }
        $tempItem = $existing ?: new MaterialReturnItem();
        $tempItem->fill($payload);
        [$type, $holderId] = $this->expectedSerialReturnHolder($return, $tempItem);
        if (!$type || !$holderId) throw ValidationException::withMessages(['serialNo'=>['Select the original issue/holder before selecting serials.']]);
        $issuedOnLine = $this->issueItemSerialNames($payload['issueItemId'] ?? $existing?->issueItemId);
        foreach ($names as $name) {
            if ($issuedOnLine !== null && !in_array(mb_strtolower($name), $issuedOnLine, true)) {
                throw ValidationException::withMessages(['serialNo'=>["Serial {$name} was not issued on the selected issue line."]]);
            }
            $serial = \App\Models\InventorySerial::query()
                ->where('companyId', $return->companyId)->where('productId', $product->id)
                ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])->first();
            if (!$serial || !in_array($serial->status, ['issued','in_use'], true)
                || !in_array($serial->holderType, $type === 'employee' ? ['employee','user','custody'] : [$type], true)
                || (int) $serial->holderId !== $holderId || (int) $serial->sectorId !== (int) $return->sectorId) {
                throw ValidationException::withMessages(['serialNo'=>["Serial {$name} is not currently held by the selected recipient."]]);
            }
        }
    }

    public function addItem(MaterialReturn $return, array $data): MaterialReturnItem
    {
        $this->ensureStatus($return, ['draft', 'pending_inspection'], 'Only draft or pending inspection returns can be edited.');
        $payload = $this->prepareItemPayload($data);
        $this->validateDraftReturnSerials($return, $payload);
        $item = $return->items()->create($payload);
        $this->recalculateTotals($return->fresh());

        return $item;
    }

    public function updateItem(MaterialReturnItem $item, array $data): MaterialReturnItem
    {
        $this->ensureStatus($item->return, ['draft', 'pending_inspection'], 'Only draft or pending inspection returns can be edited.');
        $payload = $this->prepareItemPayload($data);
        if (!array_key_exists('serialNo', $data) && ($payload['serialNo'] ?? '') === '' && $item->serialNo) {
            $payload['serialNo'] = $item->serialNo; // partial update: keep the saved serials
        }
        $this->validateDraftReturnSerials($item->return, $payload, $item);
        $item->update($payload);
        $this->recalculateTotals($item->return->fresh());

        return $item;
    }

    public function removeItem(MaterialReturnItem $item): bool
    {
        $this->ensureStatus($item->return, ['draft', 'pending_inspection'], 'Only draft or pending inspection returns can be edited.');
        $return = $item->return;
        $deleted = $item->delete();

        if ($deleted) {
            $this->recalculateTotals($return->fresh());
        }

        return $deleted;
    }

    public function recalculateTotals(MaterialReturn $return)
    {
        $totalItems = $return->items()->count();
        $totalQty = $return->items()->sum('returnedQty');
        $totalValue = $return->items()->sum('totalCost');

        $return->update([
            'totalItems' => $totalItems,
            'totalQty' => $totalQty,
            'totalValue' => $totalValue,
        ]);
    }

    public function submit(MaterialReturn $return): MaterialReturn
    {
        $this->ensureStatus($return, ['draft'], 'Only draft returns can be submitted.');
        $this->ensureHasItems($return);
        $return->update(['status' => 'pending_inspection']);
        return $return;
    }

    public function inspect(MaterialReturn $materialReturn, int $userId, array $items): void
    {
        DB::transaction(function () use ($materialReturn, $userId, $items) {
            foreach ($items as $itemData) {
                if (!isset($itemData['id'])) {
                    throw new \InvalidArgumentException("Missing required item attribute: id");
                }

                $returnItem = MaterialReturnItem::where('returnId', $materialReturn->id)
                    ->findOrFail($itemData['id']);

                $acceptedQty = (float) ($itemData['acceptedQty'] ?? 0);
                $rejectedQty = (float) ($itemData['rejectedQty'] ?? 0);
                $returnedQty = (float) $returnItem->returnedQty;

                if (abs(($acceptedQty + $rejectedQty) - $returnedQty) > 0.0001) {
                    throw ValidationException::withMessages([
                        'inspectionResults' => [
                            'Accepted and rejected quantities must equal the returned quantity for each line.',
                        ],
                    ]);
                }

                $normalizedData = $this->prepareItemPayload(array_merge([
                    'returnedQty' => $returnItem->returnedQty,
                    'issueItemId' => $returnItem->issueItemId ?? null,
                    'stockId' => $returnItem->stockId ?? null,
                ], $itemData));

                $returnItem->update([
                    'acceptedQty' => $normalizedData['acceptedQty'],
                    'rejectedQty' => $normalizedData['rejectedQty'],
                    'condition'   => $normalizedData['condition'] ?? 'good',
                    'status'      => 'inspected',
                ]);
            }

            $materialReturn->update([
                'status'      => 'inspected',
                'inspectedBy' => $userId,
                'inspectedAt' => now(),
            ]);
        });
    }

    /**
     * Accept an inspected return and restock it.
     *
     * Lines whose condition is "damaged" are restocked straight into the QUARANTINE pool of
     * the origin sector and linked to ONE DRAFT quarantine entry (origin sector -> recheck
     * sector). Submitting that draft in Quarantine does not move stock again - it is already
     * quarantined - it just starts the review.
     *
     * @param  array{originSectorId?: int|null, quarantineSectorId?: int|null}  $quarantine
     */
    public function accept(MaterialReturn $materialReturn, int $userId, array $quarantine = []): void
    {
        $originSectorId = !empty($quarantine['originSectorId'])
            ? (int) $quarantine['originSectorId']
            : (int) $materialReturn->sectorId;
        $recheckSectorId = !empty($quarantine['quarantineSectorId'])
            ? (int) $quarantine['quarantineSectorId']
            : null;

        // Damaged accepted lines must say where they will be rechecked.
        $hasDamagedAccepted = $materialReturn->items->contains(
            fn ($item) => (float) $item->acceptedQty > 0 && $this->isDamagedCondition($item->condition)
        );

        if ($hasDamagedAccepted && !$recheckSectorId) {
            throw ValidationException::withMessages([
                'quarantineSectorId' => ['Select the Recheck sector - damaged lines are sent to Quarantine for recheck.'],
            ]);
        }

        DB::transaction(function () use ($materialReturn, $userId, $originSectorId, $recheckSectorId) {
            $materialReturn->update([
                'status' => 'accepted',
                'acceptedBy' => $userId,
                'acceptedAt' => now(),
            ]);

            foreach ($materialReturn->items as $item) {
                if ($item->acceptedQty > 0) {
                    $sourceKey = sprintf('material_return:%d:item:%d:restock', $materialReturn->id, $item->id);

                    if (!StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
                        $unitCost = $this->resolveRestockUnitCost($item);
                        $expiryDate = $this->resolveRestockExpiryDate($item);
                         $materialReturn->load('items.issueItem.stock');


                       $this->stockService->addStock([
                        'productId'        => $item->productId,
                        'companyId'        => $materialReturn->companyId,
                        
                        // --- MAPS BACK TO original destination dimensions ---
                        'sectorId'         => $this->isDamagedCondition($item->condition)
                            ? $originSectorId
                            : (int) $materialReturn->sectorId,
                        'departmentId'     => $materialReturn->departmentId, 
                        'projectId'        => $materialReturn->projectId,
                        // ----------------------------------------------------

                        'quantity'         => (float) $item->acceptedQty,
                        'uomId'            => $item->uomId,
                        'usage'            => 'issue',
                        'unitCost'         => $unitCost,
                        'referenceNo'      => $materialReturn->returnNo,
                        'documentType'     => MaterialReturn::class,
                        'documentId'       => $materialReturn->id,
                        'createdBy'        => $userId,
                        'lastMovementType' => 'material_return_restock',
                        'remarks'          => $materialReturn->returnReason,
                        // Restock into the SAME batch/lot the stock was originally
                        // issued from (item-level, not return-level — the return
                        // header itself has no batchNo/expiryDate of its own).
                        'batchNo'          => $item->batchNo,
                        'lotNo'            => $item->lotNo,
                        'serialNo'         => $item->serialNo ?? $item->issueItem?->serialNo,
                        'expiryDate'       => $expiryDate,
                        'stockCondition'   => $this->mapReturnCondition($item->condition),
                        'stockPool'        => $this->mapReturnPool($item->condition),
                        'status'           => $this->mapReturnPool($item->condition) === Stock::POOL_QUARANTINE ? 'quarantine' : 'available',
                        'transactionType'  => $this->mapReturnPool($item->condition) === Stock::POOL_QUARANTINE ? 'quarantine_in' : 'return_in',
                        'sourceKey'        => $sourceKey,
                        // Tracking metadata metrics
                        'returnTypeId'     => $materialReturn->returnTypeId,
                        'flockId'          => $materialReturn->flockId,
                        'vehicleId'        => $materialReturn->vehicleId,
                        'employeeId'       => $materialReturn->employeeId,
                    ]);

                    // The issue side moved this quantity out of "available" and into
                    // a per-sector 'used' holding stock (see MaterialIssueService::deductStock).
                    // Now that it's physically back, that 'used' bucket must shrink by
                    // the same base quantity, or it will keep growing forever. We also
                    // drain the custody assignment(s) backing that stock, otherwise
                    // Current Stock's assignment-based "In Custody" split stays stale.
                    $reducedBaseQty = $this->reduceUsedStock($item, $materialReturn, (float) $item->acceptedQty);
                    $this->drainCustodyAssignmentsForItem($item, $materialReturn, $reducedBaseQty, $userId);
                    }

                    $item->update(['status' => 'restocked']);
                }

                if ($item->rejectedQty > 0) {
                    $this->handleRejected($item);
                }
            }

            // Update serial master and append return ledger in the SAME stock transaction.
            foreach ($materialReturn->items as $serialReturnItem) {
                $this->applyAcceptedReturnSerials($materialReturn, $serialReturnItem, $userId);
            }

            $this->createDraftQuarantineForDamagedLines($materialReturn, $userId, $originSectorId, $recheckSectorId);

            $this->updateIssueReturnedQty($materialReturn);
        });
    }


    /** Lower-cased serials recorded on an issue line, or null when the return line has no issue line. */
    private function issueItemSerialNames($issueItemId): ?array
    {
        if (!$issueItemId) return null;
        return app(\App\Services\InventorySerialIssueService::class)
            ->issuedOnItem((int) $issueItemId)
            ->pluck('serial_no')->map(fn ($n) => mb_strtolower($n))->values()->all();
    }
    private function selectedReturnSerials($item): array
    {
        $raw = is_array($item->serialNo) ? $item->serialNo : explode(',', (string) ($item->serialNo ?? ''));
        $names = array_values(array_filter(array_map('trim', $raw), fn ($x) => $x !== ''));
        if (count($names) !== count(array_unique(array_map('strtolower', $names)))) {
            throw ValidationException::withMessages(['serialNo' => ['Duplicate serial number on return line.']]);
        }
        return $names;
    }

    private function expectedSerialReturnHolder(MaterialReturn $return, MaterialReturnItem $item): array
    {
        $type = (string) ($item->custodyType ?: $item->issueItem?->issue?->issueType ?: '');
        $holderId = (int) ($item->custodyHolderId ?: 0);
        if (!$holderId && $item->issueItemId) {
            $issue = $item->issueItem?->issue ?: \App\Models\MaterialIssueItem::query()->with('issue')->find($item->issueItemId)?->issue;
            if ($issue) {
                $type = (string) ($issue->issueType ?? $type);
                $key = ['vehicle'=>'vehicleId','employee'=>'employeeId','department'=>'departmentId','project'=>'projectId','flock'=>'flockId','sector'=>'sectorId'][$type] ?? null;
                $holderId = $key ? (int) ($issue->{$key} ?? 0) : 0;
            }
        }
        if ($type === 'user' || $type === 'custody') $type = 'employee';
        if ($type === 'sector' && !$holderId) $holderId = (int) $return->sectorId;
        return [$type, $holderId];
    }

    private function applyAcceptedReturnSerials(MaterialReturn $return, MaterialReturnItem $item, int $userId): void
    {
        $product = \App\Models\Product::query()->findOrFail($item->productId);
        if (!filter_var($product->hasSerialTracking ?? false, FILTER_VALIDATE_BOOLEAN)) return;
        $names = $this->selectedReturnSerials($item);

        $acceptedQty = (float) $item->acceptedQty;
        if ($acceptedQty <= 0) return; // rejected goods have not been returned into accepted stock
        if (!$names) {
            throw ValidationException::withMessages(['serialNo' => [
                "Return item {$item->id}: {$product->productName} is serial-tracked, so serial numbers are required."
            ]]);
        }
        if (abs($acceptedQty - count($names)) > 0.0001) {
            throw ValidationException::withMessages(['serialNo' => [
                "Return item {$item->id}: accepted quantity {$acceptedQty} must equal selected serial count ".count($names).". Split the line if some units were rejected."
            ]]);
        }
        [$holderType, $holderId] = $this->expectedSerialReturnHolder($return, $item);
        if (!$holderType || !$holderId) {
            throw ValidationException::withMessages(['serialNo'=>["Return item {$item->id} has no resolvable original holder."]]);
        }
        $issuedOnLine = $this->issueItemSerialNames($item->issueItemId);
        foreach ($names as $name) {
            if ($issuedOnLine !== null && !in_array(mb_strtolower($name), $issuedOnLine, true)) {
                throw ValidationException::withMessages(['serialNo'=>["Serial {$name} was not issued on the selected issue line."]]);
            }
            $serial = \App\Models\InventorySerial::query()
                ->where('companyId', $return->companyId)
                ->where('productId', $item->productId)
                ->whereRaw('LOWER("serial_no") = LOWER(?)', [$name])
                ->lockForUpdate()->first();
            if (!$serial) throw ValidationException::withMessages(['serialNo'=>["Serial {$name} was not found. Register its issue first."]]);
            $already = \App\Models\InventorySerialTransaction::query()
                ->where('serialId', $serial->id)->where('transactionType', \App\Models\InventorySerialTransaction::TYPE_RETURN)
                ->where('referenceType', \App\Models\InventorySerialTransaction::REFERENCE_MATERIAL_RETURN)
                ->where('referenceId', $return->id)->exists();
            if ($already) continue; // idempotent retry
            $matches = in_array((string) $serial->holderType, $holderType === 'employee' ? ['employee','user','custody'] : [$holderType], true)
                && (int) $serial->holderId === $holderId;
            if (!$matches || !in_array((string) $serial->status, ['issued','in_use'], true) || (int) $serial->sectorId !== (int) $return->sectorId) {
                throw ValidationException::withMessages(['serialNo'=>["Serial {$name} is not eligible for {$holderType} #{$holderId} in this sector."]]);
            }
            $damaged = $this->isDamagedCondition($item->condition);
            app(\App\Services\InventorySerialTransactionService::class)->apply(
                $serial,
                [
                    'status' => $damaged ? \App\Models\InventorySerial::STATUS_QUARANTINE : \App\Models\InventorySerial::STATUS_IN_STOCK,
                    'sectorId' => (int) $return->sectorId,
                    'holderType' => 'sector',
                    'holderId' => (int) $return->sectorId,
                    'custodyAssignmentId' => null,
                ],
                \App\Models\InventorySerialTransaction::TYPE_RETURN,
                \App\Models\InventorySerialTransaction::REFERENCE_MATERIAL_RETURN,
                (int) $return->id,
                ['remarks' => 'Accepted material return '.$return->returnNo.'; item '.$item->id],
                $userId
            );
        }
    }

    public function reject(MaterialReturn $return, string $reason): MaterialReturn
    {
        $this->ensureStatus($return, ['pending_inspection', 'inspected'], 'Only returns pending inspection or already inspected can be rejected.');
        $return->update(['status' => 'rejected', 'remarks' => $reason]);
        return $return;
    }

    public function complete(MaterialReturn $return): MaterialReturn
    {
        $this->ensureStatus($return, ['accepted', 'partially_accepted'], 'Only accepted returns can be completed.');
        $return->update(['status' => 'completed']);
        return $return;
    }

    public function cancel(MaterialReturn $return): MaterialReturn
    {
        $this->ensureStatus($return, ['draft', 'pending_inspection', 'inspected', 'rejected'], 'Returns cannot be cancelled after acceptance because stock reversal is not implemented.');
        $return->update(['status' => 'cancelled']);
        return $return;
    }

    public function restockAccepted(MaterialReturn $return, int $userId): void
    {
        foreach ($return->items as $item) {
            if ($item->acceptedQty > 0) {
                $sourceKey = sprintf('material_return:%d:item:%d:restock', $return->id, $item->id);

                if (!StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
                    $unitCost = $this->resolveRestockUnitCost($item);
                    $expiryDate = $this->resolveRestockExpiryDate($item);

                    try {
                        $this->stockService->addStock([
                            'productId'        => $item->productId,
                            'sectorId'         => $return->sectorId,
                            'companyId'        => $return->companyId,
                            'quantity'         => (float) $item->acceptedQty,
                            'uomId'            => $item->uomId,
                            'usage'            => 'issue',
                            'unitCost'         => $unitCost,
                            'batchNo'          => $item->batchNo,
                            'lotNo'            => $item->lotNo,
                            'serialNo'         => $item->serialNo ?? $item->issueItem?->serialNo,
                            'expiryDate'       => $expiryDate,
                            'stockCondition'   => $this->mapReturnCondition($item->condition),
                            'stockPool'        => $this->mapReturnPool($item->condition),
                            'status'           => $this->mapReturnPool($item->condition) === Stock::POOL_QUARANTINE ? 'quarantine' : 'available',
                            'referenceNo'      => $return->returnNo,
                            'sourceKey'        => $sourceKey,
                            'transactionType'  => $this->mapReturnPool($item->condition) === Stock::POOL_QUARANTINE ? 'quarantine_in' : 'return_in',
                            'documentType'     => MaterialReturn::class,
                            'documentId'       => $return->id,
                            'departmentId'     => $return->departmentId,
                            'transactionDate'  => $return->returnDate ?? now(),
                            'createdBy'        => $userId,
                            'lastMovementType' => 'material_return_restock',
                            'remarks'          => $return->returnReason,

                            // --- NEW METRIC AUDIT INJECTIONS HERE AS WELL ---
                            'returnTypeId'     => $return->returnTypeId,
                            'flockId'          => $return->flockId,
                            'vehicleId'        => $return->vehicleId,
                            'employeeId'       => $return->employeeId,
                            // ----------------------------------------------------
                        ]);
                    } catch (QueryException $exception) {
                        if ($exception->getCode() !== '23505') {
                            throw $exception;
                        }
                    }

                    // Mirror the same 'used' bucket drawdown as accept() above.
                    $reducedBaseQty = $this->reduceUsedStock($item, $return, (float) $item->acceptedQty);
                    $this->drainCustodyAssignmentsForItem($item, $return, $reducedBaseQty, $userId);
                }

                $item->update(['status' => 'restocked']);
            }

            if ($item->rejectedQty > 0) {
                $this->handleRejected($item);
            }
        }

        $this->createDraftQuarantineForDamagedLines($return, $userId);
    }

    private function resolveRestockUnitCost(MaterialReturnItem $item): float
    {
        $unitCost = (float) ($item->unitCost ?? 0);

        if ($unitCost > 0) {
            return $unitCost;
        }

        if ($item->relationLoaded('issueItem') && $item->issueItem !== null) {
            return (float) ($item->issueItem->unitCost ?? 0);
        }

        if ($item->issueItemId) {
            $issueItem = MaterialIssueItem::query()->find($item->issueItemId);

            return (float) ($issueItem?->unitCost ?? 0);
        }

        if ($item->relationLoaded('stock') && $item->stock !== null) {
            return (float) ($item->stock->unitCost ?? 0);
        }

        if ($item->stockId) {
            $stock = Stock::query()->find($item->stockId);

            return (float) ($stock?->unitCost ?? 0);
        }

        return 0.0;
    }

    private function resolveRestockExpiryDate(MaterialReturnItem $item): ?string
    {
        if ($item->relationLoaded('issueItem') && $item->issueItem !== null) {
            return $item->issueItem->stock?->expiryDate;
        }

        if ($item->issueItemId) {
            $issueItem = MaterialIssueItem::query()
                ->with('stock:id,expiryDate')
                ->find($item->issueItemId);

            return $issueItem?->stock?->expiryDate;
        }

        if ($item->relationLoaded('stock') && $item->stock !== null) {
            return $item->stock->expiryDate;
        }

        if ($item->stockId) {
            $stock = Stock::query()->find($item->stockId);

            return $stock?->expiryDate;
        }

        return null;
    }

    public function handleRejected(MaterialReturnItem $item): void
    {
        $item->update(['status' => 'rejected']);
    }

    public function updateIssueReturnedQty(MaterialReturn $return): void
    {
        if ($return->issueId) {
            foreach ($return->items as $item) {
                if ($item->issueItemId) {
                    DB::table('material_issue_items')
                        ->where('id', $item->issueItemId)
                        ->increment('returnedQty', $item->acceptedQty);
                }
            }
        }
    }

    /**
     * Re-applies the used-stock reduction and custody-assignment drain for a line
     * that was accepted while pointing at the wrong issue item. Used only by the
     * scm:repoint-return-item repair command. Returns the base qty reduced.
     */
    public function replayCustodyForItem(MaterialReturnItem $item, MaterialReturn $materialReturn, int $userId): float
    {
        $reducedBaseQty = $this->reduceUsedStock($item, $materialReturn, (float) $item->acceptedQty);
        $this->drainCustodyAssignmentsForItem($item, $materialReturn, $reducedBaseQty, $userId);

        return $reducedBaseQty;
    }

    public function getPendingInspection(): Collection
    {
        return MaterialReturn::where('status', 'pending_inspection')->get();
    }

    public function getReturnHistory(array $filters): Collection
    {
        return MaterialReturn::where($filters)->get();
    }

    private function ensureStatus(MaterialReturn $return, array $allowedStatuses, string $message): void
    {
        if (!in_array($return->status, $allowedStatuses, true)) {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }

    private function ensureHasItems(MaterialReturn $return): void
    {
        if (!$return->items()->exists()) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one return item before continuing.'],
            ]);
        }
    }

    private function prepareItemPayload(array $data): array
    {
        $acceptedQty = $data['acceptedQty'] ?? 0;
        $rejectedQty = $data['rejectedQty'] ?? 0;
        $returnedQty = (float) ($data['returnedQty'] ?? 0);
        $issueItem = null;
        $stock = null;

        if (!empty($data['issueItemId'])) {
            $issueItem = MaterialIssueItem::query()
                ->with('stock:id,unitCost,uomId,batchNo,lotNo,serialNo,expiryDate')
                ->find($data['issueItemId']);
        }

        if (!empty($data['stockId'])) {
            $stock = Stock::query()
                ->select('id', 'productId', 'quantity', 'availableQty', 'unitCost', 'uomId', 'batchNo', 'lotNo', 'serialNo', 'expiryDate', 'stockCondition', 'stockPool')
                ->find($data['stockId']);
        }

        $unitCostProvided = array_key_exists('unitCost', $data) && $data['unitCost'] !== null && $data['unitCost'] !== '';
        $resolvedUnitCost = $unitCostProvided
            ? (float) $data['unitCost']
            : ($issueItem !== null
                ? (is_numeric($issueItem->unitCost) ? (float) $issueItem->unitCost : (float) ($issueItem->stock?->unitCost ?? 0))
                : ($stock !== null
                    ? (float) ($stock->unitCost ?? 0)
                    : 0.0));
        $totalCostProvided = array_key_exists('totalCost', $data) && $data['totalCost'] !== null && $data['totalCost'] !== '';

        $data['acceptedQty'] = $acceptedQty === null || $acceptedQty === '' ? 0 : $acceptedQty;
        $data['rejectedQty'] = $rejectedQty === null || $rejectedQty === '' ? 0 : $rejectedQty;
        $data = app(UnitConversionService::class)->normalizeLineItem(
            $data,
            isset($data['productId']) ? (int) $data['productId'] : null,
            isset($data['companyId']) ? (int) $data['companyId'] : null,
            null,
            'issue'
        );
        $data['uomId'] = $data['uomId']
            ?? $issueItem?->uomId
            ?? $issueItem?->stock?->uomId
            ?? $stock?->uomId
            ?? null;
        // Remember which batch this stock was issued from, so the return can
        // be restocked back into that same batch instead of an unbatched row.
        $data['batchNo'] = $data['batchNo'] ?? $issueItem?->stock?->batchNo ?? $stock?->batchNo ?? null;
        $data['lotNo'] = $data['lotNo'] ?? $issueItem?->stock?->lotNo ?? $stock?->lotNo ?? null;
        $trackedReturnProduct = \App\Models\Product::query()->find((int) ($data['productId'] ?? 0));
        $tracking = filter_var($trackedReturnProduct?->hasSerialTracking ?? false, FILTER_VALIDATE_BOOLEAN);
        $data['serialNo'] = $tracking
            ? (array_key_exists('serialNo', $data) ? $data['serialNo'] : '')
            : ($data['serialNo'] ?? $issueItem?->serialNo ?? $issueItem?->stock?->serialNo ?? $stock?->serialNo ?? null);
        $data['unitCost'] = $resolvedUnitCost;
        $data['totalCost'] = $totalCostProvided ? (float) $data['totalCost'] : $returnedQty * $resolvedUnitCost;

        $this->validateLineQty($data, $issueItem, $stock);

        return $data;
    }

    private function validateLineQty(array $data, ?MaterialIssueItem $issueItem, ?Stock $stock): void
    {
        $returnedQty = (float) ($data['returnedQty'] ?? 0);

        // A direct custody line carries the exact in-custody stock row — the
        // physical stock quantity is the source of truth for how much can be
        // returned. When the line also names a custody type/holder, the cap is
        // further limited to the outstanding balance held under that custody.
        if ($stock !== null) {
            if ($stock->stockCondition !== Stock::CONDITION_USED || $stock->stockPool !== Stock::POOL_IN_CUSTODY) {
                throw new \InvalidArgumentException(
                    'The selected stock row is not custody-backed used stock.'
                );
            }

            $freeQty = (float) $stock->quantity;

            $custodyType = isset($data['custodyType']) && $data['custodyType'] !== ''
                ? (string) $data['custodyType']
                : null;
            $custodyHolderId = isset($data['custodyHolderId']) && is_numeric($data['custodyHolderId'])
                ? (int) $data['custodyHolderId']
                : null;

            if ($custodyType !== null) {
                $freeQty = min(
                    $freeQty,
                    $this->custodyBalanceForStock($stock, $custodyType, $custodyHolderId)
                );
            }

            if ($freeQty <= 0) {
                throw new \InvalidArgumentException('The selected in-custody stock row has no remaining returnable quantity.');
            }

            if ($returnedQty > $freeQty) {
                throw new \InvalidArgumentException(
                    'Returned quantity exceeds the remaining in-custody stock quantity.'
                );
            }
            return;
        }

        if ($issueItem !== null) {
            $returnable = (float) $issueItem->issuedQty - (float) ($issueItem->returnedQty ?? 0);
            if ($returnedQty > $returnable) {
                throw new \InvalidArgumentException(
                    'Returned quantity exceeds the remaining issuable quantity for the selected issue line.'
                );
            }
        }
    }

    /**
     * Outstanding assignment balance on a stock row for one custody type (and
     * holder, when given). Used as the return cap for custody-typed lines so
     * a sector return on a mixed-custody row cannot drain employee custody.
     */
    private function custodyBalanceForStock(Stock $stock, string $custodyType, ?int $custodyHolderId): float
    {
        return (float) StockCustodyAssignment::query()
            ->where('stockId', $stock->id)
            ->whereNull('deleted_at')
            ->whereIn('status', ['active', 'partially_returned'])
            ->where('custodyType', $custodyType)
            ->when($custodyHolderId !== null, fn ($q) => $this->scopeCustodyHolder($q, [$custodyType], $custodyHolderId, (int) $stock->companyId, ''))
            ->sum(DB::raw('"assignedQty" - COALESCE("returnedQty", 0)'));
    }

    /**
     * When material was issued, MaterialIssueService::deductStock() pulled the
     * quantity out of the sector's regular/available stock and parked it in a
     * separate Stock row for that product+sector with stockCondition = 'used'
     * (a running total of "how much of this product is currently out with
     * employees/vehicles/departments from this sector"). When some of that
     * quantity physically comes back via a return, that 'used' row needs to
     * shrink by the same base quantity — otherwise it only ever grows.
     *
     * This only affects that tracking row; it's independent of which pool the
     * returned quantity is restocked into (good vs. damaged/used) above.
     *
     * Returns the actual base quantity the stock row was reduced by.
     */
    private function reduceUsedStock(MaterialReturnItem $item, MaterialReturn $materialReturn, float $acceptedQty): float
    {
        if ($acceptedQty <= 0) {
            return 0.0;
        }

        $baseQty = $this->toBaseQuantity($item, $acceptedQty);

        if ($baseQty <= 0) {
            return 0.0;
        }

        $usedStock = $this->resolveUsedStockRowForItem($item, $materialReturn);

        if (!$usedStock) {
            // Nothing was ever tracked as 'used' for this product/sector
            // (e.g. legacy data, or the issue predates this tracking bucket).
            return 0.0;
        }

        // In-custody rows have availableQty = 0; the physical quantity is in `quantity`.
        $freeQty = ($usedStock->stockPool ?? null) === Stock::POOL_IN_CUSTODY
            ? (float) $usedStock->quantity
            : (float) ($usedStock->availableQty ?? 0);

        $reduceBy = min($baseQty, $freeQty);

        $this->decrementUsedStockRow($usedStock, $reduceBy, $item, $materialReturn);

        return $reduceBy;
    }

    /**
     * Resolve the used/in-custody (or legacy used/available) stock row that a
     * return line draws from. Order of preference:
     *   1. The exact stockId on the return line.
     *   2. The usedStockId on the linked issue item.
     *   3. A product/sector/batch/lot lookup in the used pool.
     */
    private function resolveUsedStockRowForItem(MaterialReturnItem $item, MaterialReturn $materialReturn): ?Stock
    {
        $usedStock = null;

        if (!empty($item->stockId)) {
            $usedStock = Stock::query()->whereKey($item->stockId)->first();
        }

        if (!$usedStock && $item->issueItem?->usedStockId) {
            $usedStock = Stock::query()->whereKey($item->issueItem->usedStockId)->first();
        }

        if (!$usedStock) {
            $usedStock = Stock::query()
                ->where('productId', $item->productId)
                ->where('sectorId', $materialReturn->sectorId)
                ->where('companyId', $materialReturn->companyId)
                ->where('stockCondition', Stock::CONDITION_USED)
                // In-custody rows hold entity-assigned quantities first; the
                // available used pool is the legacy fallback.
                ->whereIn('stockPool', [Stock::POOL_IN_CUSTODY, Stock::POOL_AVAILABLE])
                ->orderByRaw('CASE WHEN "stockPool" = ? THEN 0 ELSE 1 END', [Stock::POOL_IN_CUSTODY])
                ->where(function ($q) use ($item) {
                    if (!empty($item->batchNo)) {
                        $q->where('batchNo', $item->batchNo);
                    } else {
                        $q->whereNull('batchNo');
                    }

                    if (!empty($item->lotNo)) {
                        $q->where('lotNo', $item->lotNo);
                    } else {
                        $q->whereNull('lotNo');
                    }
                })
                ->first();
        }

        return $usedStock;
    }

    private function decrementUsedStockRow(Stock $usedStock, float $reduceBy, MaterialReturnItem $item, MaterialReturn $materialReturn): void
    {
        if ($reduceBy <= 0) {
            return;
        }

        DB::table('stocks')
            ->where('id', $usedStock->id)
            ->update([
                'quantity'         => DB::raw('GREATEST(COALESCE("quantity", 0) - ' . $reduceBy . ', 0)'),
                'availableQty'     => DB::raw('GREATEST(COALESCE("availableQty", 0) - ' . $reduceBy . ', 0)'),
                'lastMovementAt'   => now(),
                'lastMovementType' => 'material_return_used_reduced',
                'updated_at'       => now(),
            ]);

        // Journal the drawdown so the ledger reflects stock leaving the
        // issued/custodied row (custody_out for in-custody rows,
        // issue_reversal_out for sector-issue destination rows).
        app(StockLedgerService::class)->recordTransaction([
            'referenceNo'     => $materialReturn->returnNo,
            'sourceKey'       => sprintf('material_return:%d:item:%d:used_reduce', $materialReturn->id, $item->id),
            'transactionType' => ($usedStock->stockPool ?? null) === Stock::POOL_IN_CUSTODY ? 'custody_out' : 'issue_reversal_out',
            'productId'       => $usedStock->productId,
            'sectorId'        => $usedStock->sectorId,
            'companyId'       => $usedStock->companyId,
            'stockId'         => $usedStock->id,
            'stockPool'       => $usedStock->stockPool,
            'transactionDate' => $materialReturn->returnDate ?? now(),
            'inQty'           => 0,
            'outQty'          => $reduceBy,
            'unitCost'        => (float) ($usedStock->unitCost ?? 0),
            'batchNo'         => $usedStock->batchNo,
            'lotNo'           => $usedStock->lotNo,
            'serialNo'        => $usedStock->serialNo,
            'documentType'    => MaterialReturn::class,
            'documentId'      => $materialReturn->id,
            'createdBy'       => auth()->id() ?? $materialReturn->acceptedBy ?? $materialReturn->createdBy,
        ]);
    }

    /**
     * Reduce custody assignments on the resolved in-custody stock row by the
     * quantity that was actually accepted back into stock.
     *
     * Direct custody returns (stockId lines) previously skipped this step,
     * which left stock_custody_assignments over-stated after the physical
     * stock had already been drawn down. Every accepted line now drains the
     * matching assignments so the assignment balance always equals the
     * remaining in-custody stock.
     *
     * Drain order:
     *   1. If the line references an issue item, drain that issue's
     *      MaterialIssue-sourced assignments first.
     *   2. Remaining quantity drains other active assignments on the same
     *      stock row — preferring the line's custodyType (+custodyHolderId)
     *      when present, otherwise oldest-first.
     */
    private function drainCustodyAssignmentsForItem(
        MaterialReturnItem $item,
        MaterialReturn $materialReturn,
        float $baseQty,
        int $userId
    ): void {
        if ($baseQty <= 0) {
            return;
        }

        $usedStock = $this->resolveUsedStockRowForItem($item, $materialReturn);
        if (!$usedStock) {
            return;
        }

        $remaining = $baseQty;
        $drainedAssignmentIds = [];

        // 1. Issue-linked assignments first.
        if ($item->issueItemId && $item->issueItem?->issueId) {
            $remaining -= $this->drainAssignments(
                StockCustodyAssignment::query()
                    ->where('stockId', $usedStock->id)
                    ->where('productId', $item->productId)
                    ->where('sourceDocumentType', MaterialIssue::class)
                    ->where('sourceDocumentId', $item->issueItem->issueId)
                    ->whereIn('status', ['active', 'partially_returned'])
                    ->whereNull('deleted_at')
                    ->orderBy('id')
                    ->lockForUpdate(),
                $remaining,
                $materialReturn->sectorId,
                $userId,
                $drainedAssignmentIds
            );
        }

        if ($remaining <= 0.0001) {
            return;
        }

        // 2. Prefer the line's explicit custody scope, then fall back to any
        //    active assignment on the row so physical stock and custody stay
        //    in lockstep.
        $custodyType = $item->custodyType;
        $custodyHolderId = $item->custodyHolderId ? (int) $item->custodyHolderId : null;

        if ($custodyType) {
            $remaining -= $this->drainAssignments(
                StockCustodyAssignment::query()
                    ->where('stockId', $usedStock->id)
                    ->whereIn('status', ['active', 'partially_returned'])
                    ->whereNull('deleted_at')
                    ->where('custodyType', $custodyType)
                    ->when($custodyHolderId !== null, fn ($q) => $this->scopeCustodyHolder($q, [$custodyType], $custodyHolderId, (int) $materialReturn->companyId, ''))
                    ->whereNotIn('id', $drainedAssignmentIds)
                    ->orderBy('id')
                    ->lockForUpdate(),
                $remaining,
                $materialReturn->sectorId,
                $userId,
                $drainedAssignmentIds
            );
        }

        if ($remaining <= 0.0001) {
            return;
        }

        $this->drainAssignments(
            StockCustodyAssignment::query()
                ->where('stockId', $usedStock->id)
                ->whereIn('status', ['active', 'partially_returned'])
                ->whereNull('deleted_at')
                ->whereNotIn('id', $drainedAssignmentIds)
                ->orderBy('id')
                ->lockForUpdate(),
            $remaining,
            $materialReturn->sectorId,
            $userId,
            $drainedAssignmentIds
        );
    }

    /**
     * Drain up to $qty of outstanding balance from the given assignment query,
     * oldest-first. Returns the amount actually drained. Each drain goes
     * through CustodyService::returnQty() with skipStockCredit=true because
     * the stock row itself was already reduced by reduceUsedStock().
     */
    private function drainAssignments($query, float $qty, int $returnSectorId, int $userId, array &$drainedAssignmentIds): float
    {
        $drained = 0.0;

        foreach ($query->get() as $assignment) {
            if ($qty - $drained <= 0.0001) {
                break;
            }

            $balance = $assignment->balanceQty();
            if ($balance <= 0) {
                continue;
            }

            $take = min($balance, $qty - $drained);

            $this->custodyService->returnQty(
                $assignment,
                $take,
                $returnSectorId,
                $userId,
                skipStockCredit: true
            );

            $drainedAssignmentIds[] = $assignment->id;
            $drained += $take;
        }

        return $drained;
    }

    /**
     * Mirrors MaterialIssueService::toBaseQuantity() so returned operational
     * quantities are converted to base units the same way issued quantities were.
     */
    private function toBaseQuantity(MaterialReturnItem $item, float $operationalQty): float
    {
        if ($operationalQty <= 0) {
            return 0.0;
        }

        if ($item->uomId) {
            return (float) app(UnitConversionService::class)->operationalToBase(
                (int) $item->productId,
                (int) $item->uomId,
                $operationalQty,
                'issue'
            )['baseQuantity'];
        }

        $factor = (float) ($item->conversionFactor ?? 1);

        return round($operationalQty * $factor, 4);
    }

    //  return condition solved

    private function mapReturnCondition(?string $condition): string
    {
        // Two-condition model: every return restocks as `good`. The physical
        // disposition (damaged/expired/needs_repair) is carried by the target
        // pool via mapReturnPool(), not by the stock condition.
        return Stock::CONDITION_GOOD;
    }

    /**
     * `damaged` lines are parked in the QUARANTINE pool right away (they must never show up
     * as good stock) and are linked to a DRAFT quarantine entry - see
     * createDraftQuarantineForDamagedLines(). Every other condition restocks as good stock
     * in the AVAILABLE pool.
     */
    private function mapReturnPool(?string $condition): string
    {
        return $this->isDamagedCondition($condition)
            ? Stock::POOL_QUARANTINE
            : Stock::POOL_AVAILABLE;
    }

    /** Only `damaged` lines go to Quarantine; every other condition restocks as good stock. */
    private function isDamagedCondition(?string $condition): bool
    {
        return strtolower(trim((string) $condition)) === 'damaged';
    }

    /**
     * Creates ONE draft quarantine entry for every accepted damaged line of the return.
     * Idempotent: a return never gets a second draft.
     */
    private function createDraftQuarantineForDamagedLines(
        MaterialReturn $return,
        int $userId,
        ?int $originSectorId = null,
        ?int $recheckSectorId = null
    ): ?QuarantineEntry {
        $return->loadMissing('items');

        $damaged = $return->items->filter(
            fn ($item) => (float) $item->acceptedQty > 0 && $this->isDamagedCondition($item->condition)
        );

        if ($damaged->isEmpty()) {
            return null;
        }

        $alreadyCreated = QuarantineEntry::query()
            ->where('sourceType', MaterialReturn::class)
            ->where('sourceId', $return->id)
            ->exists();

        if ($alreadyCreated) {
            return null;
        }

        $originSectorId ??= (int) $return->sectorId;

        $lines = $damaged->map(function ($item) use ($return, $originSectorId) {
            // The quarantine-pool row addStock() just credited (same product / sector / batch / lot).
            $stock = Stock::query()
                ->where('companyId', $return->companyId)
                ->where('sectorId', $originSectorId)
                ->where('productId', $item->productId)
                ->where('stockPool', Stock::POOL_QUARANTINE)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('availableQty', '>', 0)
                ->when($item->batchNo, fn ($q) => $q->where('batchNo', $item->batchNo), fn ($q) => $q->whereNull('batchNo'))
                ->when($item->lotNo, fn ($q) => $q->where('lotNo', $item->lotNo), fn ($q) => $q->whereNull('lotNo'))
                ->orderByDesc('id')
                ->first();

            return [
                'productId'  => $item->productId,
                'stockId'    => $stock?->id,
                'quantity'   => (float) $item->acceptedQty,
                'uomId'      => $item->uomId,
                'unitCost'   => $this->resolveRestockUnitCost($item),
                'batchNo'    => $item->batchNo,
                'lotNo'      => $item->lotNo,
                'serialNo'   => $item->serialNo,
                'expiryDate' => $this->resolveRestockExpiryDate($item),
                'condition'  => $item->condition,
                'remarks'    => $item->inspectionRemarks ?: $item->remarks,
            ];
        })->values()->all();

        return app(QuarantineService::class)->create([
            'companyId'          => $return->companyId,
            'sectorId'           => $originSectorId,      // Origin sector
            'quarantineSectorId' => $recheckSectorId,     // Recheck sector
            'entryDate'          => now()->toDateString(),
            'source'             => 'stock_good',
            'sourceReference'    => $return->returnNo,
            'sourceType'         => MaterialReturn::class,
            'sourceId'           => $return->id,
            'reason'             => 'Damaged stock returned via ' . $return->returnNo,
            'description'        => 'Auto-created draft from accepted material return ' . $return->returnNo,
            'remarks'            => $return->returnReason,
            'createdBy'          => $userId,
            'items'              => $lines,
        ]);
    }
}