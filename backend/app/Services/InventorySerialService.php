<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class InventorySerialService
{
    /**
     * Name column per table. Anything not listed here is auto-detected from NAME_COLUMN_CANDIDATES.
     * Set a table here if the wrong column gets picked, e.g. 'employees' => 'fullName'.
     */
    private const NAME_COLUMN_OVERRIDES = [
        // 'products' => 'nameEn',
    ];

    private const NAME_COLUMN_CANDIDATES = [
        'nameEn', 'name', 'productName', 'product_name', 'fullName', 'employeeName', 'title', 'code',
        'flockName', 'vehicleNo', 'projectName',
    ];

    /** Marker for tables whose display name is first_name + last_name (employees). */
    private const PERSON_NAME_EXPRESSION = '{{person_name}}';

    private array $nameColumnCache = [];

    /**
     * @param array      $filters   query-string filters
     * @param array|null $sectorIds accessible sector ids; null = unrestricted
     */
    public function list(array $filters = [], ?array $sectorIds = null)
    {
        $q = $this->filteredQuery($filters, $sectorIds)->orderByDesc('id');

        if (!empty($filters['per_page'])) {
            $page = $q->paginate((int) $filters['per_page']);
            $this->attachNames($page->getCollection());
            return $page;
        }

        $rows = $q->get();
        $this->attachNames($rows);

        return $rows;
    }

    /**
     * Counters for the serial index page, honouring the same filters as list().
     *
     * @param array      $filters   query-string filters
     * @param array|null $sectorIds accessible sector ids; null = unrestricted
     */
    public function summary(array $filters = [], ?array $sectorIds = null): array
    {
        $base = $this->filteredQuery($filters, $sectorIds);

        return [
            'total' => (clone $base)->count(),
            'inStock' => (clone $base)->where('status', InventorySerial::STATUS_IN_STOCK)->count(),
            'withEntities' => (clone $base)
                ->whereIn('status', [InventorySerial::STATUS_ISSUED, InventorySerial::STATUS_IN_USE])
                ->count(),
            'warrantyExpiring30d' => (clone $base)
                ->whereNotNull('expiry_date')
                ->whereBetween('expiry_date', [now()->toDateString(), now()->addDays(30)->toDateString()])
                ->count(),
        ];
    }

    private function filteredQuery(array $filters, ?array $sectorIds = null)
    {
        $q = InventorySerial::query();

        if ($sectorIds !== null) {
            $q->where(function ($w) use ($sectorIds) {
                $w->whereIn('sectorId', $sectorIds)->orWhereNull('sectorId');
            });
        }

        if (!empty($filters['search'])) {
            $term = '%' . trim($filters['search']) . '%';
            $q->where(function ($w) use ($term) {
                $w->where('serial_no', 'ilike', $term)->orWhere('barcode_no', 'ilike', $term);
            });
        }

        foreach (['productId', 'sectorId', 'status', 'holderType', 'holderId', 'stockId', 'vendorId', 'batchId'] as $col) {
            if (isset($filters[$col]) && $filters[$col] !== '') {
                $q->where($col, $filters[$col]);
            }
        }

        // Serials that were part of a given document, e.g. referenceType=qc&referenceId=690
        if (!empty($filters['referenceType']) && !empty($filters['referenceId'])) {
            $q->whereHas('transactions', function ($t) use ($filters) {
                $t->where('referenceType', $filters['referenceType'])->where('referenceId', $filters['referenceId']);
            });
        }

        if (!empty($filters['expiring_within_days'])) {
            $q->warrantyExpiringWithin((int) $filters['expiring_within_days']);
        }

        return $q;
    }

    public function find(int $id): InventorySerial
    {
        $serial = InventorySerial::findOrFail($id);
        $this->attachNames([$serial]);

        return $serial;
    }

    /** Manual entry from the serial screen. The ledger gets an 'adjustment' row so the history starts here. */
    public function create(array $data, ?int $userId = null): InventorySerial
    {
        return DB::transaction(function () use ($data, $userId) {
            $data['companyId']  = $this->requireCompanyId($data);
            $data = $this->resolveExpiry($data);
            $data = $this->resolveHolder($data);
            $data['isSoftGen']  = (bool) ($data['isSoftGen'] ?? false);
            $data['status']     = $data['status'] ?? InventorySerial::STATUS_IN_STOCK;
            $data['created_by'] = $userId;
            $data['updated_by'] = $userId;
            if (blank($data['serial_no'] ?? null)) {
                $data['serial_no'] = $this->nextSerialNumbers($data['companyId'])[0];
                $data['isSoftGen'] = true;
            }
            $serial = InventorySerial::create($data);

            $this->ledger()->record(
                $serial,
                InventorySerialTransaction::TYPE_ADJUSTMENT,
                InventorySerialTransaction::REFERENCE_MANUAL,
                $serial->id,
                ['toSectorId' => $serial->sectorId, 'toStockId' => $serial->stockId, 'remarks' => 'Added manually'],
                $userId
            );

            $fresh = $serial->fresh();
            $this->attachNames([$fresh]);

            return $fresh;
        });
    }

    /**
     * Manual bulk entry from the serial screen: one row per serial number, sharing
     * product / sector / warranty metadata. Each serial gets its own adjustment
     * ledger row (referenceId = its own id), exactly like create() does.
     *
     * @param  array      $data      shared columns (companyId, productId, sectorId, ...)
     * @param  string[]   $serialNos one row per serial number (already deduped)
     * @param  array      $barcodes  optional barcode per serial, aligned by index
     * @return InventorySerial[]
     */
    public function createManyManual(array $data, array $serialNos, array $barcodes = [], ?int $userId = null): array
    {
        return DB::transaction(function () use ($data, $serialNos, $barcodes, $userId) {
            $common = $data;
            unset(
                $common['serial_no'],
                $common['serial_numbers'],
                $common['barcode_no'],
                $common['barcodes']
            );

            $common['companyId']  = $this->requireCompanyId($common);
            $common               = $this->resolveExpiry($common);
            $common               = $this->resolveHolder($common);
            $common['isSoftGen']  = (bool) ($common['isSoftGen'] ?? false);
            $common['status']     = $common['status'] ?? InventorySerial::STATUS_IN_STOCK;
            $common['created_by'] = $userId;
            $common['updated_by'] = $userId;

            $created = [];
            foreach (array_values($serialNos) as $index => $serialNo) {
                $row = $common + ['serial_no' => $serialNo];

                $barcode = $barcodes[$index] ?? null;
                if (is_string($barcode) && trim($barcode) !== '') {
                    $row['barcode_no'] = trim($barcode);
                }

                $serial = InventorySerial::create($row);

                $this->ledger()->record(
                    $serial,
                    InventorySerialTransaction::TYPE_ADJUSTMENT,
                    InventorySerialTransaction::REFERENCE_MANUAL,
                    $serial->id,
                    ['toSectorId' => $serial->sectorId, 'toStockId' => $serial->stockId, 'remarks' => 'Added manually'],
                    $userId
                );

                $created[] = $serial->fresh();
            }

            $this->attachNames($created);

            return $created;
        });
    }

    /**
     * Registers several serial numbers that share the same product, sector, batch and so on, and (when
     * $transaction is given) logs one ledger row per serial. Call inside a transaction; serial numbers
     * must already be validated as unique.
     *
     * @param  array      $common      shared columns (companyId, productId, sectorId, vendorId, batchId, ...)
     * @param  string[]   $serialNos   one row is created per serial number
     * @param  array|null $transaction transactionType, referenceType, referenceId, referenceItemId?, remarks?
     * @return InventorySerial[]
     */
    public function createMany(array $common, array $serialNos, ?int $userId = null, bool $isSoftGen = false, ?array $transaction = null): array
    {
        $common['companyId']  = $this->requireCompanyId($common);
        $common = $this->resolveHolder($common);
        $common['isSoftGen']  = $isSoftGen;
        $common['status']     = $common['status'] ?? InventorySerial::STATUS_IN_STOCK;
        $common['created_by'] = $userId;
        $common['updated_by'] = $userId;

        $created = [];
        foreach ($serialNos as $serialNo) {
            $serial = InventorySerial::create($common + ['serial_no' => $serialNo]);

            if ($transaction) {
                $this->ledger()->record(
                    $serial,
                    $transaction['transactionType'],
                    $transaction['referenceType'],
                    (int) $transaction['referenceId'],
                    [
                        'referenceItemId' => $transaction['referenceItemId'] ?? null,
                        'toSectorId'      => $serial->sectorId,
                        'toStockId'       => $serial->stockId,
                        'remarks'         => $transaction['remarks'] ?? null,
                    ],
                    $userId
                );
            }

            $created[] = $serial;
        }

        return $created;
    }

    /** Edit from the serial screen. Changes to status, sector, stock or holder are written to the ledger. */
  public function update(int $id, array $data, ?int $userId = null): InventorySerial
    {
        return DB::transaction(function () use ($id, $data, $userId) {
            $serial = InventorySerial::lockForUpdate()->findOrFail($id);

            $data = $this->resolveExpiry($data, $serial);
            $data = $this->resolveHolder($data, $serial);
            $data['updated_by'] = $userId;

            $tracked = ['serial_no', 'status', 'sectorId', 'stockId', 'holderType', 'holderId'];
            $before  = $serial->only($tracked);

            $serial->update($data);

            $changes = [];
            foreach ($tracked as $field) {
                $old = (string) ($before[$field] ?? '');
                $new = (string) ($serial->{$field} ?? '');
                if ($old !== $new) {
                    $changes[] = "{$field}: " . ($old === '' ? '-' : $old) . ' -> ' . ($new === '' ? '-' : $new);
                }
            }

            // Keep issue-line text in step with a rename (the return picker no longer depends on it,
            // but the issue screens display it).
            $oldName = (string) ($before['serial_no'] ?? '');
            if ($oldName !== '' && $oldName !== (string) $serial->serial_no) {
                $this->renameOnIssueLines($serial, $oldName);
            }

            if ($changes !== []) {
                $this->ledger()->record(
                    $serial,
                    InventorySerialTransaction::TYPE_ADJUSTMENT,
                    InventorySerialTransaction::REFERENCE_MANUAL,
                    $serial->id,
                    [
                        'fromSectorId' => $before['sectorId'] ?? null,
                        'toSectorId'   => $serial->sectorId,
                        'fromStockId'  => $before['stockId'] ?? null,
                        'toStockId'    => $serial->stockId,
                        'remarks'      => 'Edited manually: ' . implode('; ', $changes),
                    ],
                    $userId
                );
            }

            $fresh = $serial->fresh();
            $this->attachNames([$fresh]);
            return $fresh;
        });
    }

    private function renameOnIssueLines(InventorySerial $serial, string $oldName): void
    {
        DB::table('material_issue_items')
            ->where('productId', $serial->productId)
            ->where('serialNo', 'ilike', '%' . $oldName . '%')
            ->get(['id', 'serialNo'])
            ->each(function ($row) use ($oldName, $serial) {
                $names = array_map(
                    fn ($n) => strcasecmp(trim($n), $oldName) === 0 ? $serial->serial_no : trim($n),
                    preg_split('/[\r\n,;]+/', (string) $row->serialNo)
                );
                DB::table('material_issue_items')->where('id', $row->id)
                    ->update(['serialNo' => implode(', ', array_filter($names))]);
            });
    }

    public function delete(int $id): void
    {
        $serial = InventorySerial::findOrFail($id);

        if (!in_array($serial->status, [InventorySerial::STATUS_IN_STOCK, InventorySerial::STATUS_RETURNED], true)) {
            throw ValidationException::withMessages([
                'status' => "Cannot delete a serial that is currently '{$serial->status}'.",
            ]);
        }

        $serial->delete(); // soft delete: the ledger rows stay
    }

    /**
     * Dropdown data for the frontend: products, sectors, and the record lists that holderId can
     * point to for each holder type (departments, employees, projects, vehicles, assets).
     */
    public function options(?array $sectorIds = null): array
    {
        // in options(), replace the generic loop body for vehicles
foreach (InventorySerial::HOLDER_TABLES as $type => $table) {
        if ($type === 'sector') continue;

        if ($type === 'vehicle') {
            $holders[$type] = DB::table('vehicles')
                ->whereNotNull('externalTransportId')
                ->whereNull('deleted_at') // drop if vehicles has no soft deletes
                ->orderBy('vehicleNo')
                ->get(['externalTransportId as id', 'vehicleNo as name'])
                ->map(fn ($r) => ['id' => (int) $r->id, 'name' => $r->name])
                ->all();
            continue;
        }

        $holders[$type] = $this->listNames($table);
    }

        return [
            'products'      => $this->listNames('products'),
            'sectors'       => $this->listNames('sectors', $sectorIds),
            'holderTargets' => $holders,
        ];
    }

    /**
 * Returns the next $count serial numbers: SN-{YY}{000001}.
 * Call this inside the same DB transaction that inserts the serials.
 */
public function nextSerialNumbers(int $companyId, int $count = 1): array
{
    $yy = now()->format('y');

    // One generator at a time per company+year; released when the transaction ends.
    DB::select('select pg_advisory_xact_lock(?, ?)', [$companyId, (int) $yy]);

    $last = InventorySerial::withTrashed()
        ->where('companyId', $companyId)
        ->whereRaw('"serial_no" ~ ?', ['^SN-' . $yy . '[0-9]{6}$'])
        ->max('serial_no');

    $seq = $last ? (int) substr($last, 5) : 0;   // "SN-26" is 5 chars

    $out = [];
    for ($i = 1; $i <= $count; $i++) {
        $out[] = sprintf('SN-%s%06d', $yy, $seq + $i);
    }

    return $out;
}

    /**
     * Sets product_name, sector_name and holder_name on each serial using a handful of batched queries
     * (no N+1). These are display-only attributes: don't call save() on these models afterwards.
     */
    /**
     * Resolve External Transport vehicle IDs to vehicle numbers.
     * A serial's vehicle holderId is ALWAYS vehicles.externalTransportId,
     * never vehicles.id. Scope by company to avoid cross-company collisions.
     * Conflicting duplicate vehicle numbers are intentionally not guessed.
     * @param iterable<array{companyId:int, externalId:int}> $pairs
     * @return array<string,string> keyed by "companyId:externalTransportId"
     */
    public function externalVehicleNames(iterable $pairs): array
    {
        $pairs = collect($pairs)->filter(fn ($p) =>
            !empty($p['companyId']) && !empty($p['externalId'])
        );
        $resolved = [];
        foreach ($pairs->groupBy(fn ($p) => (int) $p['companyId']) as $companyId => $group) {
            $ids = $group->pluck('externalId')->map(fn ($id) => (int) $id)->unique();
            $rows = DB::table('vehicles')
                ->where('companyId', (int) $companyId)
                ->whereIn('externalTransportId', $ids)
                ->get(['externalTransportId', 'vehicleNo']);
            foreach ($rows->groupBy('externalTransportId') as $externalId => $matches) {
                $names = $matches->pluck('vehicleNo')
                    ->map(fn ($n) => trim((string) $n))
                    ->filter()
                    ->unique(fn ($n) => mb_strtolower($n))
                    ->values();
                if ($names->count() === 1 && $matches->every(fn ($v) => trim((string) $v->vehicleNo) !== '')) {
                    $resolved[(int) $companyId . ':' . (int) $externalId] = $names->first();
                }
            }
        }
        return $resolved;
    }

    public function attachNames(iterable $serials): void
    {
        $serials = collect($serials);
        if ($serials->isEmpty()) {
            return;
        }

        $products = $this->namesFor('products', $serials->pluck('productId'));
        $sectors = $this->namesFor('sectors', $serials->pluck('sectorId'));
        $holderNames = [];
        foreach ($serials->groupBy('holderType') as $type => $group) {
            if ($type === 'vehicle') {
                continue; // vehicle IDs are external, not vehicles.id
            }
            $table = InventorySerial::HOLDER_TABLES[$type] ?? null;
            if ($table) {
                $holderNames[$type] = $this->namesFor($table, $group->pluck('holderId'));
            }
        }

        // Latest quarantine entry is a historical event, not a current holder ID.
        $quarantined = $serials->filter(fn ($s) => $s->status === InventorySerial::STATUS_QUARANTINE);
        $origins = collect();
        if ($quarantined->isNotEmpty()) {
            $origins = InventorySerialTransaction::query()
                ->whereIn('serialId', $quarantined->pluck('id'))
                ->where('transactionType', InventorySerialTransaction::TYPE_QUARANTINE_IN)
                ->where('referenceType', InventorySerialTransaction::REFERENCE_QUARANTINE)
                ->orderByDesc('id')
                ->get(['serialId','referenceId','fromHolderType','fromHolderId','companyId'])
                ->unique('serialId')
                ->keyBy('serialId');
        }

        $vehiclePairs = [];
        foreach ($serials as $serial) {
            if ($serial->holderType === 'vehicle' && $serial->holderId) {
                $vehiclePairs[] = ['companyId' => $serial->companyId, 'externalId' => $serial->holderId];
            }
            $origin = $origins->get($serial->id);
            if ($origin && $origin->fromHolderType === 'vehicle' && $origin->fromHolderId) {
                $vehiclePairs[] = ['companyId' => $serial->companyId, 'externalId' => $origin->fromHolderId];
            }
        }
        $vehicleNames = $this->externalVehicleNames($vehiclePairs);
        $quarantineNumbers = $origins->isEmpty() ? [] : DB::table('quarantine_entries')
            ->whereIn('id', $origins->pluck('referenceId')->unique())
            ->pluck('entryNo', 'id')->all();

        foreach ($serials as $serial) {
            $serial->setAttribute('product_name', $products[$serial->productId] ?? null);
            $serial->setAttribute('sector_name', $sectors[$serial->sectorId] ?? null);
            $holderName = null;
            if ($serial->holderType === 'vehicle') {
                $holderName = $vehicleNames[$serial->companyId . ':' . $serial->holderId] ?? null;
            } elseif ($serial->holderType) {
                $holderName = $holderNames[$serial->holderType][$serial->holderId] ?? null;
            }
            $origin = $origins->get($serial->id);
            $previousName = null;
            if ($origin) {
                if ($origin->fromHolderType === 'vehicle') {
                    $previousName = $vehicleNames[$serial->companyId . ':' . $origin->fromHolderId] ?? null;
                } elseif ($origin->fromHolderType) {
                    $previousName = $holderNames[$origin->fromHolderType][$origin->fromHolderId] ?? null;
                }
            }
            $quarantineNo = $origin ? ($quarantineNumbers[$origin->referenceId] ?? null) : null;
            // Holder and quarantine workflow state are separate: do not replace
            // the actual vehicle name with a quarantine document reference.
            // For legacy records without a current holder, expose the former
            // holder ONLY as historical context (never assert current custody).
            $serial->setAttribute('holder_name', $holderName);
            $serial->setAttribute('holder_unknown', $serial->status === InventorySerial::STATUS_QUARANTINE && !$serial->holderType);
            $serial->setAttribute('holder_external_id', $serial->holderType === 'vehicle' ? $serial->holderId : null);
            $serial->setAttribute('previous_holder_name', $previousName);
            $serial->setAttribute('previous_holder_type', $origin?->fromHolderType);
            $serial->setAttribute('current_quarantine_no', $quarantineNo);
            $serial->setAttribute('holder_mapping_mismatch', false);
            $serial->setAttribute('holder_mapping_ambiguous', false);
            $serial->setAttribute('resolved_scm_vehicle_id', null);
        }
    }

    /**
     * Company a serial belongs to: the one given, else the signed-in user's, else the product's.
     * Serial numbers are unique per company, so this must be known before saving.
     */
    public function resolveCompanyId($companyId = null, $productId = null, $user = null): ?int
    {
        if (!empty($companyId)) {
            return (int) $companyId;
        }

        $user ??= auth()->user();
        $fromUser = $user ? ($user->getAttributes()['companyId'] ?? null) : null;
        if (!empty($fromUser)) {
            return (int) $fromUser;
        }

        if ($productId && Schema::hasColumn('products', 'companyId')) {
            $fromProduct = DB::table('products')->where('id', $productId)->value('companyId');
            if (!empty($fromProduct)) {
                return (int) $fromProduct;
            }
        }

        return null;
    }

    /** @return array<int,string> id => name, for any table with a name-like column */
    public function lookupNames(string $table, $ids): array
    {
        return $this->namesFor($table, $ids);
    }

    // ----------------------------------------------------------------- helpers

    private function ledger(): InventorySerialTransactionService
    {
        return app(InventorySerialTransactionService::class);
    }

    private function requireCompanyId(array $data): int
    {
        $companyId = $this->resolveCompanyId($data['companyId'] ?? null, $data['productId'] ?? null);

        if (!$companyId) {
            throw ValidationException::withMessages([
                'companyId' => 'Could not work out which company this serial number belongs to.',
            ]);
        }

        return $companyId;
    }

    private function nameColumn(string $table): ?string
    {
        if (array_key_exists($table, $this->nameColumnCache)) {
            return $this->nameColumnCache[$table];
        }

        if (isset(self::NAME_COLUMN_OVERRIDES[$table])) {
            return $this->nameColumnCache[$table] = self::NAME_COLUMN_OVERRIDES[$table];
        }

        if (!Schema::hasTable($table)) {
            return $this->nameColumnCache[$table] = null;
        }

        $columns = Schema::getColumnListing($table);
        $lower   = array_map('strtolower', $columns);

        foreach (self::NAME_COLUMN_CANDIDATES as $candidate) {
            $i = array_search(strtolower($candidate), $lower, true);
            if ($i !== false) {
                return $this->nameColumnCache[$table] = $columns[$i];
            }
        }

        // People tables (employees) have no single display-name column.
        if (in_array('first_name', $lower, true) && in_array('last_name', $lower, true)) {
            return $this->nameColumnCache[$table] = self::PERSON_NAME_EXPRESSION;
        }

        return $this->nameColumnCache[$table] = null;
    }

    /** @return array<int,string> id => name */
    private function namesFor(string $table, $ids): array
    {
        $ids = collect($ids)->filter()->unique()->values();
        $col = $this->nameColumn($table);

        if ($ids->isEmpty() || !$col) {
            return [];
        }

        if ($col === self::PERSON_NAME_EXPRESSION) {
            return DB::table($table)
                ->whereIn('id', $ids)
                ->selectRaw("id, NULLIF(CONCAT_WS(' ', first_name, last_name), '') as name")
                ->pluck('name', 'id')
                ->all();
        }

        return DB::table($table)->whereIn('id', $ids)->pluck($col, 'id')->all();
    }

    /** @return array<int,array{id:int,name:string}> */
    private function listNames(string $table, ?array $ids = null): array
    {
        $col = $this->nameColumn($table);
        if (!$col) {
            return [];
        }

        $q = DB::table($table);

        if ($col === self::PERSON_NAME_EXPRESSION) {
            $q->selectRaw("id, NULLIF(CONCAT_WS(' ', first_name, last_name), '') as name");
        } else {
            $q->select(['id', "{$col} as name"]);
        }

        $q->orderBy('name');

        if (Schema::hasColumn($table, 'deleted_at')) {
            $q->whereNull('deleted_at');
        }
        if ($ids !== null) {
            $q->whereIn('id', $ids);
        }

        return $q->get()->map(fn ($r) => ['id' => $r->id, 'name' => $r->name ?? "#{$r->id}"])->all();
    }

    /**
     * holderId is the holder-type-wise id. A new serial held by a 'sector' with no holder chosen
     * falls back to the serial's own sector.
     */
    private function resolveHolder(array $data, ?InventorySerial $existing = null): array
    {
        if (!$existing && empty($data['holderType'])) {
            $data['holderType'] = 'sector';
        }

        $type    = $data['holderType'] ?? $existing?->holderType ?? 'sector';
        $current = array_key_exists('holderId', $data) ? $data['holderId'] : $existing?->holderId;

        if (empty($current) && $type === 'sector') {
            $sectorId = $data['sectorId'] ?? $existing?->sectorId;
            if ($sectorId) {
                $data['holderId'] = $sectorId;
            }
        }

        if ($type === 'vehicle' && !empty($current)) {
            $companyId = $data['companyId'] ?? $existing?->companyId;
            $exists = DB::table('vehicles')
                ->where('companyId', $companyId)
                ->where('externalTransportId', (int) $current)
                ->exists();
            if (!$exists) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'holderId' => ['Selected vehicle is not a valid external transport vehicle.'],
                ]);
            }
        }

        return $data;
    }

    /**
     * Derive expiry_date from activation_date + warranty_months when the caller
     * didn't send one explicitly and either input changed.
     */
    private function resolveExpiry(array $data, ?InventorySerial $existing = null): array
    {
        $touched = array_key_exists('activation_date', $data) || array_key_exists('warranty_months', $data);

        if (!empty($data['expiry_date']) || (!$touched && $existing)) {
            return $data;
        }

        $activation = $data['activation_date'] ?? $existing?->activation_date;
        $months     = $data['warranty_months'] ?? $existing?->warranty_months;

        if ($activation && $months) {
            $data['expiry_date'] = Carbon::parse($activation)->addMonthsNoOverflow((int) $months)->toDateString();
        }

        return $data;
    }
}
