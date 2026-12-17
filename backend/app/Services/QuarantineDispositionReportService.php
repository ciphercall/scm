<?php

namespace App\Services;

use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\QuarantineReturnItem;
use App\Models\RepairOrder;
use App\Models\ScrapSale;
use App\Models\Wastage;
use App\Models\RepairOrderItem;
use App\Services\QuarantineSourceDisplayResolver;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * Tracks every quarantine item that was decided as repair / scrap / wastage
 * and reports where it currently sits downstream:
 *
 *   repair  -> repair_orders.status   (matched exactly via repair_order_items.quarantineItemId)
 *   scrap   -> scrap_sales.status     (matched via scrap_sales.quarantineEntryIds + product/batch)
 *   wastage -> wastages.status        (matched via wastage_items.quarantineEntryId + product/stock)
 *   return_to_stock -> quarantine_return_items (matched exactly via quarantineItemId):
 *                      awaiting_return / partially_returned / returned
 *
 * An item with no downstream document yet has stage "not_created".
 * When several documents match one item, the latest non-cancelled one wins;
 * if every match is cancelled, the latest cancelled one is shown.
 */
class QuarantineDispositionReportService
{
    public const TABS = ['repair', 'scrap', 'wastage', 'return_to_stock'];
    public const NOT_CREATED = 'not_created';

    /** Ordered stage lists (drive the status chips and zero-filled counts). */
    private const STAGES = [
        'repair' => ['not_created', 'draft', 'pending_approval', 'approved', 'in_repair', 'completed', 'returned_to_stock', 'failed', 'cancelled'],
        'scrap' => ['not_created', 'draft', 'confirmed', 'delivered', 'paid', 'cancelled'],
        'wastage' => ['not_created', 'draft', 'pending_approval', 'approved', 'disposed', 'cancelled'],
        'return_to_stock' => ['awaiting_return', 'partially_returned', 'returned'],
    ];

    public const OVERVIEW_HIDDEN = [
    'repair'  => ['completed', 'failed', 'cancelled'],
    'scrap'   => ['paid', 'cancelled'],
    'wastage' => ['disposed', 'cancelled'],
];


public const HOLD_STATUSES = [
    'pendingReviewQty' => 'pending_review',
    'underReviewQty' => 'under_review',
    'cancelledQty' => 'cancelled',
];

    public function __construct(private QuarantineSourceDisplayResolver $sourceDisplayResolver)
    {
    }

    /**
     * @param  Builder  $entryQuery  QuarantineEntry query already carrying company/sector/date/source scoping
     * @param  Closure  $itemFilter  receives a QuarantineItem query and applies item-level filters
     */
    public function report(Builder $entryQuery, Closure $itemFilter, string $tab, ?string $stage, int $page, int $perPage): array
    {
        $items = QuarantineItem::query()
            ->whereIn('decision', self::TABS)
            ->whereIn('quarantineEntryId', (clone $entryQuery)->select('id'));

        $itemFilter($items);

        $rows = $items->get(['id', 'quarantineEntryId', 'productId', 'stockId', 'quantity', 'decisionQty', 'totalCost', 'batchNo', 'decision']);
        $byDecision = $rows->groupBy('decision');
        $byDecision = $this->withRepairFailures($rows->groupBy('decision'));

        // itemId => ['stage' => string, 'document' => ?array]
        $resolved = [];
        $resolved += $this->resolveRepair($byDecision->get('repair', collect()));
        $resolved += $this->resolveScrap($byDecision->get('scrap', collect()));
        $resolved += $this->resolveWastage($byDecision->get('wastage', collect()));
        $resolved += $this->resolveReturns($byDecision->get('return_to_stock', collect()));

        $stageOf = fn ($row) => $resolved[$row->id]['stage'] ?? $this->defaultStage($row->decision);

        // ---- summary for all three tabs (ignores the stage filter) ----
        // $summary = [];
        // foreach (self::TABS as $t) {
        //     $tabRows = $byDecision->get($t, collect());
        //     $byStage = array_fill_keys(self::STAGES[$t], 0);

        //     foreach ($tabRows as $row) {
        //         $s = $stageOf($row);
        //         $byStage[$s] = ($byStage[$s] ?? 0) + 1;
        //     }

        //     $summary[$t] = [
        //         'items' => $tabRows->count(),
        //         'products' => $tabRows->pluck('productId')->unique()->count(),
        //         'quantity' => round((float) $tabRows->sum('quantity'), 4),
        //         'value' => round((float) $tabRows->sum('totalCost'), 2),
        //         'byStage' => $byStage,
        //     ];
        // }
        $summary = $this->buildSummary($byDecision, $stageOf);

        // ---- active tab, optional stage filter, manual pagination ----
       $tabRows = $byDecision->get($tab, collect())
            ->sortByDesc(fn ($r) => $r->quarantineItemId ?? $r->id)->values();

        if ($stage && $stage !== 'all') {
            $tabRows = $tabRows->filter(fn ($row) => $stageOf($row) === $stage)->values();
        }

        $total = $tabRows->count();
        $pageRows = $tabRows->forPage($page, $perPage)->values();

        return [
            'rows' => $this->hydrate($pageRows, $resolved),
            'summary' => $summary,
            'pagination' => [
                'page' => $page,
                'perPage' => $perPage,
                'total' => $total,
                'lastPage' => max(1, (int) ceil($total / max(1, $perPage))),
            ],
        ];
    }

    private function buildSummary(Collection $byDecision, Closure $stageOf): array
    {
        $summary = [];
        foreach (self::TABS as $t) {
            $tabRows = $byDecision->get($t, collect());
            $byStage = array_fill_keys(self::STAGES[$t], 0);

            foreach ($tabRows as $row) {
                $s = $stageOf($row);
                $byStage[$s] = ($byStage[$s] ?? 0) + 1;
            }

            $summary[$t] = [
                'items' => $tabRows->count(),
                'products' => $tabRows->pluck('productId')->unique()->count(),
                'quantity' => round((float) $tabRows->sum('quantity'), 4),
                'value' => round((float) $tabRows->sum('totalCost'), 2),
                'byStage' => $byStage,
            ];
        }

        return $summary;
    }

    /* ------------------------------------------------------------------ */
    /* hydrate page rows with display data                                 */
    /* ------------------------------------------------------------------ */

    private function hydrate(Collection $pageRows, array $resolved): array
    {
        if ($pageRows->isEmpty()) {
            return [];
        }

        $items = QuarantineItem::query()
            ->whereIn('id', $pageRows->map(fn ($r) => $r->quarantineItemId ?? $r->id)->unique()->all())
            ->with(['product:id,productName,productId', 'unit:id,name', 'decider:id,name'])
            ->get()
            ->keyBy('id');

        $entries = QuarantineEntry::query()
            ->whereIn('id', $pageRows->pluck('quarantineEntryId')->unique()->all())
            ->with(['company:id,nameEn', 'sector:id,name', 'quarantineSector:id,name'])
            ->get()
            ->keyBy('id');

        $this->sourceDisplayResolver->apply(array_values($entries->all()));

        return $pageRows->map(function ($row) use ($items, $entries, $resolved) {
            $item  = $items->get($row->quarantineItemId ?? $row->id) ?? $row;
            $entry = $entries->get($row->quarantineEntryId);
            $state = $resolved[$row->id] ?? ['stage' => $this->defaultStage($row->decision), 'document' => null,
             'id' => (int) $row->id,
            'fromRepairOrder' => $row->repairNo ?? null,];
            

            return [
                'id' => (int) $row->id,
                'entryId' => (int) $row->quarantineEntryId,
                'entryNo' => $entry?->entryNo,
                'entryDate' => $this->date($entry?->entryDate),
                'entryStatus' => $entry?->status,
                'source' => $entry?->source,
                'sourceDisplayName' => $entry?->sourceDisplayName ?? $entry?->sourceReference,
                'companyName' => $entry?->company?->nameEn,
                'sectorId' => $entry?->sectorId,
                'sectorName' => $entry?->sector?->name,
                'quarantineSectorName' => $entry?->quarantineSector?->name,

                'productId' => (int) $row->productId,
                'productName' => $item->product?->productName ?? null,
                'productSku' => $item->product?->productId ?? null,
                'stockId' => $row->stockId ? (int) $row->stockId : null,
                'batchNo' => $row->batchNo,
                'quantity' => (float) $row->quantity,
                'uom' => $item->unit?->name ?? null,
                'unitCost' => (float) ($item->unitCost ?? 0),
                'totalCost' => (float) $row->totalCost,
                'condition' => $item->condition ?? null,

                'decision' => $row->decision,
                'decisionRemarks' => $item->decisionRemarks ?? null,
                'decidedByName' => $item->decider?->name ?? null,
                'decidedAt' => $this->dateTime($item->decidedAt ?? null),

                'stage' => $state['stage'],
                'document' => $state['document'],
            ];
        })->all();
    }


    /**
 * Overview: only open items for repair/scrap/wastage (finished stages hidden),
 * plus how much has actually come back to stock.
 */
   public function overview(Builder $entryQuery, Closure $itemFilter, ?Closure $statusScope = null): array
    {
        $items = QuarantineItem::query()
            ->whereIn('decision', self::TABS)
            ->whereIn('quarantineEntryId', (clone $entryQuery)->select('id'));

        $itemFilter($items);

        $rows = $items->get(['id', 'quarantineEntryId', 'productId', 'stockId', 'quantity', 'decisionQty', 'totalCost', 'batchNo', 'decision']);
        $byDecision = $rows->groupBy('decision');
        $byDecision = $this->withRepairFailures($rows->groupBy('decision'));

        $resolved = [];
        $resolved += $this->resolveRepair($byDecision->get('repair', collect()));
        $resolved += $this->resolveScrap($byDecision->get('scrap', collect()));
        $resolved += $this->resolveWastage($byDecision->get('wastage', collect()));
        $resolved += $this->resolveReturns($byDecision->get('return_to_stock', collect()));

        $stageOf = fn ($row) => $resolved[$row->id]['stage'] ?? $this->defaultStage($row->decision);

        $agg = [];
        $keyOf = fn ($r) => (int) $r->productId . '|' . trim((string) $r->batchNo);
        $blank = fn ($r) => [
            'productId' => (int) $r->productId,
            'batchNo' => trim((string) $r->batchNo),
            'repairQty' => 0.0, 'scrapQty' => 0.0, 'wastageQty' => 0.0,
            'returnedQty' => 0.0, 'pendingReturnQty' => 0.0,
            'pendingReviewQty' => 0.0, 'underReviewQty' => 0.0, 'cancelledQty' => 0.0,
            'openValue' => 0.0,
            'repairStages' => [], 'scrapStages' => [], 'wastageStages' => [],
            '_itemId' => (int) ($r->quarantineItemId ?? $r->id),
        ];

        foreach (['repair', 'scrap', 'wastage'] as $t) {
            $hidden = self::OVERVIEW_HIDDEN[$t];

            foreach ($byDecision->get($t, collect()) as $r) {
                $st = $stageOf($r);
                if (in_array($st, $hidden, true)) {
                    continue;
                }

                $key = $keyOf($r);
                $agg[$key] ??= $blank($r);
                $agg[$key][$t . 'Qty'] += (float) $r->quantity;
                $agg[$key]['openValue'] += (float) $r->totalCost;
                $agg[$key][$t . 'Stages'][$st] = ($agg[$key][$t . 'Stages'][$st] ?? 0) + (float) $r->quantity;
            }
        }

        foreach ($byDecision->get('return_to_stock', collect()) as $r) {
            $key = $keyOf($r);
            $target = (float) ($r->decisionQty ?: $r->quantity);
            $back = (float) ($resolved[$r->id]['document']['returnedQty'] ?? 0);

            $agg[$key] ??= $blank($r);
            $agg[$key]['returnedQty'] += $back;
            $agg[$key]['pendingReturnQty'] += max(0, $target - $back);
        }

        // entries still waiting for review (and cancelled ones): items have no decision yet
        if ($statusScope) {
            foreach (self::HOLD_STATUSES as $field => $status) {
                $q = QuarantineItem::query()
                    ->whereIn('quarantineEntryId', $statusScope($status)->select('id'));

                // pending/under review: only lines not decided yet (decided lines are already in repair/scrap/wastage)
                if ($status !== 'cancelled') {
                    $q->where(fn ($w) => $w->where('decision', 'pending')->orWhereNull('decision'));
                }

                $itemFilter($q);

                foreach ($q->get(['id', 'productId', 'quantity', 'batchNo']) as $r) {
                    $key = $keyOf($r);
                    $agg[$key] ??= $blank($r);
                    $agg[$key][$field] += (float) $r->quantity;
                }
            }
        }

        $lookup = QuarantineItem::query()
            ->whereIn('id', collect($agg)->pluck('_itemId')->all())
            ->with(['product:id,productName,productId', 'unit:id,name'])
            ->get()
            ->keyBy('id');

        $out = collect($agg)
            ->map(function ($a) use ($lookup) {
                $item = $lookup->get($a['_itemId']);
                unset($a['_itemId']);

                $a['productName'] = $item?->product?->productName;
                $a['productSku'] = $item?->product?->productId;
                $a['uom'] = $item?->unit?->name;
                $a['openQty'] = $a['repairQty'] + $a['scrapQty'] + $a['wastageQty'];
                $a['quarantineQty'] = $a['openQty'] + $a['pendingReturnQty'] + $a['pendingReviewQty'] + $a['underReviewQty'];

                foreach (['repairQty', 'scrapQty', 'wastageQty', 'returnedQty', 'pendingReturnQty', 'pendingReviewQty', 'underReviewQty', 'cancelledQty', 'openQty', 'quarantineQty'] as $f) {
                    $a[$f] = round($a[$f], 4);
                }
                $a['openValue'] = round($a['openValue'], 2);

                return $a;
            })
            ->filter(fn ($a) => $a['quarantineQty'] > 0 || $a['returnedQty'] > 0 || $a['cancelledQty'] > 0)
            ->sortBy(fn ($a) => mb_strtolower((string) $a['productName']))
            ->values();

        $sum = fn (string $f) => round((float) $out->sum($f), 4);

        return [
            'sections' => [
                'totals' => [
                    'products' => $out->pluck('productId')->unique()->count(),
                    'repairQty' => $sum('repairQty'),
                    'scrapQty' => $sum('scrapQty'),
                    'wastageQty' => $sum('wastageQty'),
                    'openQty' => $sum('openQty'),
                    'quarantineQty' => $sum('quarantineQty'),
                    'pendingReviewQty' => $sum('pendingReviewQty'),
                    'underReviewQty' => $sum('underReviewQty'),
                    'cancelledQty' => $sum('cancelledQty'),
                    'returnedQty' => $sum('returnedQty'),
                    'openValue' => round((float) $out->sum('openValue'), 2),
                ],
                'rows' => $out->all(),
            ],
            'summary' => $this->buildSummary($byDecision, $stageOf),
        ];
    }
    /* ------------------------------------------------------------------ */
    /* repair                                                              */
    /* ------------------------------------------------------------------ */

    private function resolveRepair(Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $ids = $items->pluck('id')->all();

        $orders = RepairOrder::query()
            ->whereHas('items', fn ($q) => $q->whereIn('quarantineItemId', $ids))
            ->with(['items' => fn ($q) => $q->whereIn('quarantineItemId', $ids)])
            ->get();

        $candidates = [];
        foreach ($orders as $order) {
            foreach ($order->items as $repairItem) {
                $candidates[(int) $repairItem->quarantineItemId][] = [
                    'id' => (int) $order->id,
                    'stage' => (string) $this->attr($order, 'status'),
                    'document' => [
                        'type' => 'repair_order',
                        'id' => (int) $order->id,
                        'no' => $this->attr($order, 'repairNo'),
                        'status' => $this->attr($order, 'status'),
                        'date' => $this->date($this->attr($order, 'repairDate')),
                        'repairType' => $this->attr($order, 'repairType'),
                        'quantity' => (float) ($this->attr($repairItem, 'quantity') ?? 0),
                        'repairOutcome' => $this->attr($repairItem, 'repairOutcome'),
                        'repairedQty' => (float) ($this->attr($repairItem, 'repairedQty') ?? 0),
                        'failedQty' => (float) ($this->attr($repairItem, 'failedQty') ?? 0),
                        // split of the failed units by where they were routed
                        'scrapQty' => (float) ($this->attr($repairItem, 'failedQty') ?? 0) > 0
                            && $this->attr($repairItem, 'failedDisposition') === 'scrap_sale'
                            ? (float) $this->attr($repairItem, 'failedQty') : 0,
                        'wastageQty' => (float) ($this->attr($repairItem, 'failedQty') ?? 0) > 0
                            && in_array($this->attr($repairItem, 'failedDisposition'), [null, '', 'wastage'], true)
                            ? (float) $this->attr($repairItem, 'failedQty') : 0,
                        'returnedToSectorQty' => (float) ($this->attr($repairItem, 'failedQty') ?? 0) > 0
                            && $this->attr($repairItem, 'failedDisposition') === 'return_to_sector'
                            ? (float) $this->attr($repairItem, 'failedQty') : 0,
                    ],
                ];
            }
        }

        $out = [];
        foreach ($items as $item) {
            $out[$item->id] = $this->toState($this->pickLatest($candidates[(int) $item->id] ?? []));
        }

        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* scrap                                                               */
    /* ------------------------------------------------------------------ */

    private function resolveScrap(Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $entrySet = $items->pluck('quarantineEntryId')->map(fn ($v) => (int) $v)->unique()->flip();

        // Light pass first (id + entry links only), then load items for matches.
        // Matching in PHP keeps this safe whether the JSON holds ints or strings.
        $saleEntryIds = [];
        foreach (ScrapSale::query()->get(['id', 'quarantineEntryId', 'quarantineEntryIds']) as $sale) {
            $linked = $this->entryIdsOf($sale);
            if (collect($linked)->contains(fn ($id) => $entrySet->has($id))) {
                $saleEntryIds[(int) $sale->id] = $linked;
            }
        }

        if (!$saleEntryIds) {
            return $items->mapWithKeys(fn ($i) => [$i->id => $this->toState(null)])->all();
        }

        $sales = ScrapSale::query()->whereIn('id', array_keys($saleEntryIds))->with('items')->get();

        $candidates = [];
        foreach ($items as $item) {
            foreach ($sales as $sale) {
                if (!in_array((int) $item->quarantineEntryId, $saleEntryIds[(int) $sale->id], true)) {
                    continue;
                }

                $saleItem = $sale->items->first(
                    fn ($si) => (int) $si->productId === (int) $item->productId
                        && $this->batchMatches($this->attr($si, 'batchNo'), $item->batchNo)
                );

                if (!$saleItem) {
                    continue;
                }

                $candidates[(int) $item->id][] = [
                    'id' => (int) $sale->id,
                    'stage' => (string) $this->attr($sale, 'status'),
                    'document' => [
                        'type' => 'scrap_sale',
                        'id' => (int) $sale->id,
                        'no' => $this->attr($sale, 'saleNo'),
                        'status' => $this->attr($sale, 'status'),
                        'date' => $this->date($this->attr($sale, 'saleDate')),
                        'paymentStatus' => $this->attr($sale, 'paymentStatus'),
                        'totalAmount' => (float) ($this->attr($sale, 'totalAmount') ?? 0),
                        'receivedAmount' => (float) ($this->attr($sale, 'receivedAmount') ?? 0),
                        'pendingAmount' => (float) ($this->attr($sale, 'pendingAmount') ?? 0),
                        'quantity' => (float) ($this->attr($saleItem, 'quantity') ?? 0),
                        'unitPrice' => (float) ($this->attr($saleItem, 'unitPrice') ?? 0),
                        'totalPrice' => (float) ($this->attr($saleItem, 'totalPrice') ?? 0),
                    ],
                ];
            }
        }

        $out = [];
        foreach ($items as $item) {
            $out[$item->id] = $this->toState($this->pickLatest($candidates[(int) $item->id] ?? []));
        }

        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* wastage                                                             */
    /* ------------------------------------------------------------------ */

    private function resolveWastage(Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $entryIds = $items->pluck('quarantineEntryId')->map(fn ($v) => (int) $v)->unique()->values()->all();

        $wastages = Wastage::query()
            ->where(function ($q) use ($entryIds) {
                $q->whereHas('items', fn ($i) => $i->whereIn('quarantineEntryId', $entryIds))
                    // legacy rows saved before wastage_items.quarantineEntryId existed
                    ->orWhere(fn ($r) => $r->where('referenceType', QuarantineEntry::class)->whereIn('referenceId', $entryIds));
            })
            ->with('items')
            ->get();

        $out = [];
        foreach ($items as $item) {
            $entryId = (int) $item->quarantineEntryId;
            $matches = [];

            foreach ($wastages as $wastage) {
                $primaryEntryId = $this->attr($wastage, 'referenceType') === QuarantineEntry::class
                    ? (int) $this->attr($wastage, 'referenceId')
                    : null;

                foreach ($wastage->items as $wastageItem) {
                    if ((int) $wastageItem->productId !== (int) $item->productId) {
                        continue;
                    }

                    $lineEntryId = $this->attr($wastageItem, 'quarantineEntryId');
                    $belongs = $lineEntryId !== null ? (int) $lineEntryId === $entryId : $primaryEntryId === $entryId;

                    if (!$belongs) {
                        continue;
                    }

                    $matches[] = [
                        'wastage' => $wastage,
                        'line' => $wastageItem,
                        'stockMatch' => $item->stockId && (int) $this->attr($wastageItem, 'stockId') === (int) $item->stockId,
                    ];
                }
            }

            // Same product can sit on several stock rows: prefer the exact stock match.
            if (collect($matches)->contains(fn ($m) => $m['stockMatch'])) {
                $matches = array_values(array_filter($matches, fn ($m) => $m['stockMatch']));
            }

            $candidates = array_map(function ($m) {
                $w = $m['wastage'];
                $disposalId = $this->attr($w, 'disposalId');

                return [
                    'id' => (int) $w->id,
                    'stage' => (string) $this->attr($w, 'status'),
                    'document' => [
                        'type' => 'wastage',
                        'id' => (int) $w->id,
                        'no' => $this->attr($w, 'wastageNo'),
                        'status' => $this->attr($w, 'status'),
                        'date' => $this->date($this->attr($w, 'wastageDate')),
                        'wastageType' => $this->attr($w, 'wastageType'),
                        'disposalId' => $disposalId ? (int) $disposalId : null,
                        'disposalCreated' => (bool) $disposalId,
                        'quantity' => (float) ($this->attr($m['line'], 'quantity') ?? 0),
                    ],
                ];
            }, $matches);

            $out[$item->id] = $this->toState($this->pickLatest($candidates));
        }

        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* return to stock                                                     */
    /* ------------------------------------------------------------------ */

    /**
     * Lines decided "return_to_stock": awaiting_return until a
     * quarantine_return_items row exists, partially_returned while the
     * returned total is below the decided qty, returned once it is covered.
     */
    private function resolveReturns(Collection $items): array
    {
        if ($items->isEmpty()) {
            return [];
        }

        $returns = QuarantineReturnItem::query()
            ->whereIn('quarantineItemId', $items->pluck('id')->all())
            ->with(['returnSector:id,name', 'returnedByUser:id,name'])
            ->get()
            ->groupBy('quarantineItemId');

        $out = [];
        foreach ($items as $item) {
            $rows = $returns->get($item->id, collect());

            if ($rows->isEmpty()) {
                $out[$item->id] = ['stage' => 'awaiting_return', 'document' => null];
                continue;
            }

            $returned = (float) $rows->sum('returnQty');
            $target = (float) ($item->decisionQty ?: $item->quantity);
            $last = $rows->sortByDesc('id')->first();

            $out[$item->id] = [
                'stage' => $returned + 0.0001 >= $target ? 'returned' : 'partially_returned',
                'document' => [
                    'type' => 'stock_return',
                    'id' => (int) $last->id,
                    'no' => null,
                    'status' => $returned + 0.0001 >= $target ? 'returned' : 'partially_returned',
                    'date' => $this->date($this->attr($last, 'returnedAt')),
                    'quantity' => $target,
                    'returnedQty' => $returned,
                    'returnCount' => $rows->count(),
                    'returnSectorName' => $last->returnSector?->name,
                    'returnDestination' => $this->attr($last, 'returnDestination'),
                    'returnedByName' => $last->returnedByUser?->name,
                ],
            ];
        }

        return $out;
    }

    /* ------------------------------------------------------------------ */
    /* helpers                                                             */
    /* ------------------------------------------------------------------ */

    private function defaultStage(?string $tab): string
    {
        return $tab === 'return_to_stock' ? 'awaiting_return' : self::NOT_CREATED;
    }

    /** Latest non-cancelled candidate; falls back to the latest cancelled one. */
    private function pickLatest(array $candidates): ?array
    {
        if (!$candidates) {
            return null;
        }

        $active = array_values(array_filter($candidates, fn ($c) => $c['stage'] !== 'cancelled'));
        $pool = $active ?: $candidates;

        usort($pool, fn ($a, $b) => $b['id'] <=> $a['id']);

        return $pool[0];
    }

    private function toState(?array $picked): array
    {
        return $picked
            ? ['stage' => $picked['stage'] ?: self::NOT_CREATED, 'document' => $picked['document']]
            : ['stage' => self::NOT_CREATED, 'document' => null];
    }

    /** @return int[] */
    private function entryIdsOf(Model $sale): array
    {
        $raw = $this->attr($sale, 'quarantineEntryIds');

        if (is_string($raw)) {
            $raw = json_decode($raw, true);
        }

        return collect(is_array($raw) ? $raw : [])
            ->push($this->attr($sale, 'quarantineEntryId'))
            ->filter()
            ->map(fn ($v) => (int) $v)
            ->unique()
            ->values()
            ->all();
    }

    private function batchMatches(mixed $a, mixed $b): bool
    {
        $a = trim((string) $a);
        $b = trim((string) $b);

        return $a === '' || $b === '' || $a === $b;
    }

    /** Safe attribute read: never trips on columns that were not selected/don't exist. */
    private function attr(?Model $model, string $key): mixed
    {
        if (!$model || !array_key_exists($key, $model->getAttributes())) {
            return null;
        }

        return $model->getAttribute($key);
    }

    private function date(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $value instanceof \DateTimeInterface ? $value->format('Y-m-d') : substr((string) $value, 0, 10);
    }

    private function dateTime(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $value instanceof \DateTimeInterface ? $value->format('Y-m-d H:i:s') : (string) $value;
    }
    /**
     * Failed repair units that were routed to a scrap sale / wastage appear as
     * virtual scrap / wastage rows, because their quarantine line stays decision='repair'.
     * Negative ids can't collide with real quarantine item ids.
     */
    private function withRepairFailures(Collection $byDecision): Collection
    {
        $repairItems = $byDecision->get('repair', collect());
        if ($repairItems->isEmpty()) {
            return $byDecision;
        }

        $byId = $repairItems->keyBy('id');

        $lines = RepairOrderItem::query()
            ->whereIn('quarantineItemId', $byId->keys()->all())
            ->where('failedQty', '>', 0)
            ->whereHas('repairOrder', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->with('repairOrder:id,repairNo,status')
            ->get();

        foreach ($lines as $line) {
            $decision = match ($line->failedDisposition ?: 'wastage') {
                'scrap_sale' => 'scrap',
                'wastage'    => 'wastage',
                default      => null,   // return_to_sector goes back to quarantine for re-decision
            };
            $src = $byId->get((int) $line->quarantineItemId);

            if (!$decision || !$src) {
                continue;
            }

            $qty = (float) $line->failedQty;

            $byDecision->put($decision, $byDecision->get($decision, collect())->push((object) [
                'id'                => -((int) $line->id),
                'quarantineItemId'  => (int) $src->id,
                'quarantineEntryId' => $src->quarantineEntryId,
                'productId'         => $src->productId,
                'stockId'           => $src->stockId,
                'quantity'          => $qty,
                'decisionQty'       => $qty,
                'totalCost'         => round($qty * (float) $line->unitCost, 2),
                'batchNo'           => $line->batchNo ?: $src->batchNo,
                'decision'          => $decision,
                'repairNo'          => $line->repairOrder?->repairNo,
            ]));
        }

        return $byDecision;
    }



    }