<?php

/**
 * End-to-end verification of the material-issue → stock → custody →
 * used-stock-details → stock-ledger pipeline.
 *
 * Runs every scenario inside one DB transaction that is rolled back at the
 * end, so no test data persists.
 *
 * Usage (dev/UDW):
 *   php scripts/verify-material-issue-stock-flow.php
 * Usage (staging, from the UDW container):
 *   docker exec -w /workspace/backend \
 *     -e APP_KEY=... -e DB_CONNECTION=pgsql -e DB_HOST=postgres \
 *     -e DB_PORT=5432 -e DB_DATABASE=scm \
 *     -e DB_USERNAME=postgres -e DB_PASSWORD=... \
 *     universal-docker-world-php83-1 \
 *     php scripts/verify-material-issue-stock-flow.php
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
    Vehicle
};
use App\Services\{CustodyService, MaterialIssueService, UsedStockDetailsService};
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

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
$custodyService = app(CustodyService::class);
$usedDetails = app(UsedStockDetailsService::class);

$userId = (int) (User::query()->value('id') ?? 1);

try {
    DB::transaction(function () use ($issueService, $custodyService, $usedDetails, $userId) {

        /**
         * Run one full create → item → submit → approve → issue cycle and
         * assert every layer. Returns [issue, item, sourceStock, usedStock].
         */
        $runIssue = function (array $issueData, ?Stock $sourceStock = null, float $qty = 1.0) use ($issueService, $userId) {
            $issue = $issueService->create($issueData);
            $item = $issueService->addItem($issue, [
                'productId' => $sourceStock->productId,
                'requestedQty' => $qty,
                'stockId' => $sourceStock->id,
                'batchNo' => $sourceStock->batchNo,
                'lotNo' => $sourceStock->lotNo,
            ]);
            $issueService->submit($issue);
            $issueService->approve($issue, $userId);
            $issueService->issue($issue, $userId, [['id' => $item->id, 'qty' => $qty]]);

            return [$issue->fresh(['items']), $item->fresh()];
        };

        $assertFlow = function (string $label, MaterialIssue $issue, $item, Stock $sourceBefore, float $qty, ?string $expectedCustodyType = null, ?int $expectedHolderId = null) use ($usedDetails) {
            $baseQty = $qty; // default uom: 1:1 in test data

            $sourceAfter = Stock::query()->whereKey($sourceBefore->id)->first();
            check("{$label}: source good stock decreased", abs(((float) $sourceAfter->quantity) - (((float) $sourceBefore->quantity) - $baseQty)) < 0.0001,
                "before={$sourceBefore->quantity} after={$sourceAfter->quantity}");

            check("{$label}: usedStockId recorded on item", !empty($item->usedStockId));
            $usedStock = $item->usedStockId ? Stock::query()->whereKey($item->usedStockId)->first() : null;
            check("{$label}: destination row is used + in_custody",
                $usedStock && $usedStock->stockCondition === Stock::CONDITION_USED && $usedStock->stockPool === Stock::POOL_IN_CUSTODY,
                $usedStock ? "got {$usedStock->stockCondition}/{$usedStock->stockPool}" : 'no row');

            $assignment = StockCustodyAssignment::query()
                ->where('sourceDocumentType', MaterialIssue::class)
                ->where('sourceDocumentId', $issue->id)
                ->latest('id')
                ->first();
            check("{$label}: custody assignment created (active/used)",
                $assignment && $assignment->status === 'active' && $assignment->stockCondition === 'used'
                    && abs((float) $assignment->assignedQty - $baseQty) < 0.0001,
                $assignment ? "type={$assignment->custodyType} status={$assignment->status} qty={$assignment->assignedQty}" : 'none');
            if ($expectedCustodyType !== null) {
                check("{$label}: custodyType={$expectedCustodyType} holder={$expectedHolderId}",
                    $assignment && $assignment->custodyType === $expectedCustodyType && (int) $assignment->custodyHolderId === (int) $expectedHolderId,
                    $assignment ? "got {$assignment->custodyType}/{$assignment->custodyHolderId}" : 'none');
            }

            $ledgerTypes = StockLedger::query()
                ->where('documentType', MaterialIssue::class)
                ->where('documentId', $issue->id)
                ->pluck('transactionType')
                ->all();
            check("{$label}: ledger has issue(out) + issue_used_in(in)",
                in_array('issue', $ledgerTypes, true) && in_array('issue_used_in', $ledgerTypes, true),
                'types=' . implode(',', $ledgerTypes));
            $outRow = StockLedger::query()->where('documentId', $issue->id)->where('documentType', MaterialIssue::class)
                ->where('transactionType', 'issue')->first();
            $inRow = StockLedger::query()->where('documentId', $issue->id)->where('documentType', MaterialIssue::class)
                ->where('transactionType', 'issue_used_in')->first();
            check("{$label}: ledger out on source / in on used row",
                $outRow && (int) $outRow->stockId === (int) $sourceBefore->id
                    && $inRow && (int) $inRow->stockId === (int) $item->usedStockId,
                "out.stockId=" . ($outRow->stockId ?? 'null') . " in.stockId=" . ($inRow->stockId ?? 'null'));

            // used-stock-details page source — filter by holder + product so
            // pagination can't hide the row (the summary is grouped and can
            // exceed a single page on a populated DB).
            $holderKey = [
                'employee' => 'employeeId',
                'vehicle' => 'vehicleId',
                'department' => 'departmentId',
                'project' => 'projectId',
                'flock' => 'flockId',
            ][$expectedCustodyType] ?? null;

            $summaryFilters = [
                'companyId' => $issue->companyId,
                'effectiveSectorIds' => null,
                'perPage' => 500,
                'productId' => $item->productId,
            ];
            if ($holderKey) {
                $summaryFilters[$holderKey] = $expectedHolderId;
            }
            if ($expectedCustodyType === 'sector') {
                $summaryFilters['issueTypes'] = ['sector'];
            }

            $summary = $usedDetails->getSummary($summaryFilters);
            $found = collect($summary['data'])->contains(function ($row) use ($issue, $expectedCustodyType, $expectedHolderId, $item) {
                $type = $expectedCustodyType === 'sector' ? 'sector' : ($expectedCustodyType ?? '');
                return (string) ($row->issueType ?? '') === (string) $type
                    && (int) ($row->productId ?? 0) === (int) $item->productId
                    && (float) ($row->qty ?? 0) > 0
                    && ($expectedCustodyType === 'sector' || (int) ($row->holderId ?? 0) === (int) $expectedHolderId);
            });
            check("{$label}: appears on used-stock/details", $found);

            return $usedStock;
        };

        /** Pick a good+available source row (fresh, per scenario). */
        $pickSource = function (): ?Stock {
            return Stock::query()
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>', 1)
                ->orderByDesc('availableQty')
                ->first();
        };

        // ------------------------------------------------------------------
        // Entity issues → used + in_custody + custody assignment
        // ------------------------------------------------------------------
        $holders = [
            'employee' => Employee::query()->value('id'),
            'department' => Department::query()->value('id'),
            'vehicle' => Vehicle::query()->value('id'),
            'project' => Project::query()->value('id'),
            'flock' => FlockInfo::query()->value('id'),
        ];

        $lastUsedStock = null;
        $lastAssignment = null;
        $lastIssue = null;
        $lastItem = null;
        $reversalIssue = null;
        $reversalItem = null;

        foreach ($holders as $type => $holderId) {
            echo "\n== issueType={$type} ==\n";
            if (!$holderId) {
                skip("issueType={$type}", "no {$type} row in DB");
                continue;
            }

            $source = $pickSource();
            if (!$source) {
                skip("issueType={$type}", 'no good+available stock row');
                continue;
            }

            // Expected destination sector for the used row. Vehicle custody
            // always lands in the issuing sector — vehicleId is the external
            // transport id and must not be resolved against local vehicles.id.
            $holderSector = match ($type) {
                'project' => Project::query()->whereKey($holderId)->value('sectorId'),
                'flock' => FlockInfo::query()->whereKey($holderId)->value('sectorId'),
                default => null,
            };
            $expectedSector = (int) ($holderSector ?: $source->sectorId);

            [$issue, $item] = $runIssue([
                'sectorId' => $source->sectorId,
                'issueType' => $type,
                'issueTypeId' => $holderId,
                'issueDate' => now()->toDateString(),
                'requestedBy' => $userId,
                'createdBy' => $userId,
            ], $source, 1.0);

            $usedStock = $assertFlow($type, $issue, $item, $source, 1.0, $type, $holderId);
            check("{$type}: used stock sector = {$expectedSector}",
                $usedStock && (int) $usedStock->sectorId === $expectedSector,
                'got ' . ($usedStock->sectorId ?? 'null'));

            $lastUsedStock = $usedStock;
            $lastIssue = $issue;
            $lastItem = $item;
            // Keep the first successful issue untouched by the return test so
            // the reversal check below exercises a fully outstanding issue.
            $reversalIssue ??= $issue;
            $reversalItem ??= $item;
            $lastAssignment = StockCustodyAssignment::query()
                ->where('sourceDocumentType', MaterialIssue::class)
                ->where('sourceDocumentId', $issue->id)
                ->latest('id')->first();
        }

        // ------------------------------------------------------------------
        // Sector issue — always restock as `used`
        // ------------------------------------------------------------------
        echo "\n== issueType=sector destinationCondition=used ==\n";
        $source = $pickSource();
        if ($source) {
            [$issue, $item] = $runIssue([
                'sectorId' => $source->sectorId,
                'issueType' => 'sector',
                'issueTypeId' => $source->sectorId, // destination locked to source sector (current UX)
                'destinationCondition' => 'used',
                'issueDate' => now()->toDateString(),
                'requestedBy' => $userId,
                'createdBy' => $userId,
            ], $source, 1.0);

            $usedStock = $assertFlow('sector-used', $issue, $item, $source, 1.0, 'sector', $source->sectorId);
            check('sector-used: destination is source sector', $usedStock && (int) $usedStock->sectorId === (int) $source->sectorId);
        } else {
            skip('sector-used', 'no good+available stock row');
        }

        // ------------------------------------------------------------------
        // Rule: used stock can never be re-issued until returned as good
        // ------------------------------------------------------------------
        echo "\n== used stock cannot be re-issued ==\n";
        if ($lastUsedStock) {
            // 1) Custody assign on a used/in_custody row must be rejected.
            try {
                $custodyService->assign([
                    'companyId' => $lastUsedStock->companyId,
                    'custodyType' => 'employee',
                    'custodyHolderId' => (int) ($holders['employee'] ?? 0),
                    'stockId' => $lastUsedStock->id,
                    'assignedQty' => 1,
                    'assignedBy' => $userId,
                ]);
                check('custody assign on in_custody row rejected', false, 'no exception');
            } catch (ValidationException $e) {
                check('custody assign on in_custody row rejected', true);
            }

            // 2) A new issue item must NEVER resolve the used/in_custody row
            // as its source. The service either falls back to a real
            // good+available row for the same product or throws when none
            // exists — both are correct; the used row being picked is not.
            try {
                $probeIssue = $issueService->create([
                    'sectorId' => $lastIssue->sectorId,
                    'issueType' => 'department',
                    'issueTypeId' => (int) ($holders['department'] ?? 0),
                    'issueDate' => now()->toDateString(),
                    'requestedBy' => $userId,
                    'createdBy' => $userId,
                ]);
                $resolvedOk = false;
                try {
                    // Wrap the risky call in a nested transaction (savepoint)
                    // so an expected failure cannot abort the outer rollback tx.
                    $resolvedItem = DB::transaction(function () use ($issueService, $probeIssue, $lastUsedStock) {
                        return $issueService->addItem($probeIssue, [
                            'productId' => $lastUsedStock->productId,
                            'requestedQty' => 1,
                            'stockId' => $lastUsedStock->id,
                            'batchNo' => $lastUsedStock->batchNo,
                            'lotNo' => $lastUsedStock->lotNo,
                        ]);
                    });
                    $resolved = $resolvedItem->stockId
                        ? Stock::query()->whereKey($resolvedItem->stockId)->first()
                        : null;
                    $resolvedOk = (int) $resolvedItem->stockId !== (int) $lastUsedStock->id
                        && $resolved
                        && $resolved->stockCondition === Stock::CONDITION_GOOD
                        && $resolved->stockPool === Stock::POOL_AVAILABLE;
                } catch (ValidationException $e) {
                    $resolvedOk = true; // no good source → correctly refused
                }
                check('issue source never resolves a used/in_custody row', $resolvedOk);
            } catch (\Throwable $e) {
                check('issue source never resolves a used/in_custody row', false, $e->getMessage());
            }

            // 3) Return the custodied qty as good → it becomes issuable again.
            if ($lastAssignment) {
                $custodyService->returnQty(
                    $lastAssignment->fresh(),
                    1.0,
                    (int) $lastAssignment->sectorId,
                    $userId,
                    false,
                    Stock::CONDITION_GOOD,
                    Stock::POOL_AVAILABLE
                );
                $returned = Stock::query()
                    ->where('productId', $lastUsedStock->productId)
                    ->where('sectorId', $lastAssignment->sectorId)
                    ->where('stockCondition', Stock::CONDITION_GOOD)
                    ->where('stockPool', Stock::POOL_AVAILABLE)
                    ->where('availableQty', '>', 0)
                    ->exists();
                check('returned-as-good stock issuable again', $returned);
            } else {
                skip('return-to-good reissue', 'no custody assignment');
            }
        } else {
            skip('reissue ban checks', 'no prior issue produced used stock');
        }

        // ------------------------------------------------------------------
        // Reversal closes custody and restores source stock
        // ------------------------------------------------------------------
        echo "\n== reversal ==\n";
        if ($reversalIssue) {
            $sourceBefore = Stock::query()->whereKey($reversalItem->stockId)->first();
            $issueService->reverse($reversalIssue->fresh(), $userId, 'verification reversal');
            $assignment = StockCustodyAssignment::query()
                ->where('sourceDocumentType', MaterialIssue::class)
                ->where('sourceDocumentId', $reversalIssue->id)
                ->latest('id')->first();
            check('reversal: custody assignment closed',
                $assignment && $assignment->status === 'returned' && (float) $assignment->returnedQty >= (float) $assignment->assignedQty,
                $assignment ? "status={$assignment->status} returned={$assignment->returnedQty}/{$assignment->assignedQty}" : 'none');
            $revTypes = StockLedger::query()
                ->where('documentType', MaterialIssue::class)
                ->where('documentId', $reversalIssue->id)
                ->pluck('transactionType')->all();
            check('reversal: issue_reversal_out/in ledger rows',
                in_array('issue_reversal_out', $revTypes, true) && in_array('issue_reversal_in', $revTypes, true),
                'types=' . implode(',', $revTypes));
            $sourceAfter = Stock::query()->whereKey($reversalItem->stockId)->first();
            check('reversal: source stock restored',
                $sourceBefore && $sourceAfter && abs((float) $sourceAfter->quantity - ((float) $sourceBefore->quantity + 1.0)) < 0.0001,
                "before={$sourceBefore->quantity} after=" . ($sourceAfter->quantity ?? 'null'));
        } else {
            skip('reversal checks', 'no issued document to reverse');
        }

        throw new RollbackAll();
    });
} catch (RollbackAll) {
    // Expected — everything above is rolled back.
}

echo "\n==========================================\n";
echo "PASS={$pass}  FAIL={$fail}  SKIP={$skip}\n";
exit($fail > 0 ? 1 : 0);
