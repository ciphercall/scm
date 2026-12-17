<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;

class InventorySerialTransactionService
{
    /**
     * Append one serial transaction row.
     *
     * Keeps your EXISTING transaction-table columns.
     * referenceId is the MAIN/header document id.
     * There is NO referenceItemId.
     */
    public function record(
        InventorySerial $serial,
        string $type,
        string $referenceType,
        int $referenceId,
        array $extra = [],
        ?int $userId = null
    ): InventorySerialTransaction {
        return InventorySerialTransaction::create([
            'companyId' => $serial->companyId,
            'serialId' => $serial->id,
            'productId' => $serial->productId,

            'transactionType' => $type,

            'referenceType' => $referenceType,
            'referenceId' => $referenceId,

            'fromSectorId' => $extra['fromSectorId'] ?? null,
            'toSectorId' => $extra['toSectorId'] ?? null,

            'fromStockId' => $extra['fromStockId'] ?? null,
            'toStockId' => $extra['toStockId'] ?? null,

            'fromHolderType' => $extra['fromHolderType'] ?? null,
            'fromHolderId' => $extra['fromHolderId'] ?? null,
            'toHolderType' => $extra['toHolderType'] ?? null,
            'toHolderId' => $extra['toHolderId'] ?? null,

            'transactionDate' =>
                $extra['transactionDate'] ?? now(),

            'status' => $extra['status'] ?? 'completed',
            'remarks' => $extra['remarks'] ?? null,

            'created_by' => $userId,
            'approved_by' => $extra['approved_by'] ?? null,
            'approved_at' => $extra['approved_at'] ?? null,
        ]);
    }



/**
 * Server-paged transaction ledger for the Inventory Serial Transactions page.
 * Returns ['items' => Collection, 'meta' => [...], 'summary' => [...]].
 */

public function list(array $filters = [], ?array $sectorIds = null): LengthAwarePaginator
{
    $perPage = max(1, min((int) ($filters['per_page'] ?? 15), 200));
    $page = max(1, (int) ($filters['page'] ?? 1));

   $paginator = $this->filteredQuery($filters, $sectorIds)
        ->orderByDesc('transactionDate')
        ->orderByDesc('id')
        ->paginate($perPage, ['*'], 'page', $page);

    $rows = $paginator->getCollection();
    $this->attachDisplayFields($rows);
    $this->attachSerialProductFields($rows);

    return $paginator;
}

public function summary(array $filters = [], ?array $sectorIds = null): array
{
    $query = $this->filteredQuery($filters, $sectorIds);

    return [
        'totalTransactions' => (clone $query)->count(),
        'serialCount' => (clone $query)->distinct()->count('serialId'),
        'productCount' => (clone $query)->distinct()->count('productId'),
        'referenceCount' => (int) (clone $query)
            ->selectRaw('COUNT(DISTINCT ("referenceType" || \':\' || "referenceId")) as c')
            ->value('c'),
        'latestTransactionDate' => (clone $query)->max('transactionDate'),
    ];
}

private function filteredQuery(array $f, ?array $sectorIds = null)
{
    $q = InventorySerialTransaction::query();

    if ($sectorIds !== null) {
        $q->where(fn ($w) => $w
            ->whereIn('fromSectorId', $sectorIds)
            ->orWhereIn('toSectorId', $sectorIds)
            ->orWhere(fn ($n) => $n->whereNull('fromSectorId')->whereNull('toSectorId')));
    }


    if (!empty($f['vehicleId'])) {
    $vid = (int) $f['vehicleId'];
    $txTable = $q->getModel()->getTable();

    $q->where(function ($w) use ($vid, $txTable) {
        $w->where(fn ($n) => $n
                ->where('fromHolderType', 'vehicle')
                ->where('fromHolderId', $vid))
          ->orWhere(fn ($n) => $n
                ->where('toHolderType', 'vehicle')
                ->where('toHolderId', $vid))
          // Historical issues with no holder stored: vehicle lives on the issue header
          ->orWhere(fn ($n) => $n
                ->where('transactionType', InventorySerialTransaction::TYPE_ISSUE)
                ->where('referenceType', InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE)
                ->whereNull('toHolderType')
                ->whereNull('toHolderId')
                ->whereExists(fn ($e) => $e->select(DB::raw(1))
                    ->from('material_issues')
                    ->whereColumn('material_issues.id', "$txTable.referenceId")
                    ->whereColumn('material_issues.companyId', "$txTable.companyId")
                    ->where('material_issues.vehicleId', $vid)));
    });
}

    if (!empty($f['productId'])) {
        $q->where('productId', $f['productId']);
    }

    if (!empty($f['sectorId'])) {
        $sid = $f['sectorId'];
        $q->where(fn ($w) => $w->where('fromSectorId', $sid)->orWhere('toSectorId', $sid));
    }

    if (!empty($f['transactionType'])) {
        $q->where('transactionType', $f['transactionType']);
    }

    if (!empty($f['referenceType'])) {
        $q->where('referenceType', $f['referenceType']);
    }

    if (!empty($f['referenceId'])) {
        $q->where('referenceId', $f['referenceId']);
    }

    if (!empty($f['startDate'])) {
        $q->whereDate('transactionDate', '>=', $f['startDate']);
    }

    if (!empty($f['endDate'])) {
        $q->whereDate('transactionDate', '<=', $f['endDate']);
    }

    if (!empty($f['serial'])) {
        $needle = '%' . trim($f['serial']) . '%';

        $q->whereIn(
            'serialId',
            InventorySerial::withTrashed()
                ->select('id')
                ->where(fn ($w) => $w
                    ->where('serial_no', 'ilike', $needle)
                    ->orWhere('barcode_no', 'ilike', $needle))
        );
    }

    if (!empty($f['search'])) {
        $needle = '%' . trim($f['search']) . '%';
        $q->where(fn ($w) => $w
            ->where('remarks', 'ILIKE', $needle)
            ->orWhereRaw('CAST("referenceId" AS TEXT) ILIKE ?', [$needle])
            ->orWhere('referenceType', 'ILIKE', $needle));
    }

    return $q;
}

/** Adds serial_no, barcode_no and product_name, which the page columns read. */
private function attachSerialProductFields(Collection $rows): void
{
    if ($rows->isEmpty()) {
        return;
    }

    $serials = InventorySerial::withTrashed()
        ->whereIn('id', $rows->pluck('serialId')->unique())
        ->get(['id', 'serial_no', 'barcode_no'])
        ->keyBy('id');

    $products = app(InventorySerialService::class)
        ->lookupNames('products', $rows->pluck('productId'));

    foreach ($rows as $row) {
        $serial = $serials[$row->serialId] ?? null;

        $row->setAttribute('serial_no', $serial?->serial_no);
        $row->setAttribute('barcode_no', $serial?->barcode_no);
        $row->setAttribute('product_name', $products[$row->productId] ?? null);
    }
}

    /**
     * Change current serial state and append transaction atomically.
     *
     * Your simplified master has:
     * status, sectorId, stockId
     */
    public function apply(
        InventorySerial $serial,
        array $state,
        string $type,
        string $referenceType,
        int $referenceId,
        array $extra = [],
        ?int $userId = null
    ): InventorySerial {
        return DB::transaction(function () use (
            $serial,
            $state,
            $type,
            $referenceType,
            $referenceId,
            $extra,
            $userId
        ) {
            $extra['fromSectorId'] =
                $extra['fromSectorId']
                ?? $serial->sectorId;

            $extra['fromStockId'] =
                $extra['fromStockId']
                ?? $serial->stockId;

            // Preserve the previous external vehicle holder in the movement ledger.
            $oldHolderType = $serial->holderType;
            $oldHolderId = $serial->holderId;
            if (!array_key_exists('fromHolderType', $extra)) $extra['fromHolderType'] = $oldHolderType;
            if (!array_key_exists('fromHolderId', $extra)) $extra['fromHolderId'] = $oldHolderId;

            $serial->fill(
                Arr::only($state, [
                    'status',
                    'sectorId',
                    'stockId',
                    'holderType',
                    'holderId',
                    'custodyAssignmentId',
                ])
            );

            if (!array_key_exists('toHolderType', $extra)) $extra['toHolderType'] = $serial->holderType;
            if (!array_key_exists('toHolderId', $extra)) $extra['toHolderId'] = $serial->holderId;

            $serial->updated_by = $userId;
            $serial->save();

            $extra['toSectorId'] =
                $extra['toSectorId']
                ?? $serial->sectorId;

            $extra['toStockId'] =
                $extra['toStockId']
                ?? $serial->stockId;

            $this->record(
                $serial,
                $type,
                $referenceType,
                $referenceId,
                $extra,
                $userId
            );

            return $serial->fresh();
        });
    }

    public function history(int $serialId): Collection
    {
        $rows = InventorySerialTransaction::query()
            ->where('serialId', $serialId)
            ->orderByDesc('transactionDate')
            ->orderByDesc('id')
            ->get();

        $this->attachDisplayFields($rows);

        return $rows;
    }

    /**
     * referenceType => [table, number column] for EVERY reference type, so the Reference column shows
     * the document number (QC-..., MI-..., receive invoice no, transfer no, return no) for all
     * transaction types. Receive/issue/transfer/return come from InventorySerialSourceService::SOURCES
     * (the same tables assign() uses); QC is added here. The model's own
     * REFERENCE_NUMBER_COLUMNS entries win. Manual entries have no document, so they stay empty.
     */
    private function referenceNumberMap(): array
    {
        $map = [
            InventorySerialTransaction::REFERENCE_QC => ['qc_inspections', 'inspectionNo'],
            InventorySerialTransaction::REFERENCE_QUARANTINE => [app(\App\Models\QuarantineEntry::class)->getTable(), 'entryNo'],
        ];

        foreach (InventorySerialSourceService::SOURCES as $source) {
            $map[$source['referenceType']] = [$source['table'], $source['numberColumn']];
        }

        return InventorySerialTransaction::REFERENCE_NUMBER_COLUMNS + $map;
    }

    private function attachDisplayFields(
        Collection $rows
    ): void {
        if ($rows->isEmpty()) {
            return;
        }

        $serialService = app(InventorySerialService::class);

        $sectors = $serialService->lookupNames(
            'sectors',
            $rows
                ->pluck('fromSectorId')
                ->merge($rows->pluck('toSectorId'))
        );

        $holderNames = $this->holderNames($rows);

        // Missing holder fields on historical material issues are display-only
        // inferred from material_issues.vehicleId (EXTERNAL Transport ID).
        $issueRows = $rows->filter(fn ($row) =>
            $row->transactionType === InventorySerialTransaction::TYPE_ISSUE &&
            $row->referenceType === InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE
        );
        $issues = $issueRows->isEmpty() ? collect() : DB::table('material_issues')
            ->whereIn('id', $issueRows->pluck('referenceId')->unique())
            ->get(['id', 'companyId', 'vehicleId'])
            ->keyBy('id');
        $vehiclePairs = [];
        foreach ($issueRows as $row) {
            $issue = $issues->get($row->referenceId);
            if ($issue && $issue->vehicleId && (int) $issue->companyId === (int) $row->companyId) {
                $vehiclePairs[] = ['companyId' => $row->companyId, 'externalId' => $issue->vehicleId];
            }
        }
        $externalVehicleNames = $serialService->externalVehicleNames($vehiclePairs);

        $numbers = [];
        $referenceMap = $this->referenceNumberMap();

        foreach (
            $rows->groupBy('referenceType')
            as $type => $group
        ) {
            [$table, $column] = $referenceMap[$type] ?? [null, null];

            if (
                $table &&
                $column &&
                Schema::hasTable($table) &&
                Schema::hasColumn($table, $column)
            ) {
                $numbers[$type] = DB::table($table)
                    ->whereIn(
                        'id',
                        $group
                            ->pluck('referenceId')
                            ->unique()
                    )
                    ->pluck($column, 'id')
                    ->all();
            }
        }

        foreach ($rows as $row) {
            $row->setAttribute(
                'from_sector_name',
                $sectors[$row->fromSectorId] ?? null
            );

            $row->setAttribute(
                'to_sector_name',
                $sectors[$row->toSectorId] ?? null
            );

            $row->setAttribute(
                'from_holder_name',
                ($row->fromHolderType === 'vehicle'
                    ? ($holderNames['vehicle'][$row->companyId . ':' . $row->fromHolderId] ?? null)
                    : ($holderNames[$row->fromHolderType][$row->fromHolderId] ?? null))
            );

            $row->setAttribute(
                'to_holder_name',
                ($row->toHolderType === 'vehicle'
                    ? ($holderNames['vehicle'][$row->companyId . ':' . $row->toHolderId] ?? null)
                    : ($holderNames[$row->toHolderType][$row->toHolderId] ?? null))
            );

            $row->setAttribute(
                'reference_no',
                $numbers[$row->referenceType][$row->referenceId]
                    ?? null
            );

            if ($row->transactionType === InventorySerialTransaction::TYPE_ISSUE &&
                $row->referenceType === InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE &&
                !$row->toHolderType && !$row->toHolderId) {
                $issue = $issues->get($row->referenceId);
                $key = $row->companyId . ':' . ($issue?->vehicleId ?? '');
                if ($issue && isset($externalVehicleNames[$key])) {
                    $row->setAttribute('to_holder_name', $externalVehicleNames[$key]);
                    $row->setAttribute('display_to_holder_type', 'vehicle');
                    $row->setAttribute('display_to_holder_id', (int) $issue->vehicleId);
                    $row->setAttribute('holder_inferred_from_issue', true);
                }
            }

        }
    }

    /** @return array<string, array<int,string>> holderType => [id => name] */
    private function holderNames(Collection $rows): array
    {
        $names = [];
        $serialService = app(InventorySerialService::class);
        foreach ($rows->pluck('fromHolderType')->merge($rows->pluck('toHolderType'))->filter()->unique() as $type) {
            $ids = $rows->where('fromHolderType', $type)->pluck('fromHolderId')
                ->merge($rows->where('toHolderType', $type)->pluck('toHolderId'));
            if ($type === 'vehicle') {
                $pairs = [];
                foreach ($rows as $row) {
                    if ($row->fromHolderType === 'vehicle' && $row->fromHolderId) {
                        $pairs[] = ['companyId' => $row->companyId, 'externalId' => $row->fromHolderId];
                    }
                    if ($row->toHolderType === 'vehicle' && $row->toHolderId) {
                        $pairs[] = ['companyId' => $row->companyId, 'externalId' => $row->toHolderId];
                    }
                }
                $names['vehicle'] = $serialService->externalVehicleNames($pairs);
                continue;
            }
            $normalized = InventorySerial::HOLDER_TYPE_ALIASES[$type] ?? $type;
            $table = InventorySerial::HOLDER_TABLES[$normalized] ?? null;
            if ($table) {
                $names[$type] = $serialService->lookupNames($table, $ids);
            }
        }
        return $names;
    }

}