<?php

namespace App\Services;

use App\Models\{Department, Employee, FlockInfo, MaterialIssue, MaterialIssueItem, Product, ProductRequest, Project, Sector, Stock, StockCustodyAssignment, Vehicle};
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class MaterialIssueService
{

protected StockService $stockService;
    protected CustodyService $custodyService;
    protected StockPoolService $stockPoolService;

    /**
     * Serial -> variant mappings (['submitted' => 'SN-1', 'assigned' => 'SN-1_v2'])
     * collected while registering serial-tracked lines during this request,
     * so the API layer can report the renames to the frontend.
     *
     * @var array<int, array{submitted: string, assigned: string}>
     */
    protected array $serialResolutions = [];

    public function __construct(StockService $stockService, CustodyService $custodyService, StockPoolService $stockPoolService)
    {
        $this->stockService = $stockService;
        $this->custodyService = $custodyService;
        $this->stockPoolService = $stockPoolService;
    }

//     public function create(array $data): MaterialIssue
// {
//     $sector = Sector::with('company')->findOrFail($data['sectorId']);

//     $data['companyId'] = $sector->companyId;

//     $data['issueNo'] = $this->generateIssueNo($sector->company);
//     $data['status'] = $data['status'] ?? 'draft';

//     return MaterialIssue::create($data);
// }

// public function create(array $data): MaterialIssue
//     {
//         // Explicitly isolate assignments to target destination elements
//        if (isset($data['issueType'])) {
//             switch ($data['issueType']) {

//                 case 'department':
//                     $data['departmentId'] = $data['issueTypeId'];
//                     break;

//                 case 'project':
//                     $data['projectId'] = $data['issueTypeId'];
//                     break;

//                 case 'flock':
//                     $data['flockId'] = $data['issueTypeId'];
//                     break;

//                 case 'employee':
//                     $data['employeeId'] = $data['issueTypeId'];
//                     // $data['requestedBy'] = $data['issueTypeId']; // optional but OK
//                     break;

//                 case 'vehicle':
//                     $data['vehicleId'] = $data['issueTypeId'];
//                     break;

//                 case 'sector':
//                     // no extra FK needed
//                     break;
//             }
//         }

//         // Database constraint protection: Fallback tracking configuration
//         if (empty($data['requestedBy'])) {
//             $data['requestedBy'] = $data['createdBy'] ?? auth()->id();
//         }

//         // Secure baseline lookups using the clean original Source Sector ID from frontend
//         $sectorId = $data['sectorId'] ?? auth()->user()->sector_id; 
//         $sector = Sector::with('company')->findOrFail($sectorId); // This will now correctly find your source warehouse sector!

//         $data['companyId'] = $sector->companyId;
//         $data['issueNo'] = $this->generateIssueNo($sector->company);
//         $data['status'] = $data['status'] ?? 'draft';

//         return MaterialIssue::create($data);
//     }

public function create(array $data): MaterialIssue
{
    return DB::transaction(function () use ($data) {
        if (isset($data['issueType'])) {
            switch ($data['issueType']) {

                case 'department':
                    $data['departmentId'] = $data['issueTypeId'];
                    break;

                case 'project':
                    $data['projectId'] = $data['issueTypeId'];
                    break;

                case 'flock':
                    $data['flockId'] = $data['issueTypeId'];
                    break;

                case 'employee':
                    $data['employeeId'] = $data['issueTypeId'];
                    break;

                case 'vehicle':
                    $data['vehicleId'] = $data['issueTypeId'];
                    break;
            }
        }

        // Sector issues always restock the destination as `used` (sector-custodied).
        // The create/update UI no longer offers a `good` restock option.
        // Non-sector issue types always produce used+in_custody stock.
        if (($data['issueType'] ?? null) === 'sector') {
            $data['destinationCondition'] = Stock::CONDITION_USED;
        } else {
            $data['destinationCondition'] = null;
        }

        if (empty($data['createdBy'])) {
            $data['createdBy'] = auth()->id();
        }

        if (empty($data['requestedBy'])) {
            $data['requestedBy'] = $data['createdBy'];
        }

        $sectorId = $data['sectorId'] ?? auth()->user()?->sector_id;

        $sector = Sector::with('company')->findOrFail($sectorId);

        $data['companyId'] = $sector->companyId;
        $data['status'] = $data['status'] ?? 'draft';
        $data['issueNo'] = $this->generateIssueNo();

        return MaterialIssue::create($data);
    });
}

    public function update(MaterialIssue $issue, array $data): MaterialIssue
    {
        if (isset($data['issueType'])) {
            // Reset all structural FKs
            $issue->departmentId = null;
            $issue->projectId = null;
            $issue->flockId = null;
            $issue->employeeId = null;
            $issue->vehicleId = null;
            $issue->sectorId = null;

            switch ($data['issueType']) {
                case 'sector':
                    // sectorId is the SOURCE sector — never overwrite it with
                    // issueTypeId (the destination sector for sector issues).
                    break;
                case 'department':
                    $data['departmentId'] = $data['issueTypeId'];
                    break;
                case 'project':
                    $data['projectId'] = $data['issueTypeId'];
                    break;
                case 'flock':
                    $data['flockId'] = $data['issueTypeId'];
                    break;
                case 'employee':
                    $data['employeeId'] = $data['issueTypeId'];
                    // $data['requestedBy'] = $data['issueTypeId']; // ensure requestedBy matches employee
                    break;
                case 'vehicle':
                    $data['vehicleId'] = $data['issueTypeId'];
                    break;
            }
        }

        // Sector issues always restock as `used`; ignore any incoming value
        // or previously saved value. Non-sector issue types never carry it.
        if (($data['issueType'] ?? $issue->issueType) === 'sector') {
            $data['destinationCondition'] = Stock::CONDITION_USED;
        } else {
            $data['destinationCondition'] = null;
        }

        if (empty($data['requestedBy'])) {
            $data['requestedBy'] = $issue->requestedBy ?? auth()->id();
        }

        // Personal products can only live on employee-wise issues, so a type
        // change (or any edit) must not leave one on a non-employee issue.
        $this->assertIssueHasNoPersonalProducts($issue, $data['issueType'] ?? $issue->issueType);

        $issue->update($data);

        return $issue;
    }

    public function createFromRequest(ProductRequest $request): MaterialIssue
    {
        return DB::transaction(function () use ($request) {
            $issue = $this->create([
                'companyId' => $request->companyId,
                'sectorId' => $request->sectorId,
                'requestId' => $request->id,
                'requestedBy' => $request->requestedBy,
                'issueDate' => now(),
                'status' => 'draft'
            ]);

            foreach ($request->items as $reqItem) {
                $this->addItem($issue, [
                    'productId' => $reqItem->productId,
                    'requestedQty' => $reqItem->quantity,
                    'uomId' => $reqItem->uomId,
                    // Serial-tracked products: serials are entered later and are required
                    // before the issue can be submitted (see submit()).
                    'serialDeferred' => true,
                ]);
            }
            return $issue;
        });
    }

//     public function update(MaterialIssue $issue, array $data): MaterialIssue
// {
//     if (!empty($data['sectorId'])) {
//         $sector = Sector::findOrFail($data['sectorId']);
//         $data['companyId'] = $sector->companyId;
//     }

//     $issue->update($data);

//     return $issue;
// }

    public function delete(MaterialIssue $issue): bool
    {
        if ($issue->status !== 'draft') throw new \Exception("Cannot delete non-draft issue.");

        return DB::transaction(function () use ($issue) {
            // Serials this draft created are removed with it.
            $this->serialIssue()->discardUnused((int) $issue->id, true);

            return $issue->delete();
        });
    }

    public function addItem(MaterialIssue $issue, array $data): MaterialIssueItem
    {
        return DB::transaction(fn () => $this->addItemInner($issue, $data));
    }

    private function addItemInner(MaterialIssue $issue, array $data): MaterialIssueItem
    {
        $this->ensureStatus($issue, ['draft', 'pending_approval'], 'Only draft or pending approval issues can be edited.');

        $productId = (int) $data['productId'];
        $product = \App\Models\Product::findOrFail($productId);
        $this->assertPersonalProductAllowed($issue, $product);

        $stock = $this->resolveStockForItem($issue, $productId, $data);
        $unitCost = $this->resolveIssueUnitCost($stock);
        $requestedQty = (float) ($data['requestedQty'] ?? 0);

        $this->assertBatchHasCapacity($stock, $requestedQty, $productId);

        $data['unitCost'] = $unitCost;
        $data['totalCost'] = $requestedQty * $unitCost;
        $data['stockId'] = $stock?->id;
        $data = app(UnitConversionService::class)->normalizeLineItem(
            $data,
            $productId,
            (int) $issue->companyId,
            null,
            'issue'
        );

        // Persist the source condition we resolved against so mixed good/used
        // issues can be edited, reversed, and returned correctly.
        $data['stockCondition'] = $stock?->stockCondition ?? $data['stockCondition'] ?? Stock::CONDITION_GOOD;

        // Serial-tracked products: serials that already exist in
        // inventory_serials are recreated as versioned variants,
        // missing ones are created. Other products return null and
        // are left alone.
        $deferSerials = !empty($data['serialDeferred']);
        unset($data['serialDeferred']);

        if ($deferSerials) {
            // Draft built from a product request: no serials yet, but submit() will insist on them.
            if (\App\Models\Product::whereKey($productId)->value('hasSerialTracking')) {
                $data['serialNo'] = null;
            }
            unset($data['serialAuto']);
        } else {
            $serialIssue = $this->serialIssue();
            $serialNo = $serialIssue->register($data, (int) $issue->id, (int) $issue->sectorId, null, auth()->id());
            if ($serialNo !== null) {
                $data['serialNo'] = $serialNo;
            }
            $this->serialResolutions = array_merge($this->serialResolutions, $serialIssue->takeResolutions());
            unset($data['serialAuto']);
        }

        // Never inherit a serial from the source stock row for a serial-tracked product.
        $data['serialNo'] = $data['serialNo']
            ?? (\App\Models\Product::whereKey($productId)->value('hasSerialTracking') ? null : $stock?->serialNo);

        $item = $issue->items()->create($data);

        // Automatically recalculate parent issue summary total
        $issue->update([
            'totalValue' => $issue->items()->sum('totalCost')
        ]);

        return $item;
    }

    public function updateItem(MaterialIssueItem $item, array $data): MaterialIssueItem
    {
        return DB::transaction(fn () => $this->updateItemInner($item, $data));
    }

    private function updateItemInner(MaterialIssueItem $item, array $data): MaterialIssueItem
    {
        $this->ensureStatus($item->issue, ['draft', 'pending_approval'], 'Only draft or pending approval issues can be edited.');

        $issue = $item->issue;
        $productId = (int) ($data['productId'] ?? $item->productId);
        $product = \App\Models\Product::findOrFail($productId);
        $this->assertPersonalProductAllowed($issue, $product);

        $requestedQty = (float) (array_key_exists('requestedQty', $data) ? $data['requestedQty'] : $item->requestedQty);

        // If the caller isn't changing the batch, keep resolving against the
        // batch already recorded on the item rather than picking a new one.
        // batchNo/lotNo are the identifiers resolveStockForItem actually
        // trusts, so those — not just stockId — need to be carried forward.
        if (empty($data['batchNo']) && empty($data['lotNo'])) {
            if (!empty($item->batchNo)) {
                $data['batchNo'] = $item->batchNo;
            }
            if (!empty($item->lotNo)) {
                $data['lotNo'] = $item->lotNo;
            }
        }
        if (empty($data['stockId']) && !empty($item->stockId)) {
            $data['stockId'] = $item->stockId;
        }

        $stock = $this->resolveStockForItem($issue, $productId, $data);
        $unitCost = $this->resolveIssueUnitCost($stock);
        $this->assertBatchHasCapacity($stock, $requestedQty, $productId);

        $data['unitCost'] = $unitCost;
        $data['totalCost'] = $requestedQty * $unitCost;
        $data['stockId'] = $stock?->id;
        $data = app(UnitConversionService::class)->normalizeLineItem(
            $data,
            $productId,
            (int) $issue->companyId,
            null,
            'issue'
        );

        // Carry the per-line source condition forward; fall back to the
        // existing item value or the resolved stock row so edits stay consistent.
        $data['stockCondition'] = $stock?->stockCondition
            ?? $data['stockCondition']
            ?? $item->stockCondition
            ?? Stock::CONDITION_GOOD;

        // Serial-tracked products: re-check the serials for the new quantity/choice.
        $serialIssue = $this->serialIssue();
        $serialNo = $serialIssue->register([
            'productId'    => $productId,
            'requestedQty' => $requestedQty,
            'serialAuto'   => $data['serialAuto'] ?? false,
            'serialNo'     => array_key_exists('serialNo', $data) ? $data['serialNo'] : $item->serialNo,
        ], (int) $issue->id, (int) $issue->sectorId, (int) $item->id, auth()->id());
        if ($serialNo !== null) {
            $data['serialNo'] = $serialNo;
        }
        $this->serialResolutions = array_merge($this->serialResolutions, $serialIssue->takeResolutions());
        unset($data['serialAuto']);

        $item->update($data);

        // Serials this issue created that the line no longer uses are deleted.
        $this->serialIssue()->discardUnused((int) $issue->id);

        $issue->update([
            'totalValue' => $issue->items()->sum('totalCost')
        ]);

        return $item;
    }

    public function removeItem(MaterialIssueItem $item): bool
    {
        $this->ensureStatus($item->issue, ['draft', 'pending_approval'], 'Only draft or pending approval issues can be edited.');

        return DB::transaction(function () use ($item) {
            $deleted = $item->delete();
            $this->serialIssue()->discardUnused((int) $item->issueId);

            return $deleted;
        });
    }

    /**
     * Mode B — "auto / FIFO by total product stock in this sector".
     *
     * The caller only supplies productId + requestedQty (no batch chosen).
     * We walk the product's available batches in this sector oldest-first
     * and consume from each until the requested quantity is satisfied,
     * creating ONE MaterialIssueItem per batch actually drawn from (via
     * the existing addItem(), so cost/UOM/capacity logic stays identical
     * to the manual path). This is what keeps returns batch-accurate:
     * every unit issued is always traceable to exactly one MaterialIssueItem
     * with its own real stockId/batchNo, never a merged/unbatched line.
     *
     * Mode A (manual, explicit batchNo/stockId per line) is untouched —
     * addItem()/updateItem() keep working exactly as before for it.
     *
     * @return Collection<int, MaterialIssueItem> one item per batch consumed
     */
    public function addItemAutoFifo(MaterialIssue $issue, array $data): Collection
    {
        $this->ensureStatus($issue, ['draft', 'pending_approval'], 'Only draft or pending approval issues can be edited.');

        $productId = (int) ($data['productId'] ?? 0);
        $product = \App\Models\Product::findOrFail($productId);
        $this->assertPersonalProductAllowed($issue, $product);

        $requestedQty = (float) ($data['requestedQty'] ?? 0);
        if ($requestedQty <= 0) {
            throw ValidationException::withMessages([
                'requestedQty' => ['Requested quantity must be greater than zero.'],
            ]);
        }

        // Issue sources are always `good` + available. `used` stock is
        // custodied (in_custody) and can never be re-issued until it is
        // returned to stock as good.
        $condition = Stock::CONDITION_GOOD;

        return DB::transaction(function () use ($issue, $productId, $requestedQty, $data, $condition, $product) {
            // Oldest-acquired batch first = FIFO. Batches with no acquiredAt
            // recorded (legacy rows) sort last rather than jumping the queue.
            $batches = $this->conditionQuery($issue, $productId, $condition)
                ->where('availableQty', '>', 0)
                ->orderByRaw('"acquiredAt" IS NULL, "acquiredAt" ASC')
                ->orderBy('id')
                ->get();

            $remaining = $requestedQty;
            $createdItems = collect();

            // Serial-tracked + Auto off: the user typed the serials. They are handed out to the
            // batch slices in order (oldest batch first), one serial per unit.
            $manualSerials = null;
            if ($product->hasSerialTracking && filter_var($data['serialAuto'] ?? false, FILTER_VALIDATE_BOOLEAN)) {
                throw ValidationException::withMessages(['serialNo' => 'Automatic serial assignment is disabled. Enter one serial number per unit.']);
            }
            if ($product->hasSerialTracking) {
                $raw = $data['serialNo'] ?? null;
                $raw = is_array($raw) ? $raw : preg_split('/[\r\n,;]+/', (string) $raw);
                $manualSerials = array_values(array_filter(array_map('trim', $raw ?: []), fn ($v) => $v !== ''));

                $units = (int) round($requestedQty);
                $label = $product->productName ?? "product #{$product->id}";

                if (abs($requestedQty - $units) > 0.0001) {
                    throw ValidationException::withMessages(['serialNo' => "{$label} is serial-tracked, so the issue quantity must be a whole number."]);
                }
                if ($manualSerials === []) {
                    throw ValidationException::withMessages(['serialNo' => "{$label}: enter {$units} serial number(s) before saving."]);
                }
                if (count($manualSerials) !== $units) {
                    throw ValidationException::withMessages(['serialNo' => "{$label}: {$units} unit(s) requested but " . count($manualSerials) . ' serial number(s) given.']);
                }
                $lowerSerials = array_map('mb_strtolower', $manualSerials);
                if (count(array_unique($lowerSerials)) !== count($lowerSerials)) {
                    throw ValidationException::withMessages(['serialNo' => "{$label}: the same serial number is listed more than once."]);
                }
            }

            foreach ($batches as $stock) {
                if ($remaining <= 0.0001) {
                    break;
                }

                $take = min($remaining, (float) $stock->availableQty);
                if ($manualSerials !== null) {
                    // One serial per unit, so a slice is always a whole number of units.
                    $take = floor($take + 0.0001);
                }
                if ($take <= 0) {
                    continue;
                }

                // Route through the normal single-batch addItem() so every
                // other rule (unit cost from the batch, UOM normalization,
                // capacity re-check, totals recalculation) applies exactly
                // as it does for a manually-picked batch.
                $lineData = array_merge($data, [
                    'productId'    => $productId,
                    'requestedQty' => $take,
                    'stockId'      => $stock->id,
                    'batchNo'      => $stock->batchNo,
                    'lotNo'        => $stock->lotNo,
                ]);
                unset($lineData['id']);

                // Serial-tracked products split across batches: Auto, or typed serials split per slice. With Auto each slice takes
                // its own in-stock serials (earlier slices are already reserved), creating the rest.
                if ($product->hasSerialTracking) {
                    // Typed serials: this batch slice takes the next $take of them.
                    $slice = array_splice($manualSerials, 0, (int) round($take));
                    $lineData['serialAuto'] = false;
                    $lineData['serialNo'] = implode(', ', $slice);
                }

                $createdItems->push($this->addItem($issue, $lineData));
                $remaining -= $take;
            }

            if ($remaining > 0.0001) {
                $covered = $requestedQty - $remaining;
                throw ValidationException::withMessages([
                    'requestedQty' => [
                        "Only {$covered} of the requested {$requestedQty} is available across all batches for this product in this sector.",
                    ],
                ]);
            }

            return $createdItems;
        });
    }

    public function submit(MaterialIssue $issue): MaterialIssue
    {
        $this->ensureStatus($issue, ['draft'], 'Only draft issues can be submitted.');
        $this->ensureHasItems($issue);
        $this->assertIssueHasNoPersonalProducts($issue);
        // Serial-tracked products (hasSerialTracking) cannot be submitted without their serial numbers.
        $this->serialIssue()->assertLinesHaveSerials((int) $issue->id);
        $issue->update(['status' => 'pending_approval']);
        return $issue;
    }

    // public function approve(MaterialIssue $issue, int $userId, ?array $approvedQtys = null): MaterialIssue
    // {
    //     $this->ensureStatus($issue, ['pending_approval'], 'Only pending approval issues can be approved.');

    //     return DB::transaction(function () use ($issue, $userId, $approvedQtys) {
    //         foreach ($issue->items as $item) {
    //             $qty = (float) ($approvedQtys[$item->id] ?? $item->requestedQty);

    //             if ($qty < 0 || $qty > (float) $item->requestedQty) {
    //                 throw ValidationException::withMessages([
    //                     'approvedQtys' => ["Approved quantity for item {$item->id} must be between 0 and the requested quantity."],
    //                 ]);
    //             }

    //             $item->update(['approvedQty' => $qty, 'status' => 'approved']);
    //         }
    //         $issue->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);
    //         $this->reserveStock($issue);
    //         return $issue;
    //     });
    // }

public function approve(MaterialIssue $issue, int $userId, ?array $approvedQtys = null): MaterialIssue
{
    $this->ensureStatus($issue, ['pending_approval'], 'Only pending approval issues can be approved.');

    return DB::transaction(function () use ($issue, $userId, $approvedQtys) {
        foreach ($issue->items as $item) {
            $qty = (float) ($approvedQtys[$item->id] ?? $item->requestedQty);

            if ($qty < 0 || $qty > (float) $item->requestedQty) {
                throw ValidationException::withMessages([
                    'approvedQtys' => ["Approved quantity for item {$item->id} must be between 0 and the requested quantity."],
                ]);
            }

            // Serial-tracked line approved for fewer units: drop the surplus serials.
            $this->serialIssue()->trimToApproved((int) $item->id, (int) $item->productId, $qty);

            $item->update(['approvedQty' => $qty, 'status' => 'approved']);
        }

        // After any quantity trimming, each serial-tracked line must still have one serial per approved unit.
        $this->serialIssue()->assertLinesHaveSerials((int) $issue->id, true);

        $this->serialIssue()->discardUnused((int) $issue->id);

        $issue->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);

        // Reserve the source stock for each approved line so concurrent issues
        // cannot consume the same batch in the meantime.
        $this->reserveStock($issue);

        return $issue;
    });
}

    public function reject(MaterialIssue $issue, string $reason): MaterialIssue
    {
        $this->ensureStatus($issue, ['pending_approval'], 'Only pending approval issues can be rejected.');

        return DB::transaction(function () use ($issue, $reason) {
            $issue->update(['status' => 'cancelled', 'remarks' => 'Rejected: ' . $reason]);
            $this->serialIssue()->discardUnused((int) $issue->id, true);

            return $issue;
        });
    }

    public function cancel(MaterialIssue $issue): MaterialIssue
    {
        $this->ensureStatus($issue, ['draft', 'pending_approval', 'approved', 'partially_issued', 'issued'], 'This issue can no longer be cancelled.');

        // Issued quantities already moved stock into used/in_custody rows and
        // opened custody assignments — cancelling here would orphan them.
        // The caller must reverse the issue instead.
        $hasIssued = $issue->items()->where('issuedQty', '>', 0)->exists();
        if ($hasIssued) {
            throw ValidationException::withMessages([
                'issue' => ['This issue already has issued quantities with stock/custody movements. Use reverse instead of cancel.'],
            ]);
        }

        return DB::transaction(function () use ($issue) {
            $this->releaseReservations($issue);
            $issue->update(['status' => 'cancelled']);
            $this->serialIssue()->discardUnused((int) $issue->id, true);

            return $issue;
        });
    }

    public function reserveStock(MaterialIssue $issue): void
    {
        foreach ($issue->items as $item) {
            if ((float) $item->approvedQty <= 0 || empty($item->stockId)) {
                continue;
            }

            $stock = $this->resolveSourceStockForItem($issue, $item);

            if (!$stock) {
                throw ValidationException::withMessages([
                    'stock' => ["No available source stock for product {$item->productId} in issue {$issue->id}."],
                ]);
            }

            $stock = Stock::query()->whereKey($stock->id)->lockForUpdate()->first();

            $baseApprovedQty = $this->toBaseQuantity($item, (float) $item->approvedQty);

            if ((float) $stock->getAvailableQty() < $baseApprovedQty) {
                throw ValidationException::withMessages([
                    'stock' => ["Insufficient available stock to reserve product {$item->productId} for issue {$issue->id}."],
                ]);
            }

            if ($stock->stockCondition === Stock::CONDITION_USED) {
                $free = $this->getFreeIssuableBaseQty($stock);
                if ($free < $baseApprovedQty) {
                    throw ValidationException::withMessages([
                        'stock' => ["Used stock for product {$item->productId} is still assigned to an entity; return it before reserving."],
                    ]);
                }
            }

            $stock->reserve($baseApprovedQty);

            $stock->lastMovementAt = now();
            $stock->lastMovementType = 'material_issue_reserved';
            $stock->save();
        }
    }

    public function releaseReservations(MaterialIssue $issue): void
    {
        foreach ($issue->items as $item) {
            $remaining = max((float) $item->approvedQty - (float) $item->issuedQty, 0);
            if ($remaining <= 0.0001 || empty($item->stockId)) {
                continue;
            }

            $stock = Stock::query()->whereKey($item->stockId)->first();

            if (!$stock) {
                continue;
            }

            $stock = Stock::query()->whereKey($stock->id)->lockForUpdate()->first();

            $baseRemaining = $this->toBaseQuantity($item, $remaining);
            $releaseQty = min($baseRemaining, (float) $stock->reservedQty);

            if ($releaseQty <= 0.0001) {
                continue;
            }

            $stock->release($releaseQty);

            $stock->lastMovementAt = now();
            $stock->lastMovementType = 'material_issue_reservation_released';
            $stock->save();
        }
    }

    // public function issue(MaterialIssue $issue, int $userId, array $issuedItems): MaterialIssue
    // {
    //     $this->ensureStatus($issue, ['approved', 'partially_issued'], 'Only approved issues can be posted.');

    //     return DB::transaction(function () use ($issue, $userId, $issuedItems) {
    //         if (empty($issuedItems)) {
    //             throw ValidationException::withMessages([
    //                 'issuedItems' => ['Add at least one issue quantity before posting.'],
    //             ]);
    //         }

    //         foreach ($issuedItems as $data) {
    //             $item = $issue->items()->find($data['id']);

    //             if (!$item) {
    //                 throw ValidationException::withMessages([
    //                     'issuedItems' => ['The selected issue item does not belong to this issue.'],
    //                 ]);
    //             }
     
    //             $quantity = (float) $data['qty'];
    //             $outstandingQty = max((float) $item->approvedQty - (float) $item->issuedQty, 0);

    //             if ($quantity <= 0 || $quantity > $outstandingQty) {
    //                 throw ValidationException::withMessages([
    //                     'issuedItems' => ["Issued quantity for item {$item->id} must be greater than 0 and no more than the outstanding quantity."],
    //                 ]);
    //             }

    //             $this->deductStock($item, $quantity, $userId);

    //             // FIX: Update individual item status based on outstanding balance
    //             $itemRemaining = max((float) $item->approvedQty - (float) $item->issuedQty, 0);
    //             $item->update([
    //                 'status' => $itemRemaining <= 0 ? 'issued' : 'partially_issued'
    //             ]);
    //         }

    //         $issue->update([
    //             'status' => $this->getOutstandingQty($issue) <= 0 ? 'issued' : 'partially_issued',
    //             'issuedBy' => $userId,
    //             'issuedAt' => now()
    //         ]);
            
    //         return $issue;
    // });
    // }

        public function issue(MaterialIssue $issue, int $userId, array $issuedItems): MaterialIssue
        {
            $this->ensureStatus($issue, ['approved', 'partially_issued'], 'Only approved issues can be posted.');

            return DB::transaction(function () use ($issue, $userId, $issuedItems) {
                // Re-fetch and lock the issue row before doing anything else.
                // Without this, two near-simultaneous "Issue" submissions for
                // the same document (double-click, a retried request, etc.)
                // can both pass the ensureStatus()/outstanding-qty checks
                // before either one commits, so both proceed to deductStock()
                // — double-deducting the stock and writing two 'out' ledger
                // entries for what should be a single issue action. Locking
                // here serializes them: whichever request gets here second
                // waits for the first to commit, then re-checks against the
                // now-current (already-issued) state and is rejected instead
                // of repeating the deduction.
                $issue = MaterialIssue::where('id', $issue->id)->lockForUpdate()->firstOrFail();
                $this->ensureStatus($issue, ['approved', 'partially_issued'], 'Only approved issues can be posted.');
                $this->assertIssueHasNoPersonalProducts($issue);

                if (empty($issuedItems)) {
                    throw ValidationException::withMessages([
                        'issuedItems' => ['Add at least one issue quantity before posting.'],
                    ]);
                }

                $postedItemIds = [];

                foreach ($issuedItems as $data) {
                    // Lock the item row too — the outstanding-qty check right
                    // below has to see whatever a sibling request already
                    // committed for this same item, not a value read before
                    // that commit happened.
                    $item = $issue->items()->where('id', $data['id'])->lockForUpdate()->first();

                    if (!$item) {
                        throw ValidationException::withMessages([
                            'issuedItems' => ['The selected issue item does not belong to this issue.'],
                        ]);
                    }

                    $quantity = (float) $data['qty'];
                    $outstandingQty = max((float) $item->approvedQty - (float) $item->issuedQty, 0);

                    if ($quantity <= 0 || $quantity > $outstandingQty) {
                        throw ValidationException::withMessages([
                            'issuedItems' => ["Issued quantity for item {$item->id} must be > 0 and ≤ outstanding ({$outstandingQty})."],
                        ]);
                    }

                    // Serial-tracked lines are posted in full, once (their serials go as a set).
                    $this->serialIssue()->assertIssuedInFull(
                        (int) $item->productId,
                        (float) $item->approvedQty,
                        (float) $item->issuedQty,
                        $quantity
                    );

                    // Source stock, condition, and free used capacity are all
                    // validated transactionally inside deductStock().

                    $this->deductStock($item, $quantity, $userId);
                    $postedItemIds[] = (int) $item->id;

                    // 3. Refresh item so issuedQty reflects the increment done inside deductStock
                    $item->refresh();

                    // 4. Set item status after deduction
                    $itemRemaining = max((float) $item->approvedQty - (float) $item->issuedQty, 0);
                    $item->update([
                        'status' => $itemRemaining <= 0 ? 'issued' : 'partially_issued'
                    ]);
                }

                // Serial-tracked lines: their serials become "issued" (one ledger row each).
                $holder = $this->resolveSectorCustodyHolder($issue) ?? $this->resolveCustodyHolder($issue);
                $this->serialIssue()->markIssued((int) $issue->id, [
                    'issueNo'    => $issue->issueNo,
                    'sectorId'   => $issue->sectorId,
                    'holderType' => $holder['type'] ?? ($issue->issueType === 'sector' ? 'sector' : null),
                    'holderId'   => $holder['id'] ?? ($issue->issueType === 'sector' ? ($issue->issueTypeId ?? null) : null),
                    'issueDate'  => $issue->issueDate,
                ], $postedItemIds, $userId);

                // 5. Set issue status last, after all items are processed
                $issue->update([
                    'status'   => $this->getOutstandingQty($issue) <= 0 ? 'issued' : 'partially_issued',
                    'issuedBy' => $userId,
                    'issuedAt' => now(),
                ]);

                return $issue;
            });
        }

    // public function deductStock(MaterialIssueItem $item, float $qty, int $userId): \App\Models\Stock
    // {
    //     $issue = $item->issue;
    //     $stock = \App\Models\Stock::where('productId', $item->productId)
    //         ->where('sectorId', $issue->sectorId)
    //         ->first();

    //     $baseQty = $this->toBaseQuantity($item, $qty);

    //     if (!$stock || (float) $stock->getAvailableQty() < $baseQty) {
    //         throw ValidationException::withMessages(['stock' => ["Insufficient stock in source sector."]]);
    //     }

    //     $updatedStock = $this->stockService->removeStock([
    //         'stockId'          => $stock->id,
    //         'quantity'         => $baseQty,
    //         'referenceNo'      => $issue->issueNo,
    //         'sourceKey'        => sprintf('mi_deduct:%d:item:%d:%d', $issue->id, $item->id, time()),
    //         'transactionType'  => 'issue',
    //         'documentType'     => MaterialIssue::class,
    //         'documentId'       => $issue->id,
    //         'createdBy'        => $userId,
    //         'lastMovementType' => 'issue',
    //         'usage'            => 'issue',
    //     ]);

    //     $stock->update(['stockCondition' => 'used']);
    //     DB::table('stocks')
    //         ->where('id', $stock->id)
    //         ->update([
    //             'reservedQty' => DB::raw('GREATEST(COALESCE("reservedQty", 0) - ' . $baseQty . ', 0)'),
    //             'updated_at' => now(),
    //         ]);

    //     $stock->update(['stockCondition' => 'used']);

    //     $item->increment('issuedQty', $qty);
    //     return $updatedStock;
    // }


public function deductStock(MaterialIssueItem $item, float $qty, int $userId): \App\Models\Stock
{
    $issue = $item->issue;
    $baseQty = $this->toBaseQuantity($item, $qty);

    // 1. Resolve the exact source batch with a lock.
    $sourceStock = $this->resolveSourceStockForItem($issue, $item);

    if (!$sourceStock) {
        throw ValidationException::withMessages(['stock' => ['Source batch not found for this product and condition.']]);
    }

    $sourceStock = Stock::query()->whereKey($sourceStock->id)->lockForUpdate()->first();

    // 2. Release any reservation on the source row before checking capacity.
    //    The reserved quantity belongs to this issue and must not reduce the
    //    free available space while we are in the process of issuing it.
    $reserved = (float) $sourceStock->reservedQty;
    if ($reserved > 0) {
        $releaseQty = min($baseQty, $reserved);
        $sourceStock->release($releaseQty);
    }

    // 3. Free used-capacity check: used stock cannot be re-issued while still
    //    held by an entity.
    $free = $this->getFreeIssuableBaseQty($sourceStock);
    if ($free < $baseQty) {
        throw ValidationException::withMessages([
            'stock' => ['Insufficient free used stock. The requested quantity is still held by an assigned entity; return it before re-issuing.'],
        ]);
    }

    // 4. Persist the resolved source condition/serial on the line.
    if (empty($item->stockCondition) || (empty($item->serialNo) && !empty($sourceStock->serialNo))) {
        if (empty($item->stockCondition)) {
            $item->stockCondition = $sourceStock->stockCondition;
        }
        if (empty($item->serialNo)) {
            $item->serialNo = $sourceStock->serialNo;
        }
        $item->save();
    }

    // 5. Remove from source (always a good + available row — used stock is
    //    custodied and can never be an issue source).
    $updatedStock = $this->stockService->removeStock([
        'stockId'          => $sourceStock->id,
        'quantity'         => $baseQty,
        'referenceNo'      => $issue->issueNo,
        'sourceKey'        => sprintf('mi_deduct:%d:item:%d', $issue->id, $item->id),
        'transactionType'  => 'issue',
        'documentType'     => MaterialIssue::class,
        'documentId'       => $issue->id,
        'createdBy'        => $userId,
        'lastMovementType' => 'issue',
        'usage'            => 'issue',
    ]);

    $item->increment('issuedQty', $qty);

    // 7. Create the destination used stock row and assign custody.
    $usedStock = $this->createUsedStockForIssueItem($issue, $item, $sourceStock, $baseQty, $userId);

    if ($usedStock) {
        $item->update(['usedStockId' => $usedStock->id]);
        $this->createCustodyForIssueItem($issue, $item, $usedStock, $baseQty, $userId);
    }

    $this->updateProductRequestItemIssuedQty($item, $qty);

    return $updatedStock;
}

    private function updateProductRequestItemIssuedQty(MaterialIssueItem $item, float $qty): void
    {
        if (empty($item->requestItemId)) {
            return;
        }

        $requestItem = \App\Models\ProductRequestItem::where('id', $item->requestItemId)
            ->lockForUpdate()
            ->first();

        if (!$requestItem) {
            return;
        }

        $requestItem->increment('issuedQty', $qty);
        $requestItem->refresh();

        $requestItemOutstanding = max(
            (float) ($requestItem->approvedQty ?? $requestItem->requestedQty) - (float) $requestItem->issuedQty,
            0
        );

        if ($requestItemOutstanding <= 0) {
            $requestItem->update(['status' => 'issued']);
        }
    }


//     public function complete(MaterialIssue $issue, int $userId): MaterialIssue
//     {
//    $issue->load('items');

//     \Log::info('COMPLETE STATUS', [
//         'id' => $issue->id,
//         'status' => $issue->status,
//     ]);

//     $this->ensureStatus(
//         $issue,
//         ['issued', 'partially_issued'],
//         'Only issued records can be completed.'
//     );

//         return DB::transaction(function () use ($issue, $userId) {
//             // Trigger the inbound ADDITION logic ONLY if it's a sector-to-sector issue type
//            if ($issue->issueType === 'sector') {
//                 foreach ($issue->items as $item) {
//                     if ($item->issuedQty <= 0) continue;

//                     $targetSourceKey = sprintf('mi_complete_add:%d:item:%d:%d', $issue->id, $item->id, time());

//                     // Find or generate the stock row in the destination sector
//                     $targetStock = $this->stockService->getOrCreateStock([
//                         'productId' => $item->productId,
//                         'sectorId'  => (int) $issue->issueTypeId,
//                         'companyId' => $issue->companyId,
//                     ]);

//                     // 1. Physically increment balances inside the 'stocks' table
//                     $targetStock->increment('quantity', (float) $item->issuedQty);
//                     $targetStock->increment('availableQty', (float) $item->issuedQty);
//                     $targetStock->forceFill([
//                         'unitCost'         => (float) ($item->unitCost ?? 0),
//                         'totalValue'       => $targetStock->quantity * (float) ($item->unitCost ?? 0),
//                         'status'           => 'available',
//                         'lastMovementAt'   => now(),
//                         'lastMovementType' => 'issue',
//                     ])->save();

//                     // 2. Log an inbound (inQty) ledger line bypassing service mapping overrides
//                     if (isset($this->stockService->ledgerService)) {
//                         $this->stockService->ledgerService->log([
//                             'stockId'         => $targetStock->id,
//                             'productId'       => $targetStock->productId,
//                             'sectorId'         => $targetStock->sectorId,
//                             'companyId'        => $targetStock->companyId,
//                             'quantity'         => (float) $item->issuedQty,
//                             'inQty'            => (float) $item->issuedQty, 
//                             'outQty'           => 0,
//                             'referenceNo'     => $issue->issueNo,
//                             'sourceKey'       => $targetSourceKey,
//                             'transactionType' => 'issue',
//                             'documentType'    => MaterialIssue::class,
//                             'documentId'      => $issue->id,
//                             'transactionDate' => now(),
//                             'createdBy'       => $userId,
//                             'unitCost'        => (float) ($item->unitCost ?? 0),
//                             'totalCost'       => (float) $item->issuedQty * (float) ($item->unitCost ?? 0),
//                             'remarks'         => "Received internal Material Issue from Sector: {$issue->sectorId}",
//                         ]);
//                     }

//                     // FIX: Update individual line item status to complete
//                     $item->update(['status' => 'issued']);
//                 }
//             }
//             if ($issue->issueType === 'employee') {
//                 $this->custodyService->assignFromMaterialIssue($issue, $userId);
//             }

//             $issue->update(['status' => 'completed']);
//             return $issue;
//         });
//     }


// issue and approve 
public function approveAndIssue(MaterialIssue $issue, int $userId): MaterialIssue
{
    $this->ensureStatus($issue, ['pending_approval'], 'Only pending approval issues can be approved and issued.');

    return DB::transaction(function () use ($issue, $userId) {
        $issue = $this->approve($issue, $userId);          // approvedQty = requestedQty
        $issue->load('items');

        $issuedItems = $issue->items
            ->filter(fn ($i) => (float) $i->approvedQty > 0)
            ->map(fn ($i) => ['id' => $i->id, 'qty' => (float) $i->approvedQty])
            ->values()
            ->all();

        return $this->issue($issue, $userId, $issuedItems);
    });
}


public function complete(MaterialIssue $issue, int $userId): MaterialIssue
{
    $issue->load('items');

    $this->ensureStatus(
        $issue,
        ['issued', 'partially_issued'],
        'Only issued records can be completed.'
    );

    $issue->update([
        'status' => 'completed',
    ]);

    return $issue->fresh();
}

    public function getPendingApprovals(): Collection
    {
        return MaterialIssue::where('status', 'pending_approval')->get();
    }

    public function getPendingIssues(): Collection
    {
        return MaterialIssue::whereIn('status', ['approved', 'partially_issued'])->get();
    }

    public function getDepartmentIssueHistory(int $departmentId): Collection
    {
        return MaterialIssue::where('departmentId', $departmentId)->latest()->get();
    }

    public function getIssueAnalytics(array $filters): array
    {
        return [
            'total_value' => MaterialIssue::where($filters)->sum('totalValue'),
            'count' => MaterialIssue::where($filters)->count()
        ];
    }

  
  
  
private function generateIssueNo(): string
{
    $year = now()->format('y');
    $month = now()->format('m');
    $prefix = "MI-{$year}{$month}";
    $prefixLen = strlen($prefix);

    DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

    $last = MaterialIssue::withTrashed()
        ->where('issueNo', 'like', "{$prefix}%")
        ->orderByDesc('id')
        ->lockForUpdate()
        ->first();

    $nextSequence = $last
        ? ((int) substr($last->issueNo, $prefixLen)) + 1
        : 1;

    return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
}
    
    private function getOutstandingQty(MaterialIssue $issue): float
{
    return $issue->items()
        ->selectRaw('SUM("approvedQty" - "issuedQty") as total')
        ->value('total') ?? 0;
}
private function ensureStatus(
    MaterialIssue $issue,
    array $allowedStatuses,
    string $message
): void {
    $currentStatus = strtolower(trim((string)$issue->status));

    \Log::info('STATUS CHECK', [
        'current' => $currentStatus,
        'allowed' => $allowedStatuses,
    ]);

    $lowercaseAllowed = array_map('strtolower', $allowedStatuses);

    if (!in_array($currentStatus, $lowercaseAllowed, true)) {
        throw new \Exception(
            "Current status is '{$currentStatus}'"
        );
    }
}

        /**
         * Personal products (products.isPersonal = true) may only be issued
         * employee-wise. While the issue type is not chosen yet (e.g. a draft
         * built from a product request) the check is deferred; it is enforced
         * again on update(), submit() and issue().
         */
        private function assertPersonalProductAllowed(MaterialIssue $issue, Product $product, ?string $issueType = null): void
        {
            $type = strtolower(trim((string) ($issueType ?? $issue->issueType)));

            if ($type === '' || $type === 'employee' || !$product->isPersonal) {
                return;
            }

            throw ValidationException::withMessages([
                'productId' => ["Product {$product->productId} is a personal product and can only be issued employee-wise."],
            ]);
        }

        private function assertIssueHasNoPersonalProducts(MaterialIssue $issue, ?string $issueType = null): void
        {
            $type = strtolower(trim((string) ($issueType ?? $issue->issueType)));

            if ($type === '' || $type === 'employee') {
                return;
            }

            $codes = Product::query()
                ->where('isPersonal', true)
                ->whereIn('id', $issue->items()->pluck('productId'))
                ->pluck('productId');

            if ($codes->isNotEmpty()) {
                throw ValidationException::withMessages([
                    'items' => ['Personal products can only be issued employee-wise. Remove: ' . $codes->implode(', ') . '.'],
                ]);
            }
        }

        private function ensureHasItems(MaterialIssue $issue): void
        {
            if (!$issue->items()->exists()) {
                throw ValidationException::withMessages([
                    'items' => ['Add at least one issue item before continuing.'],
                ]);
            }
        }

    private function toBaseQuantity(MaterialIssueItem $item, float $operationalQty): float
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

    /**
     * Source stock for an issue line: product in the issuing sector, highest available qty first.
     */
    // private function findSourceStock(MaterialIssue $issue, int $productId): ?Stock
    // {
    //     return Stock::query()
    //         ->where('productId', $productId)
    //         ->where('sectorId', $issue->sectorId)
    //         ->orderByDesc('availableQty')
    //         ->first();
    // }

    private function findSourceStock(MaterialIssue $issue, int $productId, string $condition = Stock::CONDITION_GOOD): ?Stock
    {
        return $this->conditionQuery($issue, $productId, $condition)
            ->orderByDesc('availableQty')
            ->first();
    }

    /**
     * Outstanding assigned quantity for a given stock row (used stock cannot
     * be re-issued while it is still held by an employee/vehicle/department).
     */
    private function getActiveCustodyBalance(Stock $stock): float
    {
        return (float) StockCustodyAssignment::query()
            ->where('stockId', $stock->id)
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereRaw('"assignedQty" - "returnedQty" > 0')
            ->sum(DB::raw('"assignedQty" - "returnedQty"'));
    }

    /**
     * Resolve the source stock row for an existing issue line, using the
     * per-line stockCondition, batch/lot, and stockId recorded on the item.
     */
    private function resolveSourceStockForItem(MaterialIssue $issue, MaterialIssueItem $item): ?Stock
    {
        return $this->resolveStockForItem($issue, (int) $item->productId, [
            'stockCondition' => $item->stockCondition,
            'stockId' => $item->stockId,
            'batchNo' => $item->batchNo,
            'lotNo' => $item->lotNo,
        ]);
    }

    /**
     * Free issuable base quantity for a source row, taking active custody
     * into account for used stock.
     */
    private function getFreeIssuableBaseQty(Stock $stock): float
    {
        // Only the available pool is issuable. In-custody, quarantine,
        // warranty-hold and other non-live pools are never free to issue.
        if (($stock->stockPool ?? Stock::POOL_AVAILABLE) !== Stock::POOL_AVAILABLE) {
            return 0.0;
        }

        $available = (float) $stock->availableQty;

        if ($stock->stockCondition !== Stock::CONDITION_USED) {
            return $available;
        }

        return max(0.0, $available - $this->getActiveCustodyBalance($stock));
    }

    /**
     * Resolve the exact stock/batch row an issue line should be tied to.
     *
     * Batch identity is resolved primarily via batchNo/lotNo — real, known
     * columns on the stocks table (already used the same way by the return
     * flow) — rather than a numeric stockId. The frontend's stock snapshot
     * doesn't reliably expose the true stocks.id per batch row, and trusting
     * an unverified id risks silently resolving to a completely different
     * row (e.g. the per-product 'used' bucket row), which is worse than not
     * having an id at all. A stockId is still honored when present AND it
     * genuinely matches this product/sector, but batchNo/lotNo take
     * precedence whenever supplied, since those are the identifiers actually
     * shown to and picked by the user in the UI.
     */
    private function resolveStockForItem(MaterialIssue $issue, int $productId, array $data): ?Stock
    {
        $condition = $data['stockCondition'] ?? null;

        if (!empty($data['stockId'])) {
            $stockById = Stock::query()
                ->where('id', $data['stockId'])
                ->where('productId', $productId)
                ->where('sectorId', $issue->sectorId)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                // Issue sources are always `good` — `used` stock is custodied
                // (in_custody) and can never be an issue source.
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->first();

            if ($stockById) {
                $condition = $condition ?? $stockById->stockCondition;

                if (($stockById->status ?? null) === 'quarantine') {
                    throw ValidationException::withMessages([
                        'stockId' => ['The selected batch is in quarantine and cannot be issued.'],
                    ]);
                }

                return $stockById;
            }

            // A stockId that does not match this product/sector is not a
            // trustworthy identifier — fall through to batch/source lookup.
        }

        // Two-condition model: `used` stock only exists while custodied, so
        // issue source resolution always targets `good` available rows. A
        // caller-supplied 'used'/'any' is normalized to 'good'.
        $condition = Stock::CONDITION_GOOD;

        if (!empty($data['batchNo']) || !empty($data['lotNo'])) {
            $stock = $this->conditionQuery($issue, $productId, $condition)
                ->when(isset($data['batchNo']), fn ($q) => $data['batchNo'] === '' || $data['batchNo'] === null
                    ? $q->whereNull('batchNo')
                    : $q->where('batchNo', $data['batchNo']))
                ->when(isset($data['lotNo']), fn ($q) => $data['lotNo'] === '' || $data['lotNo'] === null
                    ? $q->whereNull('lotNo')
                    : $q->where('lotNo', $data['lotNo']))
                ->first();

            if (!$stock) {
                throw ValidationException::withMessages([
                    'stockId' => ['The selected batch is no longer available in this sector for this product.'],
                ]);
            }

            return $stock;
        }

        return $this->findSourceStock($issue, $productId, $condition);
    }

    /**
     * Base stock query for resolving issue source rows.
     */
    private function conditionQuery(MaterialIssue $issue, int $productId, string $condition): \Illuminate\Database\Eloquent\Builder
    {
        return Stock::query()
            ->where('productId', $productId)
            ->where('sectorId', $issue->sectorId)
            // 'any' is no longer supported for issue sources — used stock is
            // always custodied and must be returned to good before reissue.
            ->where('stockCondition', $condition === 'any' ? Stock::CONDITION_GOOD : $condition)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where(function ($q) {
                $q->where('status', '!=', 'quarantine')
                  ->orWhereNull('status');
            });
    }

    /**
     * A batch is only issuable out of its non-quarantine pool. Both 'good'
     * and 'used' stockCondition are issuable; quarantine status is not.
     * Enforced here (in addition to the frontend) so this can never be
     * bypassed by calling the API directly.
     */
    private function assertBatchHasCapacity(?Stock $stock, float $requestedQty, int $productId): void
    {
        if (!$stock) {
            throw ValidationException::withMessages([
                'requestedQty' => ["No issuable stock row found for product {$productId} in this sector."],
            ]);
        }

        $isQuarantined = ($stock->status ?? null) === 'quarantine';
        $issuableQty = $isQuarantined ? 0.0 : $this->getFreeIssuableBaseQty($stock);

        if ($requestedQty > $issuableQty) {
            throw ValidationException::withMessages([
                'requestedQty' => ["Requested quantity ({$requestedQty}) exceeds the available stock in the selected batch for product {$productId} (available: {$issuableQty})."],
            ]);
        } else {
            \Log::info('Batch capacity check passed', [
                'productId' => $productId,
                'requestedQty' => $requestedQty,
                'issuableQty' => $issuableQty,
            ]);
        }
    }

    /**
     * Issue line cost uses the stock row unit cost (inventory base cost), not product.basePrice.
     */
    private function resolveIssueUnitCost(?Stock $stock): float
    {
        return (float) ($stock?->unitCost ?? 0);
    }

    /**
     * ------------------------------------------------------------------
     * Used-stock / custody helpers
     * ------------------------------------------------------------------
     */

    private function createUsedStockForIssueItem(MaterialIssue $issue, MaterialIssueItem $item, Stock $sourceStock, float $baseQty, int $userId): ?Stock
    {
        if ($baseQty <= 0) {
            return null;
        }

        $destinationSectorId = $this->resolveIssueDestinationSector($issue, $item);
        if (!$destinationSectorId) {
            return null;
        }

        $baseUomId = (int) ($item->uomId ?: $sourceStock->uomId ?: (Product::query()->whereKey($item->productId)->value('unitId') ?? 0));

        // Entity issues (employee/vehicle/department/project/flock) park the
        // quantity in the in_custody pool as `used` stock so it is excluded
        // from available stock until returned. Sector issues land in the
        // destination sector as `good` + available by default, or `used` +
        // in_custody (sector custody) when the issue's destinationCondition
        // is 'used'.
        if ($issue->issueType === 'sector') {
            $isCustodyIssue = ($issue->destinationCondition ?? Stock::CONDITION_GOOD) === Stock::CONDITION_USED;
        } else {
            // A non-sector issue without a resolvable holder would silently
            // restock good+available in the same sector (net-zero move).
            // Fail loudly instead of pretending the issue moved stock.
            if (!$this->resolveCustodyHolder($issue)) {
                throw ValidationException::withMessages([
                    'issueTypeId' => ["Cannot resolve the {$issue->issueType} target for this issue."],
                ]);
            }

            $isCustodyIssue = true;
        }

        $destinationPool = $isCustodyIssue ? Stock::POOL_IN_CUSTODY : Stock::POOL_AVAILABLE;
        $destinationCondition = $isCustodyIssue ? Stock::CONDITION_USED : Stock::CONDITION_GOOD;

        return $this->stockService->addStock([
            'productId' => $item->productId,
            'sectorId' => $destinationSectorId,
            'companyId' => $issue->companyId,
            'batchNo' => $sourceStock->batchNo,
            'lotNo' => $sourceStock->lotNo,
            'serialNo' => $sourceStock->serialNo,
            'uomId' => $baseUomId,
            'baseQuantity' => $baseQty,
            'unitCost' => (float) ($item->unitCost ?? $sourceStock->unitCost ?? 0),
            'stockCondition' => $destinationCondition,
            'stockPool' => $destinationPool,
            'status' => $destinationPool === Stock::POOL_IN_CUSTODY ? 'reserved' : 'available',
            'transactionType' => 'issue_used_in',
            'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
            'documentType' => MaterialIssue::class,
            'documentId' => $issue->id,
            'sourceKey' => sprintf('mi_used_in:%d:item:%d', $issue->id, $item->id),
            'createdBy' => $userId,
            'usage' => 'issue',
            'lastMovementType' => 'issue',
            'acquiredAt' => now()->toDateString(),
            'originalUnitCost' => (float) ($item->unitCost ?? $sourceStock->unitCost ?? 0),
        ]);
    }

    private function createCustodyForIssueItem(MaterialIssue $issue, MaterialIssueItem $item, Stock $usedStock, float $baseQty, int $userId): ?StockCustodyAssignment
    {
        if ($issue->issueType === 'sector') {
            $holder = $this->resolveSectorCustodyHolder($issue);
        } else {
            $holder = $this->resolveCustodyHolder($issue);
        }

        if (!$holder) {
            return null;
        }

        $baseUomId = (int) ($item->uomId ?: $usedStock->uomId ?: (Product::query()->whereKey($item->productId)->value('unitId') ?? 0));

        return $this->custodyService->assign([
            'companyId' => $issue->companyId,
            'custodyType' => $holder['type'],
            'custodyHolderId' => $holder['id'],
            'stockId' => $usedStock->id,
            'assignedQty' => $baseQty,
            'uomId' => $baseUomId,
            'unitCost' => (float) $usedStock->unitCost,
            'assignedBy' => $userId,
            'sourceDocumentType' => MaterialIssue::class,
            'sourceDocumentId' => $issue->id,
            'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
            'skipStockDeduction' => true,
            'hybridSectorUsed' => false,
            'remarks' => 'Issued from ' . $issue->sector?->name,
        ]);
    }

    // private function resolveIssueDestinationSector(MaterialIssue $issue, MaterialIssueItem $item): int
    // {
    //     if ($issue->issueType === 'sector') {
    //         return (int) ($issue->issueTypeId ?? $issue->sectorId);
    //     }

    //     $holder = $this->resolveCustodyHolder($issue);

    //     if ($holder) {
    //         $sectorId = match ($holder['type']) {
    //             'vehicle' => Vehicle::query()->whereKey($holder['id'])->value('sectorId'),
    //             'project' => Project::query()->whereKey($holder['id'])->value('sectorId'),
    //             'flock' => FlockInfo::query()->whereKey($holder['id'])->value('sectorId'),
    //             'employee', 'department' => null,
    //             default => null,
    //         };

    //         if ($sectorId) {
    //             return (int) $sectorId;
    //         }
    //     }

    //     return (int) $issue->sectorId;
    // }

  private function resolveIssueDestinationSector(MaterialIssue $issue, MaterialIssueItem $item): int
{
    if ($issue->issueType === 'sector') {
        return (int) ($issue->issueTypeId ?? $issue->sectorId);
    }

    $holder = $this->resolveCustodyHolder($issue);

    if ($holder) {
        $sectorId = match ($holder['type']) {
            // Vehicle issues stay in the sector selected on the stock issue.
            // The vehicle's own sector is intentionally ignored.
            'vehicle' => null,
            'project' => Project::query()->whereKey($holder['id'])->value('sectorId'),
            'flock' => FlockInfo::query()->whereKey($holder['id'])->value('sectorId'),
            'employee', 'department' => null,
            default => null,
        };

        if ($sectorId) {
            return (int) $sectorId;
        }
    }

    return (int) $issue->sectorId;
}

    /**
     * A sector issue only produces a custody assignment when the restock
     * condition is `used` — the destination sector itself is the holder.
     */
    private function resolveSectorCustodyHolder(MaterialIssue $issue): ?array
    {
        if (($issue->destinationCondition ?? Stock::CONDITION_GOOD) !== Stock::CONDITION_USED) {
            return null;
        }

        $sectorId = (int) ($issue->issueTypeId ?? $issue->sectorId);

        return $sectorId > 0 ? ['type' => 'sector', 'id' => $sectorId] : null;
    }

    private function resolveCustodyHolder(MaterialIssue $issue): ?array
    {
        return match ($issue->issueType) {
            'employee' => $issue->employeeId ? ['type' => 'employee', 'id' => (int) $issue->employeeId] : null,
            'vehicle' => $issue->vehicleId ? ['type' => 'vehicle', 'id' => (int) $issue->vehicleId] : null,
            'department' => $issue->departmentId ? ['type' => 'department', 'id' => (int) $issue->departmentId] : null,
            'project' => $issue->projectId ? ['type' => 'project', 'id' => (int) $issue->projectId] : null,
            'flock' => $issue->flockId ? ['type' => 'flock', 'id' => (int) $issue->flockId] : null,
            'sector' => null,
            default => null,
        };
    }

    /**
     * ------------------------------------------------------------------
     * Reverse an issue
     * ------------------------------------------------------------------
     */

    /**
     * Serial -> variant mappings (['submitted' => 'SN-1', 'assigned' => 'SN-1_v2'])
     * collected while registering serial-tracked lines during this request,
     * so the API layer can report the renames to the frontend. Consumes
     * the list, so each batch is reported exactly once.
     *
     * @return array<int, array{submitted: string, assigned: string}>
     */
    public function takeSerialResolutions(): array
    {
        $resolutions = $this->serialResolutions;
        $this->serialResolutions = [];

        return $resolutions;
    }

    private function serialIssue(): InventorySerialIssueService
    {
        return app(InventorySerialIssueService::class);
    }

    public function canReverse(MaterialIssue $issue): bool
    {
        return in_array(strtolower($issue->status), ['issued', 'partially_issued', 'completed'], true)
            && $issue->items()
                ->where('issuedQty', '>', 0)
                ->where(function ($q) {
                    $q->whereNull('reversedQty')
                      ->orWhereRaw('"reversedQty" < "issuedQty"');
                })
                ->exists();
    }

    public function reverse(MaterialIssue $issue, int $userId, ?string $reason = null): MaterialIssue
    {
        if (!$this->canReverse($issue)) {
            throw ValidationException::withMessages([
                'issue' => ['This material issue cannot be reversed.'],
            ]);
        }

        return DB::transaction(function () use ($issue, $userId, $reason) {
            $issue = MaterialIssue::where('id', $issue->id)->lockForUpdate()->firstOrFail();

            if (!$this->canReverse($issue)) {
                throw ValidationException::withMessages([
                    'issue' => ['This material issue cannot be reversed.'],
                ]);
            }

            $anyReversed = false;

            foreach ($issue->items as $item) {
                if ((float) $item->issuedQty <= 0.0001 || (float) $item->reversedQty >= (float) $item->issuedQty) {
                    continue;
                }

                $this->reverseItem($item, $userId);
                $anyReversed = true;
            }

            if (!$anyReversed) {
                throw ValidationException::withMessages([
                    'issue' => ['No reversible items found.'],
                ]);
            }

            // Serials of the reversed lines go back in stock in the issuing sector.
            $this->serialIssue()->markReversed((int) $issue->id, (int) $issue->sectorId, $reason, $userId);

            $remainingIssued = $issue->items()->sum('issuedQty') - $issue->items()->sum('reversedQty');
            $newStatus = $remainingIssued <= 0.0001 ? 'reversed' : 'partially_reversed';

            $issue->update([
                'status' => $newStatus,
                'reversedAt' => now(),
                'reversedBy' => $userId,
                'reversalReason' => $reason,
            ]);

            return $issue->fresh();
        });
    }

    private function reverseItem(MaterialIssueItem $item, int $userId): void
    {
        $issue = $item->issue;
        $operationalQty = (float) $item->issuedQty;

        if ($operationalQty <= 0) {
            return;
        }

        $baseQty = $this->toBaseQuantity($item, $operationalQty);

        // When the used-stock row is the same as the source-stock row, no
        // physical stock movement happened on the item rows themselves (this
        // was a same-sector custody transfer of already-used stock). Reversing
        // it must not remove from or restore to the same row, otherwise we
        // corrupt the used/good balance. However the custody assignment may
        // now be backed by a dedicated in_custody row (post-migration), so the
        // quantity parked there must be moved back to the available pool.
        $isCustodyOnlyTransfer = $item->usedStockId && $item->usedStockId === $item->stockId;

        if ($isCustodyOnlyTransfer) {
            $assignment = $this->findReversalCustodyAssignment($item);
            $custodyStock = $assignment?->stockId
                ? Stock::whereKey($assignment->stockId)->lockForUpdate()->first()
                : null;

            if ($custodyStock && $custodyStock->stockPool === Stock::POOL_IN_CUSTODY) {
                $returnQty = min($baseQty, (float) $custodyStock->availableQty);
                if ($returnQty > 0) {
                    $this->stockPoolService->transferPool(
                        $custodyStock,
                        $returnQty,
                        Stock::POOL_AVAILABLE,
                        Stock::CONDITION_GOOD,
                        [
                            'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
                            'documentType' => MaterialIssue::class,
                            'documentId' => $issue->id,
                            'transactionTypeOut' => 'issue_reversal_out',
                            'transactionTypeIn' => 'issue_reversal_in',
                            'createdBy' => $userId,
                        ]
                    );
                }
            }
        } else {
            // Any quantity already returned through the return flow is no
            // longer outstanding — it was restocked back then and the used
            // row was already drawn down. Reversing must only touch the
            // still-custodied portion, otherwise the source gets credited
            // twice (or removeStock crashes on an empty used row).
            $alreadyReturned = $this->alreadyReturnedQtyForItem($item);
            $outstandingBaseQty = $this->toBaseQuantity($item, max(0.0, $operationalQty - $alreadyReturned));

            // Remove the used-stock row quantity.
            if ($item->usedStockId && $outstandingBaseQty > 0) {
                $usedStock = Stock::whereKey($item->usedStockId)->lockForUpdate()->first();
                $removeQty = $usedStock ? min($outstandingBaseQty, (float) $usedStock->availableQty) : 0.0;
                if ($usedStock && $removeQty > 0) {
                    $this->stockService->removeStock([
                        'stockId' => $usedStock->id,
                        'quantity' => $removeQty,
                        'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
                        'sourceKey' => sprintf('mi_reverse_used:%d:item:%d', $issue->id, $item->id),
                        'transactionType' => 'issue_reversal_out',
                        'documentType' => MaterialIssue::class,
                        'documentId' => $issue->id,
                        'createdBy' => $userId,
                        'lastMovementType' => 'issue_reversal',
                        'usage' => 'issue',
                    ]);
                }
            }

            // Restore the original good source batch (outstanding qty only).
            $sourceStock = Stock::whereKey($item->stockId)->lockForUpdate()->first();
            if ($sourceStock && $outstandingBaseQty > 0) {
                $this->stockService->addStock([
                    'productId' => $sourceStock->productId,
                    'sectorId' => $sourceStock->sectorId,
                    'companyId' => $sourceStock->companyId,
                    'batchNo' => $sourceStock->batchNo,
                    'lotNo' => $sourceStock->lotNo,
                    'serialNo' => $sourceStock->serialNo,
                    'uomId' => $sourceStock->uomId,
                    'baseQuantity' => $outstandingBaseQty,
                    'unitCost' => (float) ($item->unitCost ?? $sourceStock->unitCost ?? 0),
                    'stockCondition' => Stock::CONDITION_GOOD,
                    'stockPool' => Stock::POOL_AVAILABLE,
                    'transactionType' => 'issue_reversal_in',
                    'referenceNo' => $issue->issueNo ?? 'MI-' . $issue->id,
                    'documentType' => MaterialIssue::class,
                    'documentId' => $issue->id,
                    'sourceKey' => sprintf('mi_reverse_restore:%d:item:%d', $issue->id, $item->id),
                    'createdBy' => $userId,
                    'usage' => 'issue',
                    'lastMovementType' => 'issue_reversal',
                    'acquiredAt' => $sourceStock->acquiredAt,
                    'originalUnitCost' => (float) ($sourceStock->originalUnitCost ?? $sourceStock->unitCost ?? 0),
                ]);
            }
        }

        // Close any active custody assignment tied to this issue item/stock.
        // Assignment quantities are in operational units (they mirror
        // issuedQty), so close with the operational quantity, not base.
        $this->closeCustodyForReversal($item, $operationalQty, $userId);

        $item->update([
            'reversedQty' => $operationalQty,
            'reversedAt' => now(),
            'reversedBy' => $userId,
            'status' => 'reversed',
        ]);
    }

    private function findReversalCustodyAssignment(MaterialIssueItem $item): ?StockCustodyAssignment
    {
        // The assignment's stockId may have been repointed to a dedicated
        // in_custody row by the custody backfill, so match on the issue +
        // product and prefer the row that still matches the item's
        // usedStockId.
        return StockCustodyAssignment::query()
            ->where('sourceDocumentType', MaterialIssue::class)
            ->where('sourceDocumentId', $item->issueId)
            ->where('productId', $item->productId)
            ->whereIn('status', ['active', 'partially_returned'])
            ->orderByRaw(
                'CASE WHEN "stockId" = ? THEN 0 ELSE 1 END',
                [(int) ($item->usedStockId ?? 0)]
            )
            ->first();
    }

    /**
     * Operational quantity of this item that already came back through the
     * custody/return flow, across any assignment status (active, partially
     * returned, or fully returned).
     */
    private function alreadyReturnedQtyForItem(MaterialIssueItem $item): float
    {
        $assignment = StockCustodyAssignment::query()
            ->where('sourceDocumentType', MaterialIssue::class)
            ->where('sourceDocumentId', $item->issueId)
            ->where('productId', $item->productId)
            ->orderByRaw(
                'CASE WHEN "stockId" = ? THEN 0 ELSE 1 END',
                [(int) ($item->usedStockId ?? 0)]
            )
            ->first();

        return (float) ($assignment?->returnedQty ?? 0);
    }

    private function closeCustodyForReversal(MaterialIssueItem $item, float $operationalQty, int $userId): void
    {
        $assignment = $this->findReversalCustodyAssignment($item);

        if (!$assignment) {
            return;
        }

        $newReturned = min(
            (float) $assignment->returnedQty + $operationalQty,
            (float) $assignment->assignedQty
        );

        $assignment->update([
            'returnedQty' => $newReturned,
            'returnedAt' => now(),
            'status' => $newReturned >= (float) $assignment->assignedQty ? 'returned' : 'partially_returned',
        ]);
    }

    public function backfillUsedStock(): int
    {
        // Backfill is intentionally implemented as a migration; this method
        // is a no-op placeholder that documents the entry point for any
        // future manual re-runs.
        return 0;
    }
}