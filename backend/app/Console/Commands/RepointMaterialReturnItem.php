<?php

namespace App\Console\Commands;

use App\Models\{MaterialIssue, MaterialIssueItem, MaterialReturn, MaterialReturnItem, Stock, StockCustodyAssignment, StockLedger};
use App\Services\{MaterialReturnService, StockService};
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Re-points an already accepted material return line from the issue item it was
 * wrongly attached to, to the issue item the stock really came from, and
 * replays the side effects accept() would have applied:
 *   - material_issue_items.returnedQty (old item -qty, target item +qty)
 *   - restocked unit moves from the batchless row into the target item's batch
 *   - in-custody (used) stock row is reduced and the custody assignment drained
 *
 * Dry run by default: everything runs inside a transaction that is rolled back
 * unless --apply is given. Good-condition lines only.
 *
 *   php artisan scm:repoint-return-item 2578 19779            # dry run
 *   php artisan scm:repoint-return-item 2578 19779 --apply    # write
 */
class RepointMaterialReturnItem extends Command
{
    protected $signature = 'scm:repoint-return-item
        {returnItemId : material_return_items.id to fix}
        {targetIssueItemId : material_issue_items.id the stock really came from}
        {--apply : Write the changes (default is a dry run that rolls back)}';

    protected $description = 'Re-point a completed material return line to the correct issue item and replay stock/custody effects';

    public function handle(MaterialReturnService $returns, StockService $stockService): int
    {
        $apply = (bool) $this->option('apply');

        DB::beginTransaction();

        try {
            $item = MaterialReturnItem::query()->lockForUpdate()->findOrFail((int) $this->argument('returnItemId'));
            $return = MaterialReturn::query()->lockForUpdate()->findOrFail((int) $item->returnId);
            $target = MaterialIssueItem::query()->lockForUpdate()->with('issue')->findOrFail((int) $this->argument('targetIssueItemId'));
            $old = MaterialIssueItem::query()->lockForUpdate()->with('issue')->findOrFail((int) $item->issueItemId);

            $qty = (float) $item->acceptedQty;
            $baseQty = (float) ($item->baseQuantity ?: $qty);
            $userId = (int) ($return->acceptedBy ?: $return->createdBy);

            $restockKey = sprintf('material_return:%d:item:%d:restock', $return->id, $item->id);
            $usedReduceKey = sprintf('material_return:%d:item:%d:used_reduce', $return->id, $item->id);

            // ---- guards ------------------------------------------------------
            $this->guard($item->status === 'restocked' && $qty > 0, 'Return line is not an accepted/restocked line.');
            $this->guard(in_array($return->status, ['accepted', 'completed'], true), 'Return is not accepted/completed.');
            $this->guard($item->condition === 'good', 'Only good-condition lines are supported (damaged lines go to quarantine).');
            $this->guard((int) $item->issueItemId !== (int) $target->id, 'Line already points at the target issue item.');
            $this->guard((int) $target->productId === (int) $item->productId, 'Target issue item is a different product.');
            $this->guard(
                $target->issue && $old->issue
                    && $target->issue->issueType === $old->issue->issueType
                    && (int) $target->issue->issueTypeId === (int) $old->issue->issueTypeId,
                'Target issue is not for the same holder (type/id) as the current issue.'
            );
            $this->guard(
                (float) $target->issuedQty - (float) ($target->returnedQty ?? 0) >= $qty,
                'Target issue item does not have enough un-returned quantity.'
            );
            $this->guard(
                !StockLedger::query()->where('sourceKey', $usedReduceKey)->exists(),
                'A used-stock reduction was already journaled for this line (' . $usedReduceKey . '). Needs manual review.'
            );

            $restock = StockLedger::query()->where('sourceKey', $restockKey)->first();
            $this->guard($restock && $restock->stockId, 'Original restock ledger row not found (' . $restockKey . ').');

            $this->line('--- BEFORE ---');
            $this->snapshot($old, $target, $restock->stockId);

            // ---- 1. issue item returned quantities ---------------------------
            DB::table('material_issue_items')->where('id', $old->id)
                ->update(['returnedQty' => max(0, (float) ($old->returnedQty ?? 0) - $qty)]);
            DB::table('material_issue_items')->where('id', $target->id)
                ->update(['returnedQty' => (float) ($target->returnedQty ?? 0) + $qty]);

            // ---- 2. move the restocked unit into the target batch -------------
            $stockService->removeStock([
                'stockId'         => (int) $restock->stockId,
                'quantity'        => $baseQty,
                'transactionType' => 'adjustment_out',
                'referenceNo'     => $return->returnNo,
                'documentType'    => MaterialReturn::class,
                'documentId'      => $return->id,
                'createdBy'       => $userId,
                'usage'           => 'issue',
            ]);

            $newStock = $stockService->addStock([
                'productId'        => $item->productId,
                'companyId'        => $return->companyId,
                'sectorId'         => (int) $return->sectorId,
                'departmentId'     => $return->departmentId,
                'projectId'        => $return->projectId,
                'quantity'         => $qty,
                'uomId'            => $item->uomId,
                'usage'            => 'issue',
                'unitCost'         => (float) $item->unitCost,
                'referenceNo'      => $return->returnNo,
                'documentType'     => MaterialReturn::class,
                'documentId'       => $return->id,
                'createdBy'        => $userId,
                'lastMovementType' => 'material_return_restock',
                'batchNo'          => $target->batchNo,
                'lotNo'            => $target->lotNo,
                'serialNo'         => $item->serialNo,
                'stockCondition'   => Stock::CONDITION_GOOD,
                'stockPool'        => Stock::POOL_AVAILABLE,
                'status'           => 'available',
                'transactionType'  => 'return_in',
                'sourceKey'        => $restockKey . ':repoint',
                'returnTypeId'     => $return->returnTypeId,
                'flockId'          => $return->flockId,
                'vehicleId'        => $return->vehicleId,
                'employeeId'       => $return->employeeId,
            ]);

            // ---- 3. fix the return line + its issue links ----------------------
            $item->update([
                'issueItemId' => $target->id,
                'batchNo'     => $target->batchNo,
                'lotNo'       => $target->lotNo,
            ]);

            $oldIssueStillUsed = MaterialReturnItem::query()
                ->where('returnId', $return->id)
                ->where('id', '!=', $item->id)
                ->whereHas('issueItem', fn ($q) => $q->where('issueId', $old->issueId))
                ->exists();

            if (!$oldIssueStillUsed && (int) $return->issueId !== (int) $old->issueId) {
                DB::table('material_return_issues')
                    ->where('materialReturnId', $return->id)
                    ->where('issueId', $old->issueId)
                    ->delete();
            }

            $hasTargetLink = DB::table('material_return_issues')
                ->where('materialReturnId', $return->id)
                ->where('issueId', $target->issueId)
                ->exists();
            if (!$hasTargetLink) {
                DB::table('material_return_issues')->insert([
                    'materialReturnId' => $return->id,
                    'issueId'          => $target->issueId,
                    'created_at'       => now(),
                    'updated_at'       => now(),
                ]);
            }

            // ---- 4. replay used-stock reduction + custody drain ---------------
            $fresh = MaterialReturnItem::query()->with('issueItem')->findOrFail($item->id);
            $reduced = $returns->replayCustodyForItem($fresh, $return->fresh(), $userId);
            $this->guard($reduced > 0, 'Used/in-custody stock row was not found or empty - nothing to reduce. Rolling back.');

            $this->line('--- AFTER ---');
            $this->snapshot($old->fresh(), $target->fresh(), $newStock->id ?? null);
            $this->warn('Check the product_serials row for serial "' . $item->serialNo . '": its stock/batch pointer should now be stock row #' . ($newStock->id ?? '?') . '.');

            if ($apply) {
                DB::commit();
                $this->info('APPLIED.');
            } else {
                DB::rollBack();
                $this->info('DRY RUN - rolled back. Re-run with --apply to write.');
            }

            return self::SUCCESS;
        } catch (\Throwable $e) {
            DB::rollBack();
            $this->error('Rolled back: ' . $e->getMessage());

            return self::FAILURE;
        }
    }

    private function guard(bool $ok, string $message): void
    {
        if (!$ok) {
            throw new \RuntimeException($message);
        }
    }

    private function snapshot(MaterialIssueItem $old, MaterialIssueItem $target, $restockStockId): void
    {
        $this->table(
            ['issue item', 'issue id', 'issuedQty', 'returnedQty'],
            [
                ['old #' . $old->id, $old->issueId, $old->issuedQty, DB::table('material_issue_items')->where('id', $old->id)->value('returnedQty')],
                ['target #' . $target->id, $target->issueId, $target->issuedQty, DB::table('material_issue_items')->where('id', $target->id)->value('returnedQty')],
            ]
        );

        $assignments = StockCustodyAssignment::query()
            ->where('sourceDocumentType', MaterialIssue::class)
            ->where('sourceDocumentId', $target->issueId)
            ->where('productId', $target->productId)
            ->get(['id', 'stockId', 'batchNo', 'assignedQty', 'returnedQty', 'status'])
            ->map(fn ($a) => $a->toArray())
            ->all();
        $this->line('Target issue custody assignments:');
        $this->table(['id', 'stockId', 'batchNo', 'assignedQty', 'returnedQty', 'status'], $assignments);

        $stockIds = array_filter([$target->usedStockId, $restockStockId]);
        if ($stockIds) {
            $rows = DB::table('stocks')->whereIn('id', $stockIds)
                ->get(['id', 'stockPool', 'stockCondition', 'batchNo', 'quantity', 'availableQty'])
                ->map(fn ($r) => (array) $r)->all();
            $this->line('Stock rows (used/in-custody + restock row):');
            $this->table(['id', 'stockPool', 'stockCondition', 'batchNo', 'quantity', 'availableQty'], $rows);
        }
    }
}
