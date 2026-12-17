<?php

namespace App\Services\Integration;

use App\Models\MaterialIssue;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\Unit;
use App\Models\User;
use App\Services\MaterialIssueService;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

/**
 * Public integration flows for vehicle stock issues.
 *
 * - sectorProductStock(): sector resolved by synced sectorCode when supplied,
 *   otherwise by NAME (ids differ across systems), plus product resolved by
 *   NAME, returning the issuable good + available quantity.
 * - issueToVehicle(): creates a fully-issued Vehicle-Wise material issue
 *   (create → auto-FIFO line → submit → approve → issue → complete) using
 *   the same service calls the SCM UI makes. Vehicle/driver/mechanic names
 *   are resolved against the live Transport API, matching how the UI stores
 *   them: material_issues.vehicleId = transport vehicle id, driverId and
 *   mechanicId = transport employeeId (HRM id).
 *
 * See docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md.
 */
class VehicleStockIssueService
{
    public function __construct(
        private readonly MaterialIssueService $issueService,
        private readonly TransportVehicleClient $transportClient,
        private readonly TransportVehicleEnsureService $vehicleEnsure,
    ) {
    }

    /**
     * GET /api/v2/integration/transport/sector-stock
     *
     * `$sectorCode` is the synced HRM/Transport sector code and, when supplied,
     * is authoritative; `$sectorName` remains supported for older callers.
     *
     * @return array<string, mixed>
     */
    public function sectorProductStock(string $sectorName, string $productName, ?int $sectorCode = null): array
    {
        $sector = $sectorCode !== null ? $this->findSectorByCode($sectorCode) : null;
        if (! $sector) {
            $sector = $this->findSectorByName($sectorName);
        }
        if (! $sector) {
            $label = trim($sectorName) !== '' ? $sectorName : (string) $sectorCode;
            abort(404, "Sector '{$label}' was not found.");
        }

        $products = $this->findProductsByName($productName);
        if ($products->isEmpty()) {
            abort(404, "Product '{$productName}' was not found.");
        }

        $productIds = $products->pluck('id')->all();

        $row = Stock::query()
            ->where('sectorId', $sector->id)
            ->whereIn('productId', $productIds)
            ->selectRaw(
                'COALESCE(SUM(CASE WHEN "stockPool" = ? AND "stockCondition" = ? AND (status IS NULL OR status <> ?) THEN "availableQty" ELSE 0 END), 0) AS available_qty, ' .
                'COALESCE(SUM(quantity), 0) AS total_qty, ' .
                'COALESCE(SUM(CASE WHEN "stockPool" = ? THEN quantity ELSE 0 END), 0) AS in_custody_qty, ' .
                'COALESCE(SUM(CASE WHEN "stockPool" = ? THEN quantity ELSE 0 END), 0) AS quarantine_qty',
                [Stock::POOL_AVAILABLE, Stock::CONDITION_GOOD, 'quarantine', Stock::POOL_IN_CUSTODY, Stock::POOL_QUARANTINE]
            )
            ->first();

        $primary = $products->first();
        $unit = $primary->unitId ? Unit::query()->find($primary->unitId) : null;
        if (! $unit) {
            $stockUomId = Stock::query()
                ->where('sectorId', $sector->id)
                ->whereIn('productId', $productIds)
                ->whereNotNull('uomId')
                ->value('uomId');
            $unit = $stockUomId ? Unit::query()->find($stockUomId) : null;
        }

        return [
            'sector' => [
                'id' => (int) $sector->id,
                'sectorCode' => $sector->sectorCode !== null ? (int) $sector->sectorCode : null,
                'name' => $sector->name,
                'storeType' => $sector->storeType,
            ],
            'product' => [
                'id' => (int) $primary->id,
                'productName' => $primary->productName,
                'sku' => $primary->productId,
                'matchedProductIds' => array_map('intval', $productIds),
            ],
            'unit' => $unit ? ['id' => (int) $unit->id, 'name' => $unit->name] : null,
            // Issuable stock: good condition, available pool, non-quarantine.
            'availableQty' => (float) ($row->available_qty ?? 0),
            'totalQty' => (float) ($row->total_qty ?? 0),
            'inCustodyQty' => (float) ($row->in_custody_qty ?? 0),
            'quarantineQty' => (float) ($row->quarantine_qty ?? 0),
        ];
    }

    /**
     * POST /api/v2/integration/transport/vehicle-stock-issue
     *
     * @param  array<string, mixed>  $data  validated StoreVehicleStockIssueRequest payload
     */
    public function issueToVehicle(array $data): array
    {
        // Issuing sector: the synced sectorCode (top-level field or a key inside
        // the sector object) is authoritative when supplied, because local sector
        // ids differ across systems. Otherwise honor a caller-provided sector
        // (name / id / object), falling back to the configured default when
        // omitted. Strict resolution (404) so fuel is never issued from an
        // unknown/wrong sector — an unknown sectorCode is logged and then falls
        // through to the legacy name/id chain so older callers keep working.
        $sectorInput = $data['sector'] ?? $data['sectorName'] ?? $data['sectorId'] ?? null;
        $sectorCode = $data['sectorCode'] ?? null;
        if (is_array($sectorInput)) {
            $sectorCode ??= $sectorInput['sectorCode'] ?? $sectorInput['code'] ?? null;
            $sectorInput = $sectorInput['name'] ?? $sectorInput['sectorName']
                ?? $sectorInput['id'] ?? $sectorInput['sectorId'] ?? null;
        }

        $sector = $this->findSectorByCode($sectorCode);

        if (! $sector) {
            if ($sectorInput === null || trim((string) $sectorInput) === '') {
                $sectorInput = (string) config('services.integration.diesel_sector', 'Diesel Store');
            }
            $sector = $this->findSectorByName((string) $sectorInput);
            if (! $sector) {
                abort(404, "Sector '{$sectorInput}' was not found.");
            }
        }

        // Product: honor a caller-provided product (name / id / object) when it
        // resolves to an SCM product; otherwise fall back to the configured
        // default so external callers sending their own labels (e.g. "Diesel
        // Fuel") don't break the flow — the issue still uses Diesel.
        $productInput = $data['product'] ?? $data['productName'] ?? $data['productId'] ?? null;
        if (is_array($productInput)) {
            $productInput = $productInput['name'] ?? $productInput['productName']
                ?? $productInput['id'] ?? $productInput['productId'] ?? null;
        }
        $product = null;
        if ($productInput !== null && trim((string) $productInput) !== '') {
            $product = $this->resolveIntegrationProduct($productInput);
        }
        if (! $product) {
            $product = $this->findProductsByName((string) config('services.integration.diesel_product', 'Diesel'))->first();
        }
        if (! $product) {
            abort(404, "Product '" . config('services.integration.diesel_product') . "' was not found.");
        }

        $userId = $this->resolveIntegrationUserId();
        $issueDate = $this->parseIssueDate($data['issueDate'] ?? null);

        // Vehicle/driver/mechanic names resolve against the live Transport API
        // (same source the SCM UI dropdowns use).
        $vehicle = $this->resolveVehicle((string) $data['vehicleName'], (int) $sector->companyId);

        $driverRows = null;
        if (! empty($data['driverName']) || ! empty($data['mechanicName'])) {
            $driverRows = $this->transportClient->getDriverList();
        }
        $driver = $this->resolveTransportEmployee($data['driverName'] ?? null, 'driverName', 'Driver', $driverRows);
        $mechanic = $this->resolveTransportEmployee($data['mechanicName'] ?? null, 'mechanicName', 'Mechanic', $driverRows);

        $externalRef = isset($data['externalReference']) && trim((string) $data['externalReference']) !== ''
            ? trim((string) $data['externalReference'])
            : null;
        if ($externalRef !== null) {
            $this->throwIfDuplicateReference($externalRef);
        }

        try {
            $issue = DB::transaction(function () use ($data, $sector, $product, $userId, $issueDate, $vehicle, $driver, $mechanic, $externalRef) {
                $issue = $this->issueService->create([
                    'sectorId' => $sector->id,
                    'issueDate' => $issueDate->toDateString(),
                    'issueType' => 'vehicle',
                    'issueTypeId' => $vehicle['transportId'],
                    'driverId' => $driver['employeeId'] ?? null,
                    'mechanicId' => $mechanic['employeeId'] ?? null,
                    'oddoMeter' => isset($data['odometer']) ? (int) $data['odometer'] : null,
                    'problemType' => null,
                    'requestIds' => null,
                    'quarantineEntryIds' => null,
                    'remarks' => $data['remarks'] ?? null,
                    'externalRef' => $externalRef,
                    'requestedBy' => $userId,
                    'createdBy' => $userId,
                    'destinationCondition' => null,
                ]);

                // Auto-FIFO split across good+available batches — same call the
                // UI's auto-fifo line path makes.
                $this->issueService->addItemAutoFifo($issue, [
                    'productId' => (int) $product->id,
                    'requestedQty' => (float) $data['quantity'],
                    'stockCondition' => Stock::CONDITION_GOOD,
                ]);

                $this->issueService->submit($issue);
                $this->issueService->approve($issue, $userId);

                $issuedItems = $issue->items()
                    ->get()
                    ->map(fn ($item) => ['id' => $item->id, 'qty' => (float) $item->approvedQty])
                    ->all();

                $issue->refresh();
                $this->issueService->issue($issue, $userId, $issuedItems);

                $issue->refresh();
                $this->issueService->complete($issue, $userId);

                return $issue->fresh(['items.product', 'items.unit', 'sector']);
            });
        } catch (QueryException $exception) {
            // Postgres aborts the transaction on a unique violation, so the
            // dedup fallback has to run after the rollback, not inside it.
            if ($externalRef !== null && str_contains($exception->getMessage(), 'material_issues_external_ref_unique')) {
                $this->throwIfDuplicateReference($externalRef);
            }
            throw $exception;
        }

        return [
            'issue' => $issue,
            'resolved' => [
                'vehicle' => $vehicle,
                'driver' => $driver,
                'mechanic' => $mechanic,
            ],
        ];
    }

    /**
     * Render an issue for the POST response.
     *
     * @return array<string, mixed>
     */
    public function presentIssue(MaterialIssue $issue, array $resolved): array
    {
        return [
            'id' => (int) $issue->id,
            'issueNo' => $issue->issueNo,
            'status' => $issue->status,
            'issueDate' => $issue->issueDate,
            'issueType' => $issue->issueType,
            'externalReference' => $issue->externalRef,
            'sector' => $issue->sector ? [
                'id' => (int) $issue->sector->id,
                'sectorCode' => $issue->sector->sectorCode !== null ? (int) $issue->sector->sectorCode : null,
                'name' => $issue->sector->name,
            ] : null,
            'vehicle' => $resolved['vehicle'] ?? null,
            'driver' => $resolved['driver'] ?? null,
            'mechanic' => $resolved['mechanic'] ?? null,
            'odometer' => $issue->oddoMeter !== null ? (int) $issue->oddoMeter : null,
            'remarks' => $issue->remarks,
            'items' => $issue->items->map(fn ($item) => [
                'id' => (int) $item->id,
                'productId' => (int) $item->productId,
                'productName' => $item->product?->productName,
                'sku' => $item->product?->productId,
                'stockId' => $item->stockId !== null ? (int) $item->stockId : null,
                'batchNo' => $item->batchNo,
                'lotNo' => $item->lotNo,
                'requestedQty' => (float) $item->requestedQty,
                'approvedQty' => (float) $item->approvedQty,
                'issuedQty' => (float) $item->issuedQty,
                'uomId' => $item->uomId !== null ? (int) $item->uomId : null,
                'unit' => $item->unit?->name,
                'unitCost' => (float) $item->unitCost,
                'totalCost' => (float) $item->totalCost,
                'stockCondition' => $item->stockCondition,
            ])->values()->all(),
            'totals' => [
                'items' => $issue->items->count(),
                'requestedQty' => (float) $issue->items->sum('requestedQty'),
                'issuedQty' => (float) $issue->items->sum('issuedQty'),
                'totalValue' => (float) $issue->totalValue,
            ],
        ];
    }

    /**
     * Resolve a sector by the synced HRM/Transport `sectorCode`.
     *
     * This is the stable cross-system identifier (local `sectors.id` values do
     * not match the code), so it is resolved before the legacy name/id chain.
     * A supplied-but-unknown or non-numeric code is logged and treated as "no
     * match" so the caller can fall back to the name/id resolution and older
     * callers keep working. Soft-deleted sectors are never returned.
     */
    private function findSectorByCode(mixed $code): ?Sector
    {
        if (is_array($code)) {
            $code = $code['sectorCode'] ?? $code['code'] ?? null;
        }

        if (! is_scalar($code) || is_bool($code) || trim((string) $code) === '') {
            return null;
        }

        if (! is_numeric($code)) {
            Log::warning('Integration sectorCode ignored: value is not numeric', [
                'sectorCode' => (string) $code,
            ]);

            return null;
        }

        $sector = Sector::query()->where('sectorCode', (int) $code)->first();
        if (! $sector) {
            Log::warning('Integration sectorCode not found, falling back to sector name/id', [
                'sectorCode' => (int) $code,
            ]);
        }

        return $sector;
    }

    /**
     * Resolve a sector by name (or numeric id).
     *
     * Matching is deliberately flexible so the public sector-stock endpoint can
     * be queried with "any sector": the input is normalized (lowercased,
     * trimmed, all non-alphanumeric characters dropped) and compared against
     * the same normalization of `sectors.name` and `sectors.salesPointName`.
     * A numeric input is treated as the SCM sector id only — the synced
     * `sectorCode` has its own explicit field/parameter, so ids stay
     * unambiguous here. This keeps the response shape unchanged while allowing
     * casing/space/punctuation variants (e.g. "Diesel Store", "diesel-store",
     * "DieselStore") to resolve.
     */
    private function findSectorByName(string $name): ?Sector
    {
        $input = trim($name);
        if ($input === '') {
            return null;
        }

        // Numeric input is treated as the sector id directly.
        if (is_numeric($input)) {
            $sector = Sector::query()->find((int) $input);
            if ($sector) {
                return $sector;
            }
        }

        $needle = $this->normalizeSectorKey($input);
        if ($needle === null) {
            return null;
        }

        return Sector::query()
            ->get()
            ->first(function (Sector $sector) use ($needle) {
                return $this->normalizeSectorKey($sector->name) === $needle
                    || $this->normalizeSectorKey($sector->salesPointName) === $needle;
            });
    }

    /**
     * Alphanumeric-only lowercase key for sector names, so casing, spaces and
     * punctuation no longer prevent a match ("Diesel Store" == "diesel-store").
     */
    private function normalizeSectorKey(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $key = strtolower((string) preg_replace('/[^A-Za-z0-9]/', '', $value));

        return $key === '' ? null : $key;
    }

    /**
     * @return Collection<int, Product>
     */
    private function findProductsByName(string $name): Collection
    {
        return Product::query()
            ->whereRaw('LOWER(TRIM("productName")) = ?', [strtolower(trim($name))])
            ->get();
    }

    /**
     * Resolve a product from a loose input (name, numeric id, or value
     * already extracted from an object). Returns null when unresolvable so
     * callers can fall back to the configured default.
     */
    private function resolveIntegrationProduct(mixed $input): ?Product
    {
        $value = trim((string) $input);
        if ($value === '') {
            return null;
        }

        if (is_numeric($value)) {
            $product = Product::query()->find((int) $value);
            if ($product) {
                return $product;
            }
        }

        return $this->findProductsByName($value)->first();
    }

    /**
     * Match a transport active-list row by vehicle name/number plate.
     * Numeric input is treated as the transport vehicle id directly.
     *
     * @return array{transportId: int, vehicleNo: string|null, numberPlate: string|null, localVehicleId: int}
     */
    private function resolveVehicle(string $input, int $companyId): array
    {
        $input = trim($input);
        $rows = collect($this->transportClient->getActiveList());

        if (is_numeric($input)) {
            $row = $rows->first(fn (array $r) => (int) ($r['id'] ?? 0) === (int) $input);
            if (! $row) {
                throw ValidationException::withMessages([
                    'vehicleName' => ["Transport vehicle id {$input} was not found in the active list."],
                ]);
            }
        } else {
            $needle = $this->normalizeKey($input);
            $row = $rows->first(function (array $r) use ($needle) {
                return in_array($needle, array_filter([
                    $this->normalizeKey($r['tVehicleNo'] ?? null),
                    $this->normalizeKey($r['numberPlate'] ?? null),
                ]), true);
            });

            if (! $row) {
                throw ValidationException::withMessages([
                    'vehicleName' => ["Vehicle '{$input}' was not found in the transport active list."],
                ]);
            }
        }

        // Upsert the local vehicles row (keyed on externalTransportId) so the
        // issue links cleanly into SCM-side vehicle reporting.
        $ensured = $this->vehicleEnsure->ensure($companyId, $row, null);
        $local = $ensured['vehicle'];

        return [
            'transportId' => (int) ($row['id'] ?? $local->externalTransportId),
            'vehicleNo' => $row['tVehicleNo'] ?? $local->vehicleNo,
            'numberPlate' => $row['numberPlate'] ?? $local->registrationNo,
            'localVehicleId' => (int) $local->id,
        ];
    }

    /**
     * Match a driver/mechanic name against the transport driver list.
     * Numeric input is treated as the transport employeeId directly.
     *
     * @param  array<int, array<string, mixed>>|null  $driverRows
     * @return array{employeeId: int, name: string|null}
     */
    private function resolveTransportEmployee(?string $name, string $field, string $label, ?array $driverRows): ?array
    {
        if ($name === null || trim($name) === '') {
            return null;
        }

        $input = trim($name);
        $rows = collect($driverRows ?? []);

        if (is_numeric($input)) {
            $employeeId = (int) $input;
            $row = $rows->first(fn (array $r) => (int) ($r['employeeId'] ?? $r['id'] ?? 0) === $employeeId);
            if (! $row) {
                throw ValidationException::withMessages([
                    $field => ["{$label} id {$employeeId} was not found in the transport driver list."],
                ]);
            }

            return ['employeeId' => $employeeId, 'name' => $row['employeeName'] ?? $row['name'] ?? null];
        }

        $needle = $this->normalizeName($input);
        $row = $rows->first(fn (array $r) => $this->normalizeName($r['employeeName'] ?? $r['name'] ?? null) === $needle);

        if (! $row) {
            throw ValidationException::withMessages([
                $field => ["{$label} '{$input}' was not found in the transport driver list."],
            ]);
        }

        return [
            'employeeId' => (int) ($row['employeeId'] ?? $row['id']),
            'name' => $row['employeeName'] ?? $row['name'] ?? null,
        ];
    }

    /**
     * Alphanumeric-only uppercase key — "DM DA 12 6405" ≡ "DM-DA-12-6405".
     */
    private function normalizeKey(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $key = strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', $value));

        return $key === '' ? null : $key;
    }

    /**
     * Person-name key — drops parenthetical suffixes like "(emp 1011)",
     * collapses whitespace/punctuation, lowercase.
     */
    private function normalizeName(?string $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $name = (string) preg_replace('/\([^)]*\)/', ' ', $value);
        $name = (string) preg_replace('/[^A-Za-z0-9 ]/', ' ', $name);
        $name = strtolower(trim((string) preg_replace('/\s+/', ' ', $name)));

        return $name === '' ? null : $name;
    }

    private function parseIssueDate(?string $value): Carbon
    {
        if ($value === null || trim($value) === '') {
            return now()->startOfDay();
        }

        $value = trim($value);

        foreach (['Y-m-d', 'd/m/Y', 'd-m-Y', 'Y/m/d', 'd.m.Y', 'Y-m-d\TH:i:sP', 'Y-m-d\TH:i:s'] as $format) {
            try {
                $date = Carbon::createFromFormat($format, $value);
                if ($date instanceof Carbon) {
                    return $date->startOfDay();
                }
            } catch (\Throwable) {
                // Try the next format.
            }
        }

        try {
            return Carbon::parse($value)->startOfDay();
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'issueDate' => ["Invalid issue date '{$value}'. Use Y-m-d or d/m/Y."],
            ]);
        }
    }

    private function resolveIntegrationUserId(): int
    {
        $configured = (int) config('services.integration.user_id', 0);
        if ($configured > 0 && User::query()->whereKey($configured)->exists()) {
            return $configured;
        }

        $id = User::query()->where('email', 'superadmin@gmail.com')->value('id')
            ?? User::query()->min('id');

        if (! $id) {
            throw ValidationException::withMessages([
                'integration' => ['No SCM user is available to attribute the issue to. Set SCM_INTEGRATION_USER_ID.'],
            ]);
        }

        return (int) $id;
    }

    private function throwIfDuplicateReference(string $externalRef): void
    {
        $existing = MaterialIssue::query()->where('externalRef', $externalRef)->first();
        if (! $existing) {
            return;
        }

        Log::info('Integration vehicle issue deduplicated', [
            'externalRef' => $externalRef,
            'issueId' => $existing->id,
        ]);

        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => "An issue with externalReference '{$externalRef}' already exists.",
            'issue' => [
                'id' => (int) $existing->id,
                'issueNo' => $existing->issueNo,
                'status' => $existing->status,
                'issueDate' => $existing->issueDate,
            ],
        ], 409));
    }
}
