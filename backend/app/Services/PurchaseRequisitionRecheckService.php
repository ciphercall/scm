<?php

namespace App\Services;

use App\Models\Product;
use App\Models\PurchaseRequisition;
use App\Models\PurchaseRequisitionItem;
use App\Models\QuarantineItem;
use App\Models\RequisitionRecheck;
use App\Models\Sector;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * "Recheck" requisitions: PRs raised from quarantine (recheck) lines.
 * Self-contained on purpose — it only CALLS PurchaseRequisitionService::create()
 * and never changes the request/direct flow.
 */
class PurchaseRequisitionRecheckService
{
    /**
     * Quarantine decisions that create purchasing demand.
     * ASSUMPTION — adjust to your business rule (e.g. add 'repair').
     */
    public const ELIGIBLE_DECISIONS = ['scrap', 'wastage'];

    /** Entry statuses whose lines may still be planned. */
    public const ELIGIBLE_ENTRY_STATUSES = ['under_review', 'decided', 'closed'];

    public function __construct(
        protected PurchaseRequisitionService $prService,
    ) {
    }

    /* ------------------------------------------------------------------
     |  Snapshot
     * ---------------------------------------------------------------- */

    public function getSnapshot(bool $includeInactive = false): array
    {
        $items = QuarantineItem::query()
            ->with(['product.category:id,name', 'product.unit:id,name', 'unit:id,name'])
            ->whereIn('decision', self::ELIGIBLE_DECISIONS)
            ->whereHas('quarantineEntry', fn ($q) => $q->whereIn('status', self::ELIGIBLE_ENTRY_STATUSES))
            ->with('quarantineEntry.sector:id,name', 'quarantineEntry.company')
            ->orderBy('id')
            ->get();

        $allocated = $this->allocatedQtyByQuarantineItem($items->pluck('id')->all());

        $lines = $items->map(function (QuarantineItem $item) use ($allocated) {
            $entry   = $item->quarantineEntry;
            $product = $item->product;
            $total   = round((float) ($item->decisionQty ?? $item->quantity ?? 0), 4);
            $done    = round((float) ($allocated[$item->id] ?? 0), 4);
            $left    = max(0, round($total - $done, 4));

            return [
                'id'               => (int) $item->id,
                'quarantineItemId' => (int) $item->id,
                'recheckId'        => (int) $entry->id,
                'recheckNo'        => $entry->entryNo,
                'recheckStatus'    => $entry->status,
                'decision'         => $item->decision,
                'companyId'        => (int) $entry->companyId,
                'companyName'      => $entry->company?->nameEn ?? $entry->company?->name,
                'sectorId'         => (int) $entry->sectorId,
                'sectorName'       => $entry->sector?->name,
                'entryDate'        => optional($entry->entryDate)->format('Y-m-d') ?? (string) $entry->entryDate,
                'productId'        => (int) $item->productId,
                'productCode'      => $product?->productId,
                'productName'      => $product?->productName,
                'categoryId'       => $product?->categoryId,
                'categoryName'     => $product?->category?->name ?? 'Uncategorized',
                'unit'             => $item->unit?->name ?? $product?->unit?->name,
                'recheckQty'       => $total,
                'processedQty'     => $done,
                'outstandingQty'   => $left,
                'defaultPurchaseQty' => $left,
                'estimatedUnitPrice' => $this->estimatedPrice($product, $item),
                'remarks'          => $item->remarks,
                'batchNo'          => $item->batchNo,
            ];
        });

        if (! $includeInactive) {
            $lines = $lines->filter(fn (array $l) => $l['outstandingQty'] > 0);
        }

        $lines = $lines->values();

        return [
            'generatedAt' => now()->toIso8601String(),
            'summary'     => [
                'recheckCount'        => $lines->pluck('recheckId')->unique()->count(),
                'lineCount'           => $lines->count(),
                'totalOutstandingQty' => round($lines->sum('outstandingQty'), 4),
            ],
            'mainSectors' => Sector::query()
                ->where('status', 'approved')->where('isMainInventory', true)
                ->orderBy('id')->get(['id', 'companyId', 'name', 'storeType'])
                ->map(fn ($s) => [
                    'companyId'  => (int) $s->companyId,
                    'sectorId'   => (int) $s->id,
                    'sectorName' => $s->name,
                    'storeType'  => $s->storeType,
                ])->all(),
            'lines' => $lines->all(),
        ];
    }

    /* ------------------------------------------------------------------
     |  Process
     * ---------------------------------------------------------------- */

    public function process(array $data, ?int $userId = null): array
    {
        return DB::transaction(function () use ($data, $userId) {
            $userId = $userId ?: auth()->id();

            $reference = Sector::query()->find((int) $data['referenceMainSectorId']);
            if (! $reference || $reference->status !== 'approved' || ! $reference->isMainInventory) {
                throw ValidationException::withMessages([
                    'referenceMainSectorId' => ['Select an approved main inventory sector.'],
                ]);
            }
            $companyId = (int) $reference->companyId;
            if ($companyId <= 0) {
                throw ValidationException::withMessages([
                    'referenceMainSectorId' => ['The reference main sector must have a company assigned.'],
                ]);
            }

            $plans = collect($data['recheckPlans'] ?? [])
                ->filter(fn ($p) => ! empty($p['selected']))
                ->keyBy(fn ($p) => (int) $p['quarantineItemId']);

            if ($plans->isEmpty()) {
                throw ValidationException::withMessages([
                    'recheckPlans' => ['Select at least one recheck line to process.'],
                ]);
            }

            $items = QuarantineItem::query()
                ->with(['quarantineEntry', 'product.category:id,name', 'product.unit:id,name', 'unit:id,name'])
                ->whereIn('id', $plans->keys()->all())
                ->lockForUpdate()
                ->get()
                ->keyBy('id');

            if ($items->count() !== $plans->count()) {
                throw ValidationException::withMessages([
                    'recheckPlans' => ['One or more recheck lines no longer exist. Refresh and try again.'],
                ]);
            }

            $allocated = $this->allocatedQtyByQuarantineItem($items->keys()->all());
            $errors    = [];
            $groups    = [];

            foreach ($plans as $itemId => $plan) {
                /** @var QuarantineItem $item */
                $item  = $items[$itemId];
                $entry = $item->quarantineEntry;
                $label = trim(($entry?->entryNo ?? '') . ' • ' . ($item->product?->productName ?? $item->productId), ' •');

                if (! $entry
                    || ! in_array($item->decision, self::ELIGIBLE_DECISIONS, true)
                    || ! in_array($entry->status, self::ELIGIBLE_ENTRY_STATUSES, true)) {
                    $errors[] = "{$label} is not available for planning.";
                    continue;
                }

                $total = (float) ($item->decisionQty ?? $item->quantity ?? 0);
                $left  = max(0, round($total - (float) ($allocated[$itemId] ?? 0), 4));
                $qty   = round((float) ($plan['purchaseQty'] ?? 0), 4);

                if ($qty <= 0) {
                    $errors[] = "Enter a purchase quantity greater than zero for {$label}.";
                    continue;
                }
                if ($qty > $left + 0.0001) {
                    $errors[] = "{$label}: quantity {$qty} exceeds the outstanding {$left}.";
                    continue;
                }

                $product    = $item->product;
                $categoryId = $product?->categoryId;
                $gKey       = $companyId . ':' . ($categoryId ?? 'uncategorized');

                $groups[$gKey] ??= [
                    'categoryName' => $product?->category?->name ?? 'Uncategorized',
                    'entryIds'     => [],
                    'references'   => [],
                    'items'        => [],
                ];

                $groups[$gKey]['entryIds'][(int) $entry->id] = (int) $entry->id;
                $groups[$gKey]['references'][] = [
                    'type'      => 'recheck',
                    'recheckId' => (int) $entry->id,
                    'recheckNo' => $entry->entryNo,
                    'sectorId'  => (int) $entry->sectorId,
                    'productId' => (int) $item->productId,
                    'qty'       => $qty,
                ];

                $unitName = $item->unit?->name ?? $product?->unit?->name;
                $groups[$gKey]['items'][] = [
                    'productId'        => (int) $item->productId,
                    'quantity'         => $qty,
                    'orderedQty'       => 0,
                    'uomId'            => app(UomResolverService::class)->resolveUomId(
                        $item->uomId ?? null, $unitName, (int) $item->productId, $companyId
                    ),
                    'conversionFactor' => 1,
                    'baseQuantity'     => $qty,
                    'estimatedPrice'   => $this->estimatedPrice($product, $item),
                    'taxRate'          => 0,
                    'remarks'          => filled($plan['remarks'] ?? null) ? trim($plan['remarks']) : null,
                    'quarantineItemId' => (int) $itemId,
                    'status'           => 'pending',
                ];
            }

            if ($errors !== []) {
                throw ValidationException::withMessages(['recheckPlans' => $errors]);
            }

            $created = collect();

            foreach ($groups as $group) {
                $pr = $this->prService->create([
                    'companyId'    => $companyId,
                    'sectorId'     => (int) $reference->id,
                    'prType'       => $data['prType'],
                    'priority'     => $data['priority'],
                    'prDate'       => $data['prDate'],
                    'requiredDate' => $data['requiredDate'],
                    'validUntil'   => $data['validUntil'] ?? null,
                    'title'        => 'Recheck Requisition - ' . trim($group['categoryName']),
                    'justification'   => $data['justification'] ?? '',
                    'termsConditions' => $data['termsConditions'] ?? '',
                    'note'            => $data['note'] ?? '',
                    'status'          => 'draft',
                    'createdBy'       => $userId,
                    'isFromRequests'  => false,
                    'isFromRecheck'   => true,
                    'linkedRequestsCount'      => count($group['entryIds']),
                    'productRequestReferences' => $this->mergeReferences($group['references']),
                ], $group['items']);

                foreach ($group['entryIds'] as $entryId) {
                    RequisitionRecheck::query()->firstOrCreate([
                        'prId'              => $pr->id,
                        'quarantineEntryId' => $entryId,
                    ]);
                }

                $created->push($pr);
            }

            return [
                'requisitions' => $created->all(),
                'summary'      => [
                    'requisitionCount' => $created->count(),
                    'processedLineCount' => $plans->count(),
                ],
            ];
        });
    }

    /* ------------------------------------------------------------------
     |  Cancel support (call from PurchaseRequisitionService::cancel)
     * ---------------------------------------------------------------- */

    /**
     * Quarantine data is never mutated by planning, so reverting is just
     * dropping the pivot rows; the cancelled PR stops counting as allocated
     * automatically (see allocatedQtyByQuarantineItem).
     */
    public function revertForPr(PurchaseRequisition $pr): void
    {
        RequisitionRecheck::query()->where('prId', $pr->id)->delete();
    }

    /* ------------------------------------------------------------------
     |  Helpers
     * ---------------------------------------------------------------- */

    /** @return array<int, float> quarantineItemId => qty already on live PRs */
    protected function allocatedQtyByQuarantineItem(array $itemIds): array
    {
        if ($itemIds === []) {
            return [];
        }

        return PurchaseRequisitionItem::query()
            ->whereIn('quarantineItemId', $itemIds)
            ->whereHas('purchaseRequisition', fn ($q) => $q->where('status', '!=', 'cancelled'))
            ->selectRaw('"quarantineItemId", SUM(quantity) as qty')
            ->groupBy('quarantineItemId')
            ->pluck('qty', 'quarantineItemId')
            ->map(fn ($v) => (float) $v)
            ->all();
    }

    protected function mergeReferences(array $refs): array
    {
        $merged = [];
        foreach ($refs as $ref) {
            $key = $ref['recheckId'] . ':' . $ref['productId'];
            if (isset($merged[$key])) {
                $merged[$key]['qty'] = round($merged[$key]['qty'] + $ref['qty'], 4);
            } else {
                $merged[$key] = $ref;
            }
        }

        return array_values($merged);
    }

    protected function estimatedPrice(?Product $product, ?QuarantineItem $item = null): float
    {
        foreach ([$product?->lastPurchasePrice, $product?->averagePurchasePrice, $product?->basePrice, $item?->unitCost] as $v) {
            if ($v !== null && (float) $v > 0) {
                return (float) $v;
            }
        }

        return 0.0;
    }
}
