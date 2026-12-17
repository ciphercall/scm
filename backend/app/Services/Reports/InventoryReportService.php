<?php

namespace App\Services\Reports;

use App\Models\CycleCount;
use App\Models\MaterialIssue;
use App\Models\QuarantineEntry;
use App\Models\Stock;
use App\Models\StockTransfer;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use InvalidArgumentException;

class InventoryReportService
{
    private const TABS = [
        'stock_accuracy',
        'stock_aging',
        'abc_analysis',
        'vendor_performance',
        'transfers',
        'turnover',
        'expiry_reorder',
        'issue_return',
        'valuation',
        'quarantine',
    ];

    public function generate(string $tab, array $filters): array
    {
        if (! in_array($tab, self::TABS, true)) {
            throw new InvalidArgumentException("Unsupported inventory report tab: {$tab}");
        }

        $rows = match ($tab) {
            'stock_accuracy' => $this->stockAccuracy($filters),
            'stock_aging' => $this->stockAging($filters),
            'abc_analysis' => $this->abcAnalysis($filters),
            'vendor_performance' => $this->vendorPerformance($filters),
            'transfers' => $this->transfers($filters),
            'turnover' => $this->turnover($filters),
            'expiry_reorder' => $this->expiryReorder($filters),
            'issue_return' => $this->issueReturn($filters),
            'valuation' => $this->valuation($filters),
            'quarantine' => $this->quarantine($filters),
        };

        return [
            'rows' => $rows,
            'summary' => ['tab' => $tab, 'rowCount' => count($rows)],
            'filters' => $filters,
        ];
    }

    private function stockAccuracy(array $filters): array
    {
        $q = CycleCount::query()
            ->with(['product', 'stock.unit', 'plan'])
            ->whereHas('plan', function ($pq) use ($filters) {
                if (! empty($filters['companyId'])) {
                    $pq->where('companyId', (int) $filters['companyId']);
                }
                if (! empty($filters['sectorId'])) {
                    $pq->where('sectorId', (int) $filters['sectorId']);
                }
            });

        if (! empty($filters['productId'])) {
            $q->where('productId', (int) $filters['productId']);
        }
        if (! empty($filters['cycleCountId'])) {
            $q->where('planId', (int) $filters['cycleCountId']);
        }
        if (! empty($filters['varianceStatus'])) {
            $q->where('status', $filters['varianceStatus']);
        }
        if (! empty($filters['asOfDate']) || ! empty($filters['fromDate'])) {
            $date = $filters['asOfDate'] ?? $filters['fromDate'];
            $q->whereDate('updated_at', '<=', $date);
        }

        return $q->orderByDesc('id')->limit(500)->get()->map(function (CycleCount $cc) {
            return [
                'id' => $cc->id,
                'productDescription' => $cc->product->productName ?? $cc->product->productId ?? '-',
                'uom' => $cc->stock->unit->name ?? $cc->stock->uom ?? '-',
                'systemQty' => round((float) ($cc->systemQty ?? 0), 2),
                'countedQty' => round((float) ($cc->countedQty ?? 0), 2),
                'varianceQty' => round((float) ($cc->varianceQty ?? 0), 2),
                'varianceValue' => round((float) ($cc->varianceValue ?? 0), 2),
                'status' => $cc->status ?? '-',
            ];
        })->all();
    }

    private function stockAging(array $filters): array
    {
        // currentStock is an issuable-stock figure — available pool only.
        $q = Stock::query()->with(['product.category'])
            ->where('stockPool', Stock::POOL_AVAILABLE);
        if (! empty($filters['companyId'])) {
            $q->where('companyId', (int) $filters['companyId']);
        }
        if (! empty($filters['sectorId'])) {
            $q->where('sectorId', (int) $filters['sectorId']);
        }
        if (! empty($filters['productId'])) {
            $q->where('productId', (int) $filters['productId']);
        }
        if (! empty($filters['categoryId'])) {
            $q->whereHas('product', function ($pq) use ($filters) {
                $pq->where('categoryId', (int) $filters['categoryId']);
            });
        }

        $asOf = Carbon::parse($filters['toDate'] ?? $filters['asOfDate'] ?? now());

        return $q->limit(500)->get()->map(function (Stock $stock) use ($asOf) {
            $recv = $stock->receivedDate ?? $stock->created_at;
            $days = $recv ? Carbon::parse($recv)->diffInDays($asOf) : 0;
            $qty = (float) ($stock->availableQty ?? $stock->quantity ?? 0);
            $b0 = $b31 = $b61 = $b90 = 0.0;
            if ($days <= 30) {
                $b0 = $qty;
            } elseif ($days <= 60) {
                $b31 = $qty;
            } elseif ($days <= 90) {
                $b61 = $qty;
            } else {
                $b90 = $qty;
            }

            return [
                'id' => $stock->id,
                'productName' => $stock->product->productName ?? '-',
                'category' => $stock->product->category->name ?? '-',
                'currentStock' => round($qty, 2),
                'bucket_0_30' => round($b0, 2),
                'bucket_31_60' => round($b31, 2),
                'bucket_61_90' => round($b61, 2),
                'bucket_90_plus' => round($b90, 2),
                'valuation' => round($qty * (float) ($stock->unitCost ?? 0), 2),
            ];
        })->all();
    }

    private function abcAnalysis(array $filters): array
    {
        // Reuse cycle count variance value as proxy ranking
        $rows = $this->stockAccuracy($filters);
        usort($rows, fn ($a, $b) => ($b['varianceValue'] ?? 0) <=> ($a['varianceValue'] ?? 0));
        $n = max(count($rows), 1);
        foreach ($rows as $i => &$row) {
            $pct = ($i + 1) / $n;
            $row['abcClassification'] = $pct <= 0.2 ? 'A' : ($pct <= 0.5 ? 'B' : 'C');
            $row['productId'] = $row['productDescription'];
            $row['systemValue'] = $row['varianceValue'];
        }

        return $rows;
    }

    private function vendorPerformance(array $filters): array
{
    $poQuery = DB::table('procurement_purchase_order_view');

    if (! empty($filters['companyId'])) {
        $poQuery->where('companyId', (int) $filters['companyId']);
    }
    if (! empty($filters['sectorId'])) {
        $poQuery->where('sectorId', (int) $filters['sectorId']);
    }
    if (! empty($filters['vendorId'])) {
        $poQuery->where('vendorId', (int) $filters['vendorId']);
    }
    if (! empty($filters['fromDate'])) {
        $poQuery->whereDate('poDate', '>=', $filters['fromDate']);
    }
    if (! empty($filters['toDate'])) {
        $poQuery->whereDate('poDate', '<=', $filters['toDate']);
    }

    $poAgg = $poQuery
        ->selectRaw('
            "vendorId",
            MAX("vendorName") as "vendorName",
            COUNT(*) as "totalPos",
            COALESCE(SUM("grandTotal"), 0) as "totalOrderedValue",
            COUNT(*) FILTER (
                WHERE "actualDeliveryDate" IS NOT NULL AND "expectedDeliveryDate" IS NOT NULL
            ) as "deliveredCount",
            COUNT(*) FILTER (
                WHERE "actualDeliveryDate" IS NOT NULL
                AND "expectedDeliveryDate" IS NOT NULL
                AND "actualDeliveryDate"::date <= "expectedDeliveryDate"::date
            ) as "onTimeCount",
            AVG(
                CASE
                    WHEN "actualDeliveryDate" IS NOT NULL AND "expectedDeliveryDate" IS NOT NULL
                    THEN ("actualDeliveryDate"::date - "expectedDeliveryDate"::date)
                    ELSE NULL
                END
            ) as "avgDelayDays"
        ')
        ->groupBy('vendorId')
        ->get()
        ->keyBy('vendorId');

    $grnQuery = DB::table('view_scm_grn_summary');

    if (! empty($filters['companyId'])) {
        $grnQuery->where('companyId', (int) $filters['companyId']);
    }
    if (! empty($filters['sectorId'])) {
        $grnQuery->where('sectorId', (int) $filters['sectorId']);
    }
    if (! empty($filters['vendorId'])) {
        $grnQuery->where('vendorId', (int) $filters['vendorId']);
    }
    if (! empty($filters['fromDate'])) {
        $grnQuery->whereDate('grnDate', '>=', $filters['fromDate']);
    }
    if (! empty($filters['toDate'])) {
        $grnQuery->whereDate('grnDate', '<=', $filters['toDate']);
    }

    $grnAgg = $grnQuery
        ->selectRaw('
            "vendorId",
            MAX("vendorName") as "vendorName",
            COUNT(*) as "totalGrns",
            COALESCE(SUM("totalReceivedQty"), 0) as "totalReceivedQty",
            COALESCE(SUM("totalAcceptedQty"), 0) as "totalAcceptedQty",
            COALESCE(SUM("totalRejectedQty"), 0) as "totalRejectedQty",
            COALESCE(SUM("grnValue"), 0) as "totalReceivedValue"
        ')
        ->groupBy('vendorId')
        ->get()
        ->keyBy('vendorId');

    $vendorIds = collect($poAgg->keys())->merge($grnAgg->keys())->unique();

    $rows = $vendorIds->map(function ($vendorId) use ($poAgg, $grnAgg) {
        $po = $poAgg->get($vendorId);
        $grn = $grnAgg->get($vendorId);

        $deliveredCount = (int) ($po->deliveredCount ?? 0);
        $onTimeCount = (int) ($po->onTimeCount ?? 0);
        $onTimeRate = $deliveredCount > 0 ? round(($onTimeCount / $deliveredCount) * 100, 1) : null;

        $totalReceivedQty = (float) ($grn->totalReceivedQty ?? 0);
        $totalAcceptedQty = (float) ($grn->totalAcceptedQty ?? 0);
        $totalRejectedQty = (float) ($grn->totalRejectedQty ?? 0);
        $qcPassRate = $totalReceivedQty > 0 ? round(($totalAcceptedQty / $totalReceivedQty) * 100, 1) : null;
        $rejectionRate = $totalReceivedQty > 0 ? round(($totalRejectedQty / $totalReceivedQty) * 100, 1) : null;

        return [
            'vendorId' => $vendorId,
            'vendorName' => $po->vendorName ?? $grn->vendorName ?? '-',
            'totalPos' => (int) ($po->totalPos ?? 0),
            'totalGrns' => (int) ($grn->totalGrns ?? 0),
            'totalOrderedValue' => round((float) ($po->totalOrderedValue ?? 0), 2),
            'totalReceivedValue' => round((float) ($grn->totalReceivedValue ?? 0), 2),
            'onTimeDeliveryRate' => $onTimeRate,
            'avgDelayDays' => isset($po->avgDelayDays) ? round((float) $po->avgDelayDays, 1) : null,
            'qcPassRate' => $qcPassRate,
            'rejectionRate' => $rejectionRate,
        ];
    })
        ->sortByDesc('totalOrderedValue')
        ->values()
        ->all();

    return $rows;
}
   private function transfers(array $filters): array
{
    $q = StockTransfer::query();
    if (! empty($filters['companyId'])) {
        $q->where('companyId', (int) $filters['companyId']);
    }

    if (! empty($filters['productId'])) {
        $q->where('productId', (int) $filters['productId']);
    }
    if (! empty($filters['fromSectorId'])) {
        $q->where('fromSectorId', (int) $filters['fromSectorId']);
    }
    if (! empty($filters['toSectorId'])) {
        $q->where('toSectorId', (int) $filters['toSectorId']);
    }
    if (! empty($filters['transferStatus'])) {
        $q->where('status', $filters['transferStatus']);
    }
    if (! empty($filters['referenceNo'])) {
        $q->where('transferNo', 'like', '%'.$filters['referenceNo'].'%');
    }
    if (! empty($filters['fromDate'])) {
        $q->whereDate('transferDate', '>=', $filters['fromDate']);
    }
    if (! empty($filters['toDate'])) {
        $q->whereDate('transferDate', '<=', $filters['toDate']);
    }

    // 1. Eager load item products alongside sector relations (+ category/unit)
    return $q->with(['fromSector', 'toSector', 'items.product.category', 'items.product.unit'])
        ->orderByDesc('id')
        ->limit(500)
        ->get()
        ->map(function ($t) {
            // Extract and format product names from child items
            $productNames = $t->items
                ->map(fn($item) => $item->product->productName ?? $item->product->name ?? null)
                ->filter()
                ->unique()
                ->implode(', ');

            // Category names across all line items on this transfer
            $categoryNames = $t->items
                ->map(fn($item) => $item->product->category->name ?? null)
                ->filter()
                ->unique()
                ->implode(', ');

            // Unit names across all line items on this transfer
            $unitNames = $t->items
                ->map(fn($item) => $item->product->unit->name ?? null)
                ->filter()
                ->unique()
                ->implode(', ');

            return [
                'id' => $t->id,
                'refNo' => $t->transferNo ?? ('TR-'.$t->id),
                'product' => $productNames ?: '-', // 2. Added product field
                'category' => $categoryNames ?: '-',
                'fromLocation' => $t->fromSector->name ?? $t->fromSector->nameEn ?? '-',
                'toLocation' => $t->toSector->name ?? $t->toSector->nameEn ?? '-',
                'quantity' => round((float) ($t->totalQty ?? $t->items_sum_qty ?? 0), 2),
                'uom' => $unitNames ?: '-',
                'transferDate' => optional($t->transferDate)->toDateString() ?? '-',
                'status' => $t->status ?? '-',
            ];
        })->all();
}
    private function turnover(array $filters): array
    {
        return $this->valuation($filters);
    }

    private function expiryReorder(array $filters): array
    {
        // Reorder decisions are based on issuable stock — available pool only.
        $q = Stock::query()->with('product')
            ->where('stockPool', Stock::POOL_AVAILABLE);
        if (! empty($filters['companyId'])) {
            $q->where('companyId', (int) $filters['companyId']);
        }
        if (! empty($filters['sectorId'])) {
            $q->where('sectorId', (int) $filters['sectorId']);
        }
        if (! empty($filters['productId'])) {
            $q->where('productId', (int) $filters['productId']);
        }
        $q->whereNotNull('expiryDate');

        return $q->orderBy('expiryDate')->limit(500)->get()->map(function (Stock $stock) {
            $qty = (float) ($stock->availableQty ?? $stock->quantity ?? 0);
            $reorder = (float) ($stock->reorderLevel ?? $stock->product->reorderLevel ?? 0);

            return [
                'id' => $stock->id,
                'productDescription' => $stock->product->productName ?? '-',
                'batchNo' => $stock->batchNo ?? $stock->lotNo ?? '-',
                'expiryDate' => optional($stock->expiryDate)->toDateString() ?? '-',
                'availableQty' => round($qty, 2),
                'reorderLevel' => round($reorder, 2),
                'status' => $qty <= $reorder ? 'Reorder' : 'OK',
            ];
        })->all();
    }

 private function issueReturn(array $filters): array
{
    $q = MaterialIssue::query()->with([
        'sector',
        'department',
        'project',
        'flock',
        'vehicle',
        'employee',
        'items.product',
        'items.unit',
    ]);

    if (! empty($filters['companyId'])) {
        $q->where('companyId', (int) $filters['companyId']);
    }
    if (! empty($filters['sectorId'])) {
        $q->where('sectorId', (int) $filters['sectorId']);
    }
    if (! empty($filters['departmentId'])) {
        $q->where('departmentId', (int) $filters['departmentId']);
    }
    if (! empty($filters['fromDate'])) {
        $q->whereDate('issueDate', '>=', $filters['fromDate']);
    }
    if (! empty($filters['toDate'])) {
        $q->whereDate('issueDate', '<=', $filters['toDate']);
    }

    return $q->orderByDesc('id')->limit(500)->get()->map(function (MaterialIssue $issue) {
        // Which relation holds the "issued to" name depends on issueType —
        // each ?? fallback is safe even if the exact column name on that
        // related model isn't known here, since Eloquent's magic getter
        // just returns null for a missing attribute rather than erroring.
        $targetName = match ($issue->issueType) {
            'department' => $issue->department->name ?? '-',
            'project' => $issue->project->name ?? $issue->project->title ?? '-',
            'flock' => $issue->flock->name ?? $issue->flock->flockName ?? $issue->flock->flockCode ?? '-',
            'vehicle' => $issue->vehicle->vehicleNo ?? $issue->vehicle->registrationNo ?? '-',
            'employee' => $issue->employee->name ?? $issue->employee->employeeName ?? '-',
            'sector' => $issue->sector->name ?? '-',
            default => '-',
        };

        $itemsSummary = $issue->items
            ->map(function ($item) {
                $productName = $item->product->productName ?? $item->product->productId ?? 'Item';
                $uomName = $item->unit->name ?? '';
                $qty = rtrim(rtrim(number_format((float) ($item->requestedQty ?? 0), 4, '.', ''), '0'), '.');

                return trim("{$productName} — {$qty} {$uomName}");
            })
            ->implode("\n");

        return [
            'id' => $issue->id,
            'referenceCode' => $issue->issueNo ?? ('MI-'.$issue->id),
            'sector' => $issue->sector->name ?? '-',
            'issueType' => $issue->issueType ? ucfirst(str_replace('_', ' ', $issue->issueType)) : '-',
            'issueTarget' => $targetName,
            'itemsSummary' => $itemsSummary !== '' ? $itemsSummary : '-',
            'department' => $issue->department->name ?? '-',
            'quantityIssued' => round((float) $issue->items->sum('issuedQty'), 2),
            'returnedQty' => round((float) $issue->items->sum('returnedQty'), 2),
            'date' => $issue->issueDate ? \Carbon\Carbon::parse($issue->issueDate)->toDateString() : '-',
            'status' => $issue->status ?? '-',
        ];
    })->all();
}

    private function valuation(array $filters): array
    {
        // availableStock is an issuable-stock figure — available pool only.
        $q = Stock::query()->with(['product', 'unit'])
            ->where('stockPool', Stock::POOL_AVAILABLE);
        if (! empty($filters['companyId'])) {
            $q->where('companyId', (int) $filters['companyId']);
        }
        if (! empty($filters['sectorId'])) {
            $q->where('sectorId', (int) $filters['sectorId']);
        }
        if (! empty($filters['productId'])) {
            $q->where('productId', (int) $filters['productId']);
        }
        if (! empty($filters['categoryId'])) {
            $q->whereHas('product', function ($pq) use ($filters) {
                $pq->where('categoryId', (int) $filters['categoryId']);
            });
        }

        return $q->limit(500)->get()->map(function (Stock $stock) {
            $qty = (float) ($stock->availableQty ?? $stock->quantity ?? 0);
            $cost = (float) ($stock->unitCost ?? 0);

            return [
                'id' => $stock->id,
                'productReference' => $stock->product->productId ?? $stock->product->productName ?? '-',
                'availableStock' => round($qty, 2),
                'uom' => $stock->unit->name ?? '-',
                'unitValuationCost' => round($cost, 2),
                'totalAssetValue' => round($qty * $cost, 2),
                'openingQty' => round($qty, 2),
                'closingQty' => round($qty, 2),
                'consumedQty' => 0,
                'turnoverRatio' => 0,
                'status' => $stock->status ?? 'active',
            ];
        })->all();
    }

 private function quarantine(array $filters): array
{
    // Load line items and their corresponding product relation
    $q = QuarantineEntry::query()->with(['items.product']);

    if (! empty($filters['companyId'])) {
        $q->where('companyId', (int) $filters['companyId']);
    }
    if (! empty($filters['sectorId'])) {
        $q->where('sectorId', (int) $filters['sectorId']);
    }
    if (! empty($filters['productId'])) {
        $q->whereHas('items', function ($iq) use ($filters) {
            $iq->where('productId', (int) $filters['productId']);
        });
    }
    if (! empty($filters['quarantineStatus'])) {
        $q->where('status', $filters['quarantineStatus']);
    }
    if (! empty($filters['fromDate'])) {
        $q->whereDate('created_at', '>=', $filters['fromDate']);
    }
    if (! empty($filters['toDate'])) {
        $q->whereDate('created_at', '<=', $filters['toDate']);
    }

    return $q->orderByDesc('id')->limit(500)->get()->map(function ($entry) {
        // Collect product names from child items
        $productNames = $entry->items
            ->map(fn($item) => $item->product->productName ?? null)
            ->filter()
            ->implode(', ');

        return [
            'id' => $entry->id,
            'entryId' => $entry->entryNo ?? ('QE-'.$entry->id),
            'productRef' => $productNames ?: '-',
            'quarantineQty' => round((float) ($entry->totalQty ?? 0), 2),
            'uom' => '-',
            'reason' => $entry->reason ?? '-',
            'inspectionStatus' => $entry->status ?? '-',
            'date' => optional($entry->created_at)->toDateString() ?? '-',
        ];
    })->all();
}
}