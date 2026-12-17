<?php

/**
 * End-to-end verification of material return for all six entity issue types.
 *
 * Creates an issue, issues it, creates a return, inspects and accepts it, then
 * asserts stock, custody and ledger state. Everything runs inside one rolled
 * back DB transaction so no test data persists.
 *
 * Usage (dev/UDW):
 *   php scripts/verify-material-return-all-types.php
 * Usage (staging, from the UDW container):
 *   docker exec -w /workspace/backend \
 *     -e APP_KEY=... -e DB_CONNECTION=pgsql -e DB_HOST=postgres \
 *     -e DB_PORT=5432 -e DB_DATABASE=scm \
 *     -e DB_USERNAME=postgres -e DB_PASSWORD=... \
 *     universal-docker-world-php83-1 \
 *     php scripts/verify-material-return-all-types.php
 */

require __DIR__ . '/../vendor/autoload.php';

$app = require __DIR__ . '/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Models\{
    Department,
    Employee,
    FlockInfo,
    MaterialIssue,
    Product,
    Project,
    Sector,
    Stock,
    StockCustodyAssignment,
    StockLedger,
    User,
    Vehicle,
};
use App\Services\{MaterialIssueService, MaterialReturnService};
use Illuminate\Support\Facades\DB;

$pass = 0;
$fail = 0;
$skip = 0;

function check(string $name, bool $cond, string $detail = ''): void
{
    global $pass, $fail;
    if ($cond) {
        $pass++;
        echo "  PASS  {$name}\n";
    } else {
        $fail++;
        echo "  FAIL  {$name}" . ($detail !== '' ? " — {$detail}" : '') . "\n";
    }
}

function skip(string $name, string $reason): void
{
    global $skip;
    $skip++;
    echo "  SKIP  {$name} — {$reason}\n";
}

class RollbackAll extends \RuntimeException
{
}

$issueService = app(MaterialIssueService::class);
$returnService = app(MaterialReturnService::class);

$userId = (int) (User::query()->value('id') ?? 1);

try {
    DB::transaction(function () use ($issueService, $returnService, $userId) {

        $pickSource = function (?int $sectorId = null): ?Stock {
            $query = Stock::query()
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 0.0001)
                ->orderByDesc('availableQty');

            if ($sectorId !== null) {
                $query->where('sectorId', $sectorId);
            }

            return $query->first();
        };

        $pickEntity = function (string $type) use ($userId): ?object {
            $model = match ($type) {
                'employee' => Employee::class,
                'department' => Department::class,
                'project' => Project::class,
                'flock' => FlockInfo::class,
                'vehicle' => Vehicle::class,
                default => null,
            };

            if ($model === null) {
                return null;
            }

            $query = $model::query();

            // For project/flock/vehicle the used stock lands in the entity's own
            // sector. Pick an entity whose sector actually has live, issuable
            // stock so the issue and return stay in the same sector.
            if (in_array($type, ['project', 'flock', 'vehicle'], true)) {
                $query->whereIn('sectorId', function ($q) {
                    $q->select('sectorId')
                        ->from('stocks')
                        ->where('stockCondition', Stock::CONDITION_GOOD)
                        ->where('stockPool', Stock::POOL_AVAILABLE)
                        ->whereNull('deleted_at')
                        ->groupBy('sectorId')
                        ->havingRaw('SUM("availableQty") > 0');
                });
            }

            return $query->first() ?: null;
        };

        $createAndIssue = function (string $type, int $holderId, Stock $source, float $qty = 1.0) use ($issueService, $userId): ?MaterialIssue {
            $issue = $issueService->create([
                'sectorId' => $source->sectorId,
                'issueType' => $type,
                'issueTypeId' => $holderId,
                'issueDate' => now()->toDateString(),
                'requestedBy' => $userId,
                'createdBy' => $userId,
            ]);

            $item = $issueService->addItem($issue, [
                'productId' => $source->productId,
                'requestedQty' => $qty,
                'stockId' => $source->id,
                'batchNo' => $source->batchNo,
                'lotNo' => $source->lotNo,
                'uomId' => $source->uomId,
            ]);

            $issueService->submit($issue);
            $issueService->approve($issue, $userId);
            $issueService->issue($issue, $userId, [['id' => $item->id, 'qty' => $qty]]);

            return $issue->fresh(['items']);
        };

        $assertIssueReturnFlow = function (string $type, MaterialIssue $issue, Stock $source, float $qty, ?int $holderId = null, bool $isSector = false) use ($returnService, $issueService, $userId, $pickSource) {
            $returnSectorId = $isSector ? $holderId : $issue->sectorId;
            $sourceBefore = Stock::query()->whereKey($source->id)->first();
            $issueItem = $issue->items->first();

            // Record the outstanding custody state before the return.
            $usedStock = $issueItem->usedStockId ? Stock::query()->whereKey($issueItem->usedStockId)->first() : null;
            $usedBefore = $usedStock ? (float) $usedStock->quantity : 0.0;

            $goodAvailableBefore = (float) Stock::query()
                ->where('productId', $issueItem->productId)
                ->where('sectorId', $returnSectorId)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->sum('availableQty');

            // Create, submit, inspect and accept the return.
            if ($isSector) {
                // Sector return is direct custody (stockId-based, no issue reference).
                $return = $returnService->create([
                    'companyId' => $issue->companyId,
                    'sectorId' => $returnSectorId,
                    'returnedBy' => $userId,
                    'createdBy' => $userId,
                    'returnDate' => now()->toDateString(),
                ]);

                $returnItem = $returnService->addItem($return, [
                    'productId' => $issueItem->productId,
                    'stockId' => $issueItem->usedStockId,
                    'returnedQty' => $qty,
                    'uomId' => $issueItem->uomId,
                    'custodyType' => 'sector',
                    'custodyHolderId' => $returnSectorId,
                    'condition' => 'good',
                ]);
            } else {
                $return = $returnService->createFromIssue($issue, $userId, [[
                    'productId' => $issueItem->productId,
                    'issueItemId' => $issueItem->id,
                    'returnedQty' => $qty,
                    'uomId' => $issueItem->uomId,
                ]]);
                $return = $return->fresh(['items']);
                $returnItem = $return->items->first();
                $returnSectorId = $return->sectorId;
            }

            check("{$type}: return created in sector {$returnSectorId}", $return !== null);

            $returnService->submit($return);

            $returnService->inspect($return, $userId, [[
                'id' => $returnItem->id,
                'acceptedQty' => $qty,
                'rejectedQty' => 0,
                'condition' => 'good',
            ]]);

            // Inspect updates the item in the DB; reload the return so accept()
            // sees the fresh acceptedQty/condition values.
            $return = $return->fresh(['items']);

            $returnService->accept($return, $userId);

            $return->refresh();
            check("{$type}: return status is accepted", $return->status === 'accepted');

            // Source good stock should be back.
            $sourceAfter = Stock::query()->whereKey($source->id)->first();
            check("{$type}: source good stock restored",
                abs((float) $sourceAfter->availableQty - ((float) $sourceBefore->availableQty + $qty)) < 0.0001,
                "before={$sourceBefore->availableQty} after={$sourceAfter->availableQty}");

            // Used/custody stock should have decreased.
            if ($usedStock) {
                $usedAfter = Stock::query()->whereKey($usedStock->id)->first();
                check("{$type}: used/custody stock reduced",
                    abs((float) $usedAfter->quantity - ($usedBefore - $qty)) < 0.0001,
                    "before={$usedBefore} after={$usedAfter->quantity}");
            }

            // Returned quantity should land as good + available in the return sector.
            $goodAvailableAfter = (float) Stock::query()
                ->where('productId', $issueItem->productId)
                ->where('sectorId', $returnSectorId)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->sum('availableQty');
            check("{$type}: good+available increased in return sector",
                $goodAvailableAfter - $goodAvailableBefore >= $qty - 0.0001,
                "before={$goodAvailableBefore} after={$goodAvailableAfter}");

            // Ledger should contain a return_in row and a custody_out / issue_reversal_out row.
            $returnLedgerTypes = StockLedger::query()
                ->where('documentType', \App\Models\MaterialReturn::class)
                ->where('documentId', $return->id)
                ->pluck('transactionType')
                ->all();

            check("{$type}: return ledger includes return_in",
                in_array('return_in', $returnLedgerTypes, true),
                'types=' . implode(',', $returnLedgerTypes));
            check("{$type}: return ledger includes used/custody drawdown",
                in_array('custody_out', $returnLedgerTypes, true)
                    || in_array('issue_reversal_out', $returnLedgerTypes, true),
                'types=' . implode(',', $returnLedgerTypes));

            // Issue item returned quantity updated.
            if (! $isSector) {
                $issueItem->refresh();
                check("{$type}: issue item returnedQty updated",
                    abs((float) $issueItem->returnedQty - $qty) < 0.0001,
                    "returnedQty={$issueItem->returnedQty}");
            }
        };

        $assertCustodyProductsMatch = function (string $type, int $returnSectorId, ?int $holderId, int $productId) use ($returnService) {
            $products = $returnService->custodyProductsForSector(
                null,
                null,
                $returnSectorId,
                $type,
                $holderId,
                null,
                $productId,
            );

            $found = collect($products)->contains(fn ($p) => (int) $p['productId'] === $productId);
            check("{$type}: custodyProducts returns the product", $found,
                'count=' . count($products) . ' productId=' . $productId);
        };

        $assertEmployeeIdMapping = function (Stock $source, int $localEmployeeId, int $hrmEmployeeId) use ($returnService, $issueService, $userId) {
            // Ensure the local id resolves the issued product, while the HRM id does not.
            $issue = $issueService->create([
                'sectorId' => $source->sectorId,
                'issueType' => 'employee',
                'issueTypeId' => $localEmployeeId,
                'issueDate' => now()->toDateString(),
                'requestedBy' => $userId,
                'createdBy' => $userId,
            ]);
            $item = $issueService->addItem($issue, [
                'productId' => $source->productId,
                'requestedQty' => 1,
                'stockId' => $source->id,
                'batchNo' => $source->batchNo,
                'lotNo' => $source->lotNo,
                'uomId' => $source->uomId,
            ]);
            $issueService->submit($issue);
            $issueService->approve($issue, $userId);
            $issueService->issue($issue, $userId, [['id' => $item->id, 'qty' => 1]]);

            $localProducts = $returnService->custodyProductsForSector(null, null, $source->sectorId, 'employee', $localEmployeeId, null, $source->productId);
            $hrmProducts = $returnService->custodyProductsForSector(null, null, $source->sectorId, 'employee', $hrmEmployeeId, null, $source->productId);

            $localFound = collect($localProducts)->contains(fn ($p) => (int) $p['productId'] === $source->productId);
            $hrmFound = collect($hrmProducts)->contains(fn ($p) => (int) $p['productId'] === $source->productId);

            check("employee: custodyProducts resolves with LOCAL employee id", $localFound);
            check("employee: custodyProducts does NOT resolve with HRM employee id", ! $hrmFound, 'hrm id must not match local custody holder');

            return $issue;
        };

        // ------------------------------------------------------------------
        // Entity issue types
        // ------------------------------------------------------------------
        $types = ['department', 'project', 'employee', 'flock', 'vehicle'];

        foreach ($types as $type) {
            echo "\n== issueType={$type} ==\n";

            $entity = $pickEntity($type);
            if (! $entity) {
                skip("issueType={$type}", "no {$type} row in DB");
                continue;
            }

            // Project/flock/vehicle used stock is placed in the entity's own
            // sector, so issue and return from that sector.
            $sourceSectorId = in_array($type, ['project', 'flock', 'vehicle'], true)
                ? (int) $entity->sectorId
                : null;

            $source = $pickSource($sourceSectorId);
            if (! $source) {
                $reason = $sourceSectorId !== null
                    ? "no good+available stock in sector {$sourceSectorId}"
                    : 'no good+available stock row';
                skip("issueType={$type}", $reason);
                continue;
            }

            $holderId = (int) $entity->id;

            if ($type === 'employee') {
                // Special employee check: verify the HRM/local id mapping before
                // the full return flow.
                $employee = Employee::query()->whereKey($holderId)->first();
                if (! $employee || ! $employee->hrm_employee_id) {
                    skip("issueType=employee", 'employee has no HRM id to test mapping');
                    continue;
                }

                $issue = $assertEmployeeIdMapping($source, $employee->id, (int) $employee->hrm_employee_id);
                $assertIssueReturnFlow('employee', $issue, $source, 1.0, $employee->id);
            } else {
                $issue = $createAndIssue($type, $holderId, $source, 1.0);
                if (! $issue) {
                    skip("issueType={$type}", 'failed to create issue');
                    continue;
                }

                $assertCustodyProductsMatch($type, $source->sectorId, $holderId, $source->productId);

                $materialIssuesQuery = MaterialIssue::query()
                    ->where('issueType', $type)
                    ->where($type . 'Id', $holderId)
                    ->where('status', '!=', 'cancelled')
                    ->whereHas('items', fn ($q) => $q->where('productId', $source->productId));
                $materialIssues = $materialIssuesQuery->get();
                check("{$type}: material issue index resolves by holder id", $materialIssues->isNotEmpty());

                $assertIssueReturnFlow($type, $issue, $source, 1.0, $holderId);
            }
        }

        // ------------------------------------------------------------------
        // Sector issue (destinationCondition=used, returned to same sector)
        // ------------------------------------------------------------------
        echo "\n== issueType=sector ==\n";
        $source = $pickSource();
        if ($source) {
            $sectorId = $source->sectorId;
            $issue = $createAndIssue('sector', $sectorId, $source, 1.0);

            if ($issue) {
                $assertCustodyProductsMatch('sector', $sectorId, null, $source->productId);
                $assertIssueReturnFlow('sector', $issue, $source, 1.0, $sectorId, true);
            } else {
                skip('issueType=sector', 'failed to create sector issue');
            }
        } else {
            skip('issueType=sector', 'no good+available stock row');
        }

        // ------------------------------------------------------------------
        // Damaged return (quarantine path)
        // ------------------------------------------------------------------
        echo "\n== damaged return -> quarantine ==\n";
        $source = $pickSource();
        if ($source) {
            $entity = $pickEntity('employee') ?? $pickEntity('department');
            if ($entity) {
                $type = 'employee';
                $holderId = (int) $entity->id;
                $issue = $createAndIssue($type, $holderId, $source, 1.0);
                if ($issue) {
                    $issueItem = $issue->items->first();
                    $return = $returnService->createFromIssue($issue, $userId, [[
                        'productId' => $issueItem->productId,
                        'issueItemId' => $issueItem->id,
                        'returnedQty' => 1,
                        'uomId' => $issueItem->uomId,
                    ]]);
                    $return = $return->fresh(['items']);
                    $returnItem = $return->items->first();

                    $returnService->submit($return);
                    $returnService->inspect($return, $userId, [[
                        'id' => $returnItem->id,
                        'acceptedQty' => 1,
                        'rejectedQty' => 0,
                        'condition' => 'damaged',
                    ]]);

                    $return = $return->fresh(['items']);

                    $returnService->accept($return, $userId);

                    $quarantineExists = Stock::query()
                        ->where('productId', $issueItem->productId)
                        ->where('sectorId', $return->sectorId)
                        ->where('stockCondition', Stock::CONDITION_GOOD)
                        ->where('stockPool', Stock::POOL_QUARANTINE)
                        ->where('quantity', '>', 0)
                        ->exists();

                    check('damaged: restocked into quarantine', $quarantineExists);
                } else {
                    skip('damaged return', 'failed to create issue');
                }
            } else {
                skip('damaged return', 'no employee/department row');
            }
        } else {
            skip('damaged return', 'no good+available stock row');
        }

        throw new RollbackAll();
    });
} catch (RollbackAll) {
    // Expected — everything above is rolled back.
}

echo "\n==========================================\n";
echo "PASS={$pass}  FAIL={$fail}  SKIP={$skip}\n";
exit($fail > 0 ? 1 : 0);
