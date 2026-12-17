<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use App\Models\Product;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;


class InventorySerialIssueService
{
    /** Issue statuses before the stock is actually issued. Change to your real status names. */
    public const OPEN_ISSUE_STATUSES = ['draft', 'pending_approval', 'approved', 'partially_issued'];

    /** Max length of material_issue_items.serialNo. Set to null if that column is TEXT. */
    public const SERIAL_FIELD_MAX = 255;

    /** Submitted -> assigned serial mappings collected by register() calls on this instance. */
    private array $serialResolutions = [];

    public function __construct(
        private InventorySerialService $serials,
        private InventorySerialTransactionService $ledger,
        private SerialVersionResolver $resolver
    ) {
    }

    /**
     * Serial numbers that had to be renamed to a versioned variant while
     * registering a line: [['submitted' => 'SN-1', 'assigned' => 'SN-1_v2'], ...].
     * Consumes the list, so every batch is reported exactly once.
     *
     * @return array<int, array{submitted: string, assigned: string}>
     */
    public function takeResolutions(): array
    {
        $resolutions = $this->serialResolutions;
        $this->serialResolutions = [];

        return $resolutions;
    }

    /** In-stock serials a line can pick from (same sector, not named on another open issue line). */
    public function available(
        int $productId,
        int $sectorId,
        ?int $exceptItemId = null,
        ?string $search = null,
        int $limit = 500
    ): Collection {
        $reserved = $this->reservedNames($productId, $exceptItemId);

        return InventorySerial::query()
            ->where('companyId', $this->companyId($productId))
            ->where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->where('status', InventorySerial::STATUS_IN_STOCK)
            // Current stock must actually belong to the chosen source sector,
            // not just have a stale sectorId on an issued/held item.
            ->where(function ($q) use ($sectorId) {
                $q->where(function ($sector) use ($sectorId) {
                    $sector->where('holderType', 'sector')->where('holderId', $sectorId);
                })->orWhereNull('holderType');
            })
            ->when($reserved->isNotEmpty(), fn ($q) => $q->whereNotIn(DB::raw('LOWER("serial_no")'), $reserved->all()))
            ->when($search !== null && trim($search) !== '', fn ($q) => $q->where('serial_no', 'ilike', '%' . trim($search) . '%'))
            ->orderBy('id')
            ->limit($limit)
            ->get(['id', 'serial_no', 'batchId', 'sectorId', 'stockId']);
    }

    /**
     * Call when an issue line is created or updated, BEFORE the line is written.
     *
     * @param  array $line keys: productId, requestedQty, serialAuto (bool), serialNo (array|string)
     * @return string|null  value for material_issue_items.serialNo; null when the product is NOT
     *                      serial-tracked (do nothing for it). The blob holds the FINAL serial
     *                      names: a submitted serial that already exists in inventory_serials is
     *                      replaced by a versioned variant, and the mapping is collected for
     *                      takeResolutions().
     */
    public function register(array $line, int $issueId, int $sectorId, ?int $exceptItemId = null, ?int $userId = null): ?string
    {
        $productId = (int) ($line['productId'] ?? 0);
        $product   = Product::query()->find($productId, ['id', 'productName', 'hasSerialTracking']);

        if (!$product || !$product->hasSerialTracking) {
            return null;
        }

        $name  = $product->productName ?? "product #{$product->id}";
        $qty   = (float) ($line['requestedQty'] ?? 0);
        $units = (int) round($qty);

        if ($units <= 0) {
            return '';
        }

        if (abs($qty - $units) > 0.0001) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name} is serial-tracked, so the issue quantity must be a whole number.",
            ]);
        }

        // One registrar at a time per product, so two issues cannot take the same serial.
        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', ['serial-issue:' . $productId]);

        $companyId = $this->companyId($productId);
        $common = [
            'companyId' => $companyId,
            'productId' => $productId,
            'sectorId'  => $sectorId,
            'status'    => InventorySerial::STATUS_IN_STOCK,
        ];
        $transaction = [
            'transactionType' => InventorySerialTransaction::TYPE_ADJUSTMENT,
            'referenceType'   => InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE,
            'referenceId'     => $issueId,
            'remarks'         => 'Serial created for stock issue',
        ];

        // Explicit serial selection is mandatory; never silently generate serial numbers.
        if (filter_var($line['serialAuto'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            throw ValidationException::withMessages([
                'serialAuto' => 'Automatic serial assignment is disabled. Select in-stock serials or manually enter new unique serials.',
            ]);
        }

        // ---- Manual: typed serials ---------------------------------------------------------
        $serialNos = $this->parse($line['serialNo'] ?? null);

        if ($serialNos === []) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name} is serial-tracked: enter {$units} serial number(s) before saving the issue.",
            ]);
        }

        if (count($serialNos) !== $units) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name}: {$units} unit(s) requested but " . count($serialNos) . ' serial number(s) given. Enter exactly one per unit.',
            ]);
        }

        foreach ($serialNos as $serialNo) {
            if (mb_strlen($serialNo) > 128) {
                throw ValidationException::withMessages(['serialNo' => "{$name}: a serial number is longer than 128 characters."]);
            }
        }

        $lower = array_map('mb_strtolower', $serialNos);
        if (count(array_unique($lower)) !== count($lower)) {
            throw ValidationException::withMessages(['serialNo' => "{$name}: the same serial number is listed more than once."]);
        }

        // Serials this line already names (an unchanged re-save of an
        // existing line). They are kept as-is instead of being versioned
        // again — the same idempotency the custody assign flow applies to
        // a holder that already holds the serial.
        $ownSerials = [];
        if ($exceptItemId !== null) {
            $ownBlob = DB::table('material_issue_items')->where('id', $exceptItemId)->value('serialNo');
            $ownSerials = array_map('mb_strtolower', $this->parse($ownBlob));
        }

        $reserved = $this->reservedNames($productId, $exceptItemId)->flip();
        $problems = [];
        $toCreate = [];
        // The serialNo blob stores the FINAL names, so a submitted serial
        // that already exists is replaced by its versioned variant here.
        $finalSerialNos = [];

        foreach ($serialNos as $serialNo) {
            $existing = InventorySerial::withTrashed()
                ->where('companyId', $companyId)
                ->whereRaw('LOWER("serial_no") = LOWER(?)', [$serialNo])
                ->first();

            if ($existing) {
                // Existing serials are reusable ONLY when physically available
                // in this source sector and not reserved for a different issue.
                // Never create _v2/_v3 when a valid existing stock serial is selected.
                if ($existing->trashed()
                    || (int) $existing->productId !== $productId
                    || (int) $existing->sectorId !== $sectorId
                    || $existing->status !== InventorySerial::STATUS_IN_STOCK
                    || !(
                        ($existing->holderType === 'sector' && (int) $existing->holderId === $sectorId)
                        || $existing->holderType === null
                    )) {
                    throw ValidationException::withMessages([
                        'serialNo' => "{$name}: {$serialNo} is already registered but is not available in the source sector. Select a different in-stock serial; it will not be cloned.",
                    ]);
                }
                if ($reserved->has(mb_strtolower($serialNo))) {
                    throw ValidationException::withMessages([
                        'serialNo' => "{$name}: {$serialNo} is already reserved on another open issue.",
                    ]);
                }
                $finalSerialNos[] = $existing->serial_no;
                continue;
            }

            // Brand-new serial: created as-is, so it must not be named on
            // another open issue line of the same product.
            if ($reserved->has(mb_strtolower($serialNo))) {
                $problems[] = "{$serialNo} (already on another open issue)";
                continue;
            }

            $toCreate[]       = $serialNo;
            $finalSerialNos[] = $serialNo;
        }

        if ($problems !== []) {
            throw ValidationException::withMessages([
                'serialNo' => "{$name}: cannot use " . implode(', ', array_slice($problems, 0, 10)) . (count($problems) > 10 ? ' ...' : ''),
            ]);
        }

        if ($toCreate !== []) {
            $this->serials->createMany($common, $toCreate, $userId, false, $transaction);
        }

        return $this->fit(implode(', ', $finalSerialNos), $name);
    }

    /**
     * Call AFTER a line was saved/removed (and with $all = true when the issue is cancelled, rejected
     * or deleted). Deletes serials this issue created that no line names any more and that have no
     * other history, so the numbers can be used again.
     */
    public function discardUnused(int $issueId, bool $all = false): void
    {
        $createdIds = InventorySerialTransaction::query()
            ->where('referenceType', InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE)
            ->where('referenceId', $issueId)
            ->where('transactionType', InventorySerialTransaction::TYPE_ADJUSTMENT)
            ->pluck('serialId')
            ->unique();

        if ($createdIds->isEmpty()) {
            return;
        }

        $untouched = InventorySerial::query()
            ->whereIn('id', $createdIds)
            ->where('status', InventorySerial::STATUS_IN_STOCK)
            ->whereDoesntHave('transactions', function ($t) use ($issueId) {
                $t->where(function ($w) use ($issueId) {
                    $w->where('transactionType', '<>', InventorySerialTransaction::TYPE_ADJUSTMENT)
                      ->orWhere('referenceType', '<>', InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE)
                      ->orWhere('referenceId', '<>', $issueId);
                });
            })
            ->get(['id', 'serial_no']);

        if (!$all) {
            $named = DB::table('material_issue_items')
                ->where('issueId', $issueId)
                ->when(Schema::hasColumn('material_issue_items', 'deleted_at'), fn ($q) => $q->whereNull('deleted_at'))
                ->whereNotNull('serialNo')
                ->pluck('serialNo')
                ->flatMap(fn ($v) => $this->parse($v))
                ->map(fn ($s) => mb_strtolower($s))
                ->flip();

            $untouched = $untouched->reject(fn ($s) => $named->has(mb_strtolower($s->serial_no)));
        }

        if ($untouched->isEmpty()) {
            return;
        }

        InventorySerialTransaction::query()->whereIn('serialId', $untouched->pluck('id'))->delete();
        InventorySerial::withTrashed()->whereIn('id', $untouched->pluck('id'))->forceDelete();
    }

    /**
     * Every serial-tracked line must carry exactly one serial number per unit.
     * Call from submit() (requested qty) and approve() (approved qty, after trimToApproved()).
     * Lines created from a product request start without serials (draft), so this is the
     * gate that stops them moving forward until the serials are entered.
     */
    public function assertLinesHaveSerials(int $issueId, bool $useApproved = false): void
    {
        $items = DB::table('material_issue_items')
            ->where('issueId', $issueId)
            ->when(Schema::hasColumn('material_issue_items', 'deleted_at'), fn ($q) => $q->whereNull('deleted_at'))
            ->get(['id', 'productId', 'serialNo', 'requestedQty', 'approvedQty']);

        $tracked = Product::query()
            ->whereIn('id', $items->pluck('productId')->unique())
            ->where('hasSerialTracking', true)
            ->get(['id', 'productName'])
            ->keyBy('id');

        $problems = [];
        foreach ($items as $item) {
            $product = $tracked->get($item->productId);
            if (!$product) {
                continue;
            }

            $units = (int) round((float) ($useApproved ? $item->approvedQty : $item->requestedQty));
            if ($units <= 0) {
                continue;
            }

            $given = count($this->parse($item->serialNo));
            if ($given !== $units) {
                $name = $product->productName ?? "product #{$product->id}";
                $problems[] = "{$name}: {$units} serial number(s) required, {$given} given";
            }
        }

        if ($problems !== []) {
            throw ValidationException::withMessages([
                'serialNo' => 'Serial numbers are required for serial-tracked products. ' . implode('; ', $problems) . '.',
            ]);
        }
    }

    /**
     * A serial-tracked line must be issued in full, in one go (its serials are attached as a set).
     * Call inside issue() before deducting stock.
     */
    public function assertIssuedInFull(int $productId, float $approvedQty, float $alreadyIssued, float $quantity): void
    {
        if (!Product::query()->whereKey($productId)->value('hasSerialTracking')) {
            return;
        }

        if ($alreadyIssued > 0.0001 || abs($quantity - $approvedQty) > 0.0001) {
            throw ValidationException::withMessages([
                'issuedItems' => 'A serial-tracked line must be issued in full (approved quantity ' . $approvedQty . ') in one posting.',
            ]);
        }
    }

    /**
     * Call inside approve() for every line. If the approver lowers the quantity of a serial-tracked
     * line, the surplus serial numbers are dropped from the line (call discardUnused() afterwards
     * to delete the ones this issue had created).
     */
    public function trimToApproved(int $itemId, int $productId, float $approvedQty): void
    {
        if (!Product::query()->whereKey($productId)->value('hasSerialTracking')) {
            return;
        }

        $units = (int) round($approvedQty);
        if (abs($approvedQty - $units) > 0.0001) {
            throw ValidationException::withMessages([
                'approvedQtys' => 'The approved quantity must be a whole number for a serial-tracked product.',
            ]);
        }

        $current = DB::table('material_issue_items')->where('id', $itemId)->value('serialNo');
        $names   = $this->parse($current);

        if (count($names) > $units) {
            DB::table('material_issue_items')->where('id', $itemId)
                ->update(['serialNo' => implode(', ', array_slice($names, 0, $units)) ?: null]);
        }
    }

    /**
     * Issue step: the serials stored on the given serial-tracked lines become "issued", one ledger
     * row each. Call after the stock was deducted for those lines.
     *
     * @param int[] $itemIds  lines posted in this issue() call
     * @param array $ctx      issueNo, sectorId, holderType, holderId, issueDate
     */
    public function markIssued(int $issueId, array $ctx, array $itemIds, ?int $userId = null): void
    {
        if ($itemIds === []) {
            return;
        }

        $items = DB::table('material_issue_items')
            ->where('issueId', $issueId)
            ->whereIn('id', $itemIds)
            ->get(['id', 'productId', 'serialNo', 'approvedQty']);

        $tracked = Product::query()
            ->whereIn('id', $items->pluck('productId')->unique())
            ->where('hasSerialTracking', true)
            ->pluck('id')
            ->flip();

        $sectorId = (int) $ctx['sectorId'];
        $label    = $ctx['issueNo'] ?? "#{$issueId}";

        // Canonical rule: vehicle holderId is Transport EXTERNAL vehicle ID.
        // Never convert it to SCM-local vehicles.id.
        $holderType = $ctx['holderType'] ?? null;
        $holderId = $ctx['holderId'] ?? null;

        $issueHeader = DB::table('material_issues')
            ->where('id', $issueId)
            ->first(['companyId', 'issueType', 'vehicleId']);
        if (!$issueHeader) {
            throw ValidationException::withMessages(['issueId' => 'Material issue not found.']);
        }

        if ($issueHeader->issueType === 'vehicle') {
            $externalId = (int) $issueHeader->vehicleId;
            if ($externalId <= 0) {
                throw ValidationException::withMessages([
                    'vehicleId' => 'Material issue has no external Transport vehicle ID.',
                ]);
            }

                        // Sector company is the source of truth. A vehicle mirrored under
            // another company must never block the issue: create the mirror
            // for this company if missing, and carry on even if that fails
            // (custody holderId is the EXTERNAL id either way).
            $mapped = DB::table('vehicles')
                ->where('companyId', (int) $issueHeader->companyId)
                ->where('externalTransportId', $externalId)
                ->exists();
            if (!$mapped) {
                try {
                    $ensure = app(\App\Services\Integration\TransportVehicleEnsureService::class);
                    $ensure->ensure(
                        (int) $issueHeader->companyId,
                        $ensure->resolveTransportPayload($externalId),
                        $sectorId
                    );
                } catch (\Throwable $e) {
                    \Log::warning('Vehicle mirror could not be created for material issue', [
                        'issueId' => $issueId,
                        'externalId' => $externalId,
                        'companyId' => $issueHeader->companyId,
                        'error' => $e->getMessage(),
                    ]);
                }
            }

            $holderType = 'vehicle';
            $holderId = $externalId;
        }

        foreach ($items as $item) {
            if (!$tracked->has($item->productId)) {
                continue;
            }

            $names = $this->parse($item->serialNo);
            $units = (int) round((float) $item->approvedQty);

            if ($names === [] || count($names) !== $units) {
                throw ValidationException::withMessages([
                    'serialNo' => "A serial-tracked line needs exactly {$units} serial number(s) but has " . count($names) . '.',
                ]);
            }

            $companyId = $this->companyId((int) $item->productId);

            foreach ($names as $serialNo) {
                $serial = InventorySerial::withTrashed()
                    ->where('companyId', $companyId)
                    ->whereRaw('LOWER("serial_no") = LOWER(?)', [$serialNo])
                    ->lockForUpdate()
                    ->first();

                if (!$serial) {
                    throw ValidationException::withMessages(['serialNo' => "Serial {$serialNo} no longer exists."]);
                }

                if ($problem = $this->existingProblem($serial, (int) $item->productId, $sectorId)) {
                    throw ValidationException::withMessages(['serialNo' => "Serial {$serialNo}: {$problem}."]);
                }

                $this->ledger->apply(
                    $serial,
                    [
                        'status'     => InventorySerial::STATUS_ISSUED,
                        // Needs holderType and holderId in the Arr::only list inside apply().
                        'holderType' => $holderType,
                        'holderId'   => $holderId,
                    ],
                    InventorySerialTransaction::TYPE_ISSUE,
                    InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE,
                    $issueId,
                    [
                        'transactionDate' => $ctx['issueDate'] ?? now(),
                        'remarks' => "Issued on {$label}",
                        'fromHolderType' => $serial->holderType,
                        'fromHolderId' => $serial->holderId,
                        'toHolderType' => $holderType,
                        'toHolderId' => $holderId,
                    ],
                    $userId
                );
            }
        }
    }

    /** Reverse an issued document: its serials go back in stock in the issuing sector. */
    public function markReversed(int $issueId, int $sectorId, ?string $reason = null, ?int $userId = null): void
    {
        $serialIds = InventorySerialTransaction::query()
            ->where('referenceType', InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE)
            ->where('referenceId', $issueId)
            ->where('transactionType', InventorySerialTransaction::TYPE_ISSUE)
            ->pluck('serialId')
            ->unique();

        $serials = InventorySerial::query()
            ->whereIn('id', $serialIds)
            ->where('status', InventorySerial::STATUS_ISSUED)
            ->lockForUpdate()
            ->get();

        foreach ($serials as $serial) {
            $this->ledger->apply(
                $serial,
                ['status' => InventorySerial::STATUS_IN_STOCK, 'holderType' => 'sector', 'holderId' => $sectorId],
                InventorySerialTransaction::TYPE_RETURN,
                InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE,
                $issueId,
                ['remarks' => 'Issue reversed' . ($reason ? ": {$reason}" : '')],
                $userId
            );
        }
    }

    // ----------------------------------------------------------------- helpers

    /** Why an EXISTING serial cannot be issued from this sector, or null when it can. */
    private function existingProblem(InventorySerial $serial, int $productId, int $sectorId): ?string
    {
        if ($serial->trashed()) {
            return 'exists in a deleted record';
        }
        if ((int) $serial->productId !== $productId) {
            return 'belongs to another product';
        }
        if ((int) $serial->sectorId !== $sectorId) {
            return 'is not in the issuing sector';
        }
        if ($serial->status !== InventorySerial::STATUS_IN_STOCK) {
            return "status is {$serial->status}";
        }

        return null;
    }

    /** Lower-cased serial numbers named on lines of issues that have not been issued yet. */
    private function reservedNames(int $productId, ?int $exceptItemId = null): Collection
    {
        return DB::table('material_issue_items as it')
            ->join('material_issues as i', 'i.id', '=', 'it.issueId')
            ->whereIn('i.status', self::OPEN_ISSUE_STATUSES)
            ->where('it.productId', $productId)
            ->whereNotNull('it.serialNo')
            ->where('it.serialNo', '<>', '')
            ->when($exceptItemId, fn ($q) => $q->where('it.id', '<>', $exceptItemId))
            ->when(Schema::hasColumn('material_issue_items', 'deleted_at'), fn ($q) => $q->whereNull('it.deleted_at'))
            ->pluck('it.serialNo')
            ->flatMap(fn ($value) => $this->parse($value))
            ->map(fn ($serialNo) => mb_strtolower($serialNo))
            ->unique()
            ->values();
    }

    private function companyId(int $productId): int
    {
        $companyId = $this->serials->resolveCompanyId(null, $productId);

        if (!$companyId) {
            throw ValidationException::withMessages([
                'serialNo' => 'Could not work out which company these serial numbers belong to.',
            ]);
        }

        return $companyId;
    }

    private function fit(string $value, string $productName): string
    {
        if (self::SERIAL_FIELD_MAX !== null && mb_strlen($value) > self::SERIAL_FIELD_MAX) {
            throw ValidationException::withMessages([
                'serialNo' => "{$productName}: too many serial numbers for one line (max " . self::SERIAL_FIELD_MAX . ' characters in total). Split it into two lines.',
            ]);
        }

        return $value;
    }

    private function parse(mixed $input): array
    {
        $raw = is_array($input) ? $input : preg_split('/[\r\n,;]+/', (string) $input);

        return array_values(array_filter(
            array_map(fn ($serial) => trim((string) $serial), $raw ?: []),
            fn ($serial) => $serial !== ''
        ));
    }

    /** Serials that were issued on one issue line, whatever they are called now. */
    public function issuedOnItem(int $itemId): Collection
    {
        $item = DB::table('material_issue_items')->where('id', $itemId)
            ->first(['id', 'issueId', 'productId', 'serialNo']);
        if (!$item) return collect();

        $lines = DB::table('material_issue_items')
            ->where('issueId', $item->issueId)->where('productId', $item->productId)
            ->when(Schema::hasColumn('material_issue_items', 'deleted_at'), fn ($q) => $q->whereNull('deleted_at'))
            ->count();

        // One line of this product on the issue: the ledger is exact (it stores ids).
        if ($lines === 1) {
            $ids = InventorySerialTransaction::query()
                ->where('referenceType', InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE)
                ->where('referenceId', $item->issueId)
                ->where('transactionType', InventorySerialTransaction::TYPE_ISSUE)
                ->pluck('serialId')->unique();
            if ($ids->isNotEmpty()) {
                return InventorySerial::query()->where('productId', $item->productId)->whereIn('id', $ids)->get();
            }
        }

        // Several lines of the same product: only the names on the line tell them apart.
        $names = array_map('mb_strtolower', $this->parse($item->serialNo));
        if ($names === []) return collect();
        return InventorySerial::query()->where('productId', $item->productId)
            ->whereIn(DB::raw('LOWER("serial_no")'), $names)->get();
    }
}