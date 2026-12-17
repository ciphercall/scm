<?php

namespace App\Services;

use App\Models\ProductRequestItem;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * Two read-only reports on one page:
 *
 *  1. Transfer justification — one row per stock transfer line: WHY it was
 *     transferred (product request / quarantine-recheck / manual), how much was
 *     in the request or quarantine line, how much this transfer moves, and how
 *     much has been transferred against that request/quarantine line in total.
 *
 *  2. Quarantine decision — one row per quarantine entry: what was decided for
 *     each product in it (repair / scrap / wastage / return_to_stock) and which
 *     lines are still pending a decision.
 */
class QuarantineJustificationReportService
{
    /** Transfers in these statuses do not count as "transferred against" a source line. */
    private const NOT_COUNTED_TRANSFER_STATUSES = ['cancelled', 'rejected'];

    private const EPS = 0.0001;

    public function __construct(private QuarantineSourceDisplayResolver $sourceDisplayResolver)
    {
    }

    /* ------------------------------------------------------------------ */
    /* 1. Transfer justification                                           */
    /* ------------------------------------------------------------------ */

    public function transferJustification(Builder $transferScope, Closure $itemFilter, int $page, int $perPage): array
    {
        $items = StockTransferItem::query()
            ->whereIn('transferId', (clone $transferScope)->select('id'));

        $itemFilter($items);

        $summary = $this->transferSummary(clone $items);

        $paginator = (clone $items)->orderByDesc('id')->paginate($perPage, ['*'], 'page', $page);
        $pageItems = $paginator->getCollection();
        $pageItems->load(['product', 'unit']);

        $transfers = StockTransfer::query()
            ->whereIn('id', $pageItems->pluck('transferId')->unique()->all())
            ->with(['fromSector:id,name', 'toSector:id,name', 'productRequest:id,requestNo', 'quarantine:id,entryNo'])
            ->get()
            ->keyBy('id');

        $requestItems = ProductRequestItem::query()
            ->whereIn('id', $pageItems->pluck('requestItemId')->filter()->unique()->all())
            ->get()
            ->keyBy('id');

        $quarantineItems = QuarantineItem::query()
            ->whereIn('id', $pageItems->pluck('quarantineItemId')->filter()->unique()->all())
            ->get()
            ->keyBy('id');

        $quarantineEntries = QuarantineEntry::query()
            ->whereIn('id', $quarantineItems->pluck('quarantineEntryId')->unique()->all())
            ->get(['id', 'entryNo', 'status'])
            ->keyBy('id');

        // Totals are over ALL non-cancelled transfers, not just the filtered/paged ones.
        $requestTotals = $this->transferredTotals('requestItemId', $requestItems->keys()->all());
        $quarantineTotals = $this->transferredTotals('quarantineItemId', $quarantineItems->keys()->all());

        $rows = $pageItems->map(function (StockTransferItem $item) use (
            $transfers, $requestItems, $quarantineItems, $quarantineEntries, $requestTotals, $quarantineTotals
        ) {
            /** @var StockTransfer|null $transfer */
            $transfer = $transfers->get($item->transferId);
            $sourceType = $this->sourceType($item, $transfer);

            $source = null;
            if ($sourceType === 'request') {
                $ri = $requestItems->get($item->requestItemId);
                $tot = $requestTotals->get($item->requestItemId);
                $approvedBase = $ri ? (float) ($ri->approvedQty ?? $ri->requestedQty ?? 0) : null;

                $source = [
                    'type' => 'request',
                    'reference' => $transfer?->productRequest?->requestNo,
                    'requestId' => $transfer?->requestId,
                    'requestedQty' => $ri ? (float) $ri->requestedQty : null,
                    'approvedQty' => $ri && $ri->approvedQty !== null ? (float) $ri->approvedQty : null,
                    'sourceQty' => $approvedBase,
                    'itemStatus' => $ri?->status,
                    'totalTransferred' => $tot ? (float) $tot->planned : 0.0,
                ];
            } elseif ($sourceType === 'quarantine') {
                $qi = $quarantineItems->get($item->quarantineItemId);
                $entry = $qi ? $quarantineEntries->get($qi->quarantineEntryId) : $transfer?->quarantine;
                $tot = $quarantineTotals->get($item->quarantineItemId);

                $source = [
                    'type' => 'quarantine',
                    'reference' => $entry?->entryNo,
                    'entryId' => $entry?->id,
                    'sourceQty' => $qi ? (float) $qi->quantity : null,
                    'decision' => $qi?->decision,
                    'condition' => $qi?->condition,
                    'isTransferAble' => $qi?->isTransferAble,
                    'totalTransferred' => $tot ? (float) $tot->planned : 0.0,
                ];
            }

            $sourceQty = $source['sourceQty'] ?? null;
            $total = $source['totalTransferred'] ?? null;

            return [
                'id' => (int) $item->id,
                'transferId' => (int) $item->transferId,
                'transferNo' => $transfer?->transferNo,
                'transferDate' => $this->date($transfer?->transferDate),
                'transferStatus' => $transfer?->status,
                'itemStatus' => $item->status,
                'transferType' => $transfer?->transferType,
                'transferFor' => $item->transferFor,
                'transferReason' => $transfer?->transferReason,
                'transferRemarks' => $transfer?->remarks,
                'itemRemarks' => $item->remarks,
                'fromSectorName' => $transfer?->fromSector?->name,
                'toSectorName' => $transfer?->toSector?->name,

                'productId' => (int) $item->productId,
                'productName' => $item->product?->productName,
                'productSku' => $item->product?->productId,
                'batchNo' => $item->batchNo,
                'stockCondition' => $item->stockCondition,
                'uom' => $item->unit?->name,

                'sourceType' => $sourceType,
                'source' => $source,

                'plannedQty' => (float) $item->requestedQty,
                'dispatchedQty' => (float) $item->dispatchedQty,
                'receivedQty' => (float) $item->receivedQty,
                'varianceQty' => (float) $item->varianceQty,

                'remainingQty' => $sourceQty !== null ? round(max(0, $sourceQty - (float) $total), 4) : null,
                'coverage' => $this->coverage($sourceQty, $total),
            ];
        })->values()->all();

        return [
            'rows' => $rows,
            'summary' => $summary,
            'pagination' => $this->pagination($paginator),
        ];
    }

    private function transferSummary(Builder $items): array
    {
        $lines = $items->get(['id', 'transferId', 'requestItemId', 'quarantineItemId', 'requestedQty', 'receivedQty']);

        $transfers = StockTransfer::query()
            ->whereIn('id', $lines->pluck('transferId')->unique()->all())
            ->get(['id', 'requestId', 'quarantineId'])
            ->keyBy('id');

        $by = ['request' => 0, 'quarantine' => 0, 'manual' => 0];
        foreach ($lines as $line) {
            $by[$this->sourceType($line, $transfers->get($line->transferId))]++;
        }

        return [
            'lines' => $lines->count(),
            'transfers' => $lines->pluck('transferId')->unique()->count(),
            'plannedQty' => round((float) $lines->sum('requestedQty'), 4),
            'receivedQty' => round((float) $lines->sum('receivedQty'), 4),
            'bySource' => $by,
        ];
    }

    /** request > quarantine > manual. */
    private function sourceType($item, $transfer): string
    {
        if (! empty($item->requestItemId) || ! empty($transfer?->requestId)) {
            return 'request';
        }
        if (! empty($item->quarantineItemId) || ! empty($transfer?->quarantineId)) {
            return 'quarantine';
        }

        return 'manual';
    }

    /** @param 'requestItemId'|'quarantineItemId' $column internal constant, never user input */
    private function transferredTotals(string $column, array $ids): Collection
    {
        if (empty($ids)) {
            return collect();
        }

        return StockTransferItem::query()
            ->whereIn($column, $ids)
            ->whereIn('transferId', StockTransfer::query()->whereNotIn('status', self::NOT_COUNTED_TRANSFER_STATUSES)->select('id'))
            ->selectRaw("\"{$column}\" as k, SUM(\"requestedQty\") as planned, SUM(\"dispatchedQty\") as dispatched, SUM(\"receivedQty\") as received")
            ->groupBy($column)
            ->get()
            ->keyBy('k');
    }

    private function coverage(?float $sourceQty, ?float $total): ?string
    {
        if ($sourceQty === null || $total === null) {
            return null;
        }
        if ($total <= self::EPS) {
            return 'none';
        }
        if ($total + self::EPS < $sourceQty) {
            return 'partial';
        }

        return $total > $sourceQty + self::EPS ? 'over' : 'full';
    }

    /* ------------------------------------------------------------------ */
    /* 2. Quarantine decision                                              */
    /* ------------------------------------------------------------------ */

    /**
     * @param  Builder  $entryScope     QuarantineEntry query with company/sector/date/source/status scoping
     * @param  Closure  $itemFilter     applies item-level filters to a QuarantineItem query
     * @param  string   $decisionState  all | pending (has undecided lines) | decided (nothing pending)
     */
    public function decisions(Builder $entryScope, Closure $itemFilter, string $decisionState, int $page, int $perPage): array
    {
        $entries = (clone $entryScope)->whereHas('items', fn ($q) => $itemFilter($q));

        if ($decisionState === 'pending') {
            $entries->whereHas('items', function ($q) use ($itemFilter) {
                $itemFilter($q);
                $q->where('decision', 'pending');
            });
        } elseif ($decisionState === 'decided') {
            $entries->whereDoesntHave('items', function ($q) use ($itemFilter) {
                $itemFilter($q);
                $q->where('decision', 'pending');
            });
        }

        $summary = $this->decisionSummary($entries, $itemFilter);

        $paginator = (clone $entries)
            ->with([
                'company:id,nameEn',
                'sector:id,name',
                'quarantineSector:id,name',
                'items' => function ($q) use ($itemFilter) {
                    $itemFilter($q);
                    $q->with(['product:id,productName,productId', 'unit:id,name', 'decider:id,name'])->orderBy('id');
                },
            ])
            ->orderByDesc('id')
            ->paginate($perPage, ['*'], 'page', $page);

        $pageEntries = $paginator->getCollection();
        $this->sourceDisplayResolver->apply($pageEntries->all());

        $transferred = $this->transferredTotals(
            'quarantineItemId',
            $pageEntries->flatMap(fn ($e) => $e->items->pluck('id'))->all()
        );

        $rows = $pageEntries->map(function (QuarantineEntry $entry) use ($transferred) {
            $byDecision = ['pending' => 0.0, 'repair' => 0.0, 'scrap' => 0.0, 'wastage' => 0.0, 'return_to_stock' => 0.0];
            $count = ['pending' => 0, 'decided' => 0];

            $items = $entry->items->map(function (QuarantineItem $item) use (&$byDecision, &$count, $transferred) {
                $decision = $item->decision ?: 'pending';
                $qty = (float) $item->quantity;

                $byDecision[$decision] = ($byDecision[$decision] ?? 0) + $qty;
                $count[$decision === 'pending' ? 'pending' : 'decided']++;

                return [
                    'id' => (int) $item->id,
                    'productId' => (int) $item->productId,
                    'productName' => $item->product?->productName,
                    'productSku' => $item->product?->productId,
                    'batchNo' => $item->batchNo,
                    'quantity' => $qty,
                    'uom' => $item->unit?->name,
                    'condition' => $item->condition,
                    'isTransferAble' => $item->isTransferAble,
                    'decision' => $decision,
                    'decisionQty' => (float) ($item->decisionQty ?? 0),
                    'decisionRemarks' => $item->decisionRemarks,
                    'decidedByName' => $item->decider?->name,
                    'decidedAt' => $this->dateTime($item->decidedAt),
                    'remarks' => $item->remarks,
                    'transferredQty' => (float) ($transferred->get($item->id)?->planned ?? 0),
                ];
            })->values()->all();

            return [
                'id' => (int) $entry->id,
                'entryNo' => $entry->entryNo,
                'entryDate' => $this->date($entry->entryDate),
                'status' => $entry->status,
                'source' => $entry->source,
                'sourceDisplayName' => $entry->sourceDisplayName ?? $entry->sourceReference,
                'companyName' => $entry->company?->nameEn,
                'sectorName' => $entry->sector?->name,
                'quarantineSectorName' => $entry->quarantineSector?->name,
                'reviewedAt' => $this->dateTime($entry->reviewedAt),
                'pendingCount' => $count['pending'],
                'decidedCount' => $count['decided'],
                'qtyByDecision' => array_map(fn ($v) => round($v, 4), $byDecision),
                'items' => $items,
            ];
        })->values()->all();

        return [
            'rows' => $rows,
            'summary' => $summary,
            'pagination' => $this->pagination($paginator),
        ];
    }

    private function decisionSummary(Builder $entries, Closure $itemFilter): array
    {
        $base = fn () => QuarantineItem::query()
            ->whereIn('quarantineEntryId', (clone $entries)->select('id'))
            ->tap(fn ($q) => $itemFilter($q));

        $agg = $base()
            ->selectRaw('decision, COUNT(*) as items, SUM(quantity) as qty')
            ->groupBy('decision')
            ->get()
            ->keyBy('decision');

        $of = fn (string $d) => [
            'items' => (int) ($agg->get($d)?->items ?? 0),
            'qty' => round((float) ($agg->get($d)?->qty ?? 0), 4),
        ];

        return [
            'entries' => (clone $entries)->count(),
            'entriesWithPending' => $base()->where('decision', 'pending')->distinct()->count('quarantineEntryId'),
            'pending' => $of('pending'),
            'repair' => $of('repair'),
            'scrap' => $of('scrap'),
            'wastage' => $of('wastage'),
            'return_to_stock' => $of('return_to_stock'),
        ];
    }

    /* ------------------------------------------------------------------ */
    /* helpers                                                             */
    /* ------------------------------------------------------------------ */

    private function pagination($paginator): array
    {
        return [
            'page' => $paginator->currentPage(),
            'perPage' => $paginator->perPage(),
            'total' => $paginator->total(),
            'lastPage' => max(1, $paginator->lastPage()),
        ];
    }

    private function date($value): ?string
    {
        return $value ? substr((string) $value, 0, 10) : null;
    }

    private function dateTime($value): ?string
    {
        return $value ? (string) $value : null;
    }
}
