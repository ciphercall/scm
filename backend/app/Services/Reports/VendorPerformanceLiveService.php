<?php

namespace App\Services\Reports;

use App\Models\GoodsReceiveNote;
use App\Models\PurchaseOrder;
use App\Models\Rfq;
use App\Models\RfqVendor;
use App\Models\Vendor;
use App\Models\VendorCategoryCapabilities;
use App\Models\VendorContracts;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use InvalidArgumentException;

/**
 * Computes every Vendor Performance tab live from transaction data
 * (POs, GRNs, RFQs). No pre-filled KPI / scorecard tables needed.
 *
 * Row keys match the existing VendorPerformanceReportService, so the
 * React side does not change.
 */
class VendorPerformanceLiveService
{
    /** Entry point: one function per tab. */
    public function rows(string $tab, array $filters): array
    {
        return match ($tab) {
            'vendor_scorecard'     => $this->vendorScorecard($filters),
            'monthly_kpi'          => $this->monthlyKpi($filters),
            'contract_compliance'  => $this->contractCompliance($filters),
            'vendor_comparison'    => $this->vendorComparison($filters),
            'delivery_performance' => $this->deliveryPerformance($filters),
            'response_analysis'    => $this->responseAnalysis($filters),
            'rfq_summary'          => $this->rfqSummary($filters),
            default => throw new InvalidArgumentException("Unsupported vendor performance report tab: {$tab}"),
        };
    }

    /* ------------------------------------------------------------------ */
    /* 1. Vendor Scorecard                                                 */
    /* ------------------------------------------------------------------ */
    private function vendorScorecard(array $f): array
    {
        [$from, $to] = $this->range($f, 12);
        $byVendor = $this->grns($f, $from, $to)->groupBy('vendorId');
        $vendors = $this->vendorsById($byVendor->keys());
        $qc = $this->qcPassRates($f, $from, $to);

        return $byVendor->map(function (Collection $grns, $vendorId) use ($vendors, $qc) {
            $v = $vendors->get($vendorId);
            $stats = $this->summarise($grns);

            $delivery = $stats['onTimeRate'];
            $quality = $qc[$vendorId]['pass'] ?? null;
            $financial = null; // no data source yet
            $total = $this->average([$delivery, $quality, $financial]);

            return [
                'id' => $vendorId,
                'vendorCode' => $v?->vendor_code ?? ('V' . $vendorId),
                'name' => $this->vendorName($v),
                'qualityScore' => $quality,
                'deliveryScore' => $delivery,
                'financialScore' => $financial,
                'overallGrade' => $this->grade($total),
                'totalScore' => $total,
            ];
        })
            ->when(!empty($f['grade']), fn ($c) => $c->where('overallGrade', 'Class ' . strtoupper($f['grade'])))
            ->sortByDesc(fn ($r) => $r['totalScore'] ?? -1)->values()->take(500)->all();
    }

    /* ------------------------------------------------------------------ */
    /* 2. Monthly KPI                                                      */
    /* ------------------------------------------------------------------ */
    private function monthlyKpi(array $f): array
    {
        [$from, $to] = $this->range($f, 12);

        $grns = $this->grns($f, $from, $to)
            ->groupBy(fn ($g) => $g->vendorId . '|' . Carbon::parse($g->grnDate)->format('Y-m'));

        $pos = PurchaseOrder::query()
            ->when(!empty($f['vendorId']), fn ($q) => $q->where('vendorId', (int) $f['vendorId']))
            ->when(!empty($f['companyId']), fn ($q) => $q->whereIn(
                'vendorId',
                Vendor::query()->where('company_id', (int) $f['companyId'])->pluck('id')
            ))
            ->whereDate('poDate', '>=', $from->toDateString())
            ->whereDate('poDate', '<=', $to->toDateString())
            ->get(['id', 'vendorId', 'poDate', 'grandTotal'])
            ->groupBy(fn ($p) => $p->vendorId . '|' . Carbon::parse($p->poDate)->format('Y-m'));

        $keys = $grns->keys()->merge($pos->keys())->unique()->values();
        $vendors = $this->vendorsById($keys->map(fn ($k) => (int) explode('|', $k)[0])->unique());
        $qc = $this->qcPassRates($f, $from, $to);

        return $keys->map(function ($key) use ($grns, $pos, $vendors, $qc) {
            [$vendorId, $ym] = explode('|', $key);
            $stats = $this->summarise($grns->get($key, collect()));
            $quality = $qc[$key]['pass'] ?? null;
            $defect = $qc[$key]['defect'] ?? null;

            return [
                'id' => $key,
                'kpiMonth' => $ym,
                'vendor' => $this->vendorName($vendors->get((int) $vendorId)),
                'poCount' => $pos->get($key, collect())->count(),
                'grnCount' => $stats['grnCount'],
                'onTimeRate' => $stats['onTimeRate'],
                'qcPassRate' => $quality,
                'defectRate' => $defect,
                'leadDays' => $stats['avgLeadDays'],
                'overallScore' => $this->average([$stats['onTimeRate'], $quality]),
            ];
        })
            ->when(($f['performance'] ?? '') === 'good', fn ($c) => $c->filter(fn ($r) => ($r['overallScore'] ?? -1) >= 90))
            ->when(($f['performance'] ?? '') === 'average', fn ($c) => $c->filter(fn ($r) => $r['overallScore'] !== null && $r['overallScore'] >= 75 && $r['overallScore'] < 90))
            ->when(($f['performance'] ?? '') === 'poor', fn ($c) => $c->filter(fn ($r) => $r['overallScore'] !== null && $r['overallScore'] < 75))
            ->sortByDesc('kpiMonth')->values()->take(500)->all();
    }

    /* ------------------------------------------------------------------ */
    /* 3. Contract & Compliance                                            */
    /* ------------------------------------------------------------------ */
    private function contractCompliance(array $f): array
    {
        $today = Carbon::today();
        $contracts = VendorContracts::query()->with('vendor')
            ->when(!empty($f['companyId']), fn ($q) => $q->where('company_id', (int) $f['companyId']))
            ->when(!empty($f['vendorId']), fn ($q) => $q->where('vendor_id', (int) $f['vendorId']))
            ->when(($f['status'] ?? '') === 'expired', fn ($q) => $q->where('status', 'active')->whereDate('end_date', '<', $today->toDateString()))
            ->when(($f['status'] ?? '') === 'active', fn ($q) => $q->current())
            ->when(!empty($f['status']) && !in_array($f['status'], ['active', 'expired'], true), fn ($q) => $q->where('status', $f['status']))
            ->when(!empty($f['expiringDays']), fn ($q) => $q->where('status', 'active')
                ->whereDate('end_date', '>=', $today->toDateString())
                ->whereDate('end_date', '<=', $today->copy()->addDays((int) $f['expiringDays'])->toDateString()))
            ->orderByDesc('id')->limit(500)->get();

        // SLA fulfilment = vendor's lifetime on-time delivery rate
        $sla = GoodsReceiveNote::query()->with('purchaseOrder')
            ->whereIn('vendorId', $contracts->pluck('vendor_id')->unique())
            ->get()->groupBy('vendorId')
            ->map(fn ($g) => $this->summarise($g)['onTimeRate']);

        return $contracts->map(function ($c) use ($today, $sla) {
            $end = $c->end_date ? Carbon::parse($c->end_date)->startOfDay() : null;
            return [
                'id' => $c->id,
                'contractId' => $c->getAttributes()['contract_no'] ?? ('CTR-' . $c->id),
                'vendor' => $this->vendorName($c->vendor),
                'startDate' => $c->start_date ? Carbon::parse($c->start_date)->toDateString() : '-',
                'endDate' => $end ? $end->toDateString() : '-',
                'slaFulfillment' => $sla->get($c->vendor_id),
                'riskLevel' => $c->vendor?->risk_level ?? '-',
                'status' => ($c->status === 'active' && $end && $end->lt($today)) ? 'expired' : $c->status,
            ];
        })->all();
    }

    /* ------------------------------------------------------------------ */
    /* 4. Vendor Comparison (prices taken from real PO lines)              */
    /* ------------------------------------------------------------------ */
    private function vendorComparison(array $f): array
    {
        [$from, $to] = $this->range($f, 12);

        // ADJUST if your relation / column names differ (see notes).
        $pos = PurchaseOrder::query()->with('items')
            ->whereNotNull('vendorId')
            ->when(!empty($f['companyId']), fn ($q) => $q->whereIn(
                'vendorId',
                Vendor::query()->where('company_id', (int) $f['companyId'])->pluck('id')
            ))
            ->whereDate('poDate', '>=', $from->toDateString())
            ->whereDate('poDate', '<=', $to->toDateString())
            ->orderByDesc('id')->limit(2000)->get();

        // Load product names only if the item model has a `product` relation.
        $sample = $pos->first()?->items->first();
        if ($sample && method_exists($sample, 'product')) {
            $pos->load('items.product');
        }

        $lines = collect();
        foreach ($pos as $po) {
            foreach ($po->items as $it) {
                $price = $it->unitPrice ?? null;
                if (empty($it->productId) || $price === null) {
                    continue;
                }
                $lines->push([
                    'vendorId' => $po->vendorId,
                    'productId' => (int) $it->productId,
                    'productName' => $it->product?->productName ?? ('P-' . $it->productId),
                    'price' => (float) $price,
                    'leadDays' => $it->leadTimeDays,
                ]);
            }
        }

        if (!empty($f['productId'])) {
            $lines = $lines->where('productId', (int) $f['productId']);
        }
        if (!empty($f['vendorId'])) {
            $lines = $lines->where('vendorId', (int) $f['vendorId']);
        }
        if (!empty($f['categoryId'])) {
            $allowed = VendorCategoryCapabilities::query()
                ->where('category_id', (int) $f['categoryId'])->pluck('product_id')->unique();
            $lines = $lines->whereIn('productId', $allowed);
        }

        $vendors = $this->vendorsById($lines->pluck('vendorId')->unique());
        $caps = VendorCategoryCapabilities::query()
            ->whereIn('vendor_id', $lines->pluck('vendorId')->unique())
            ->whereIn('product_id', $lines->pluck('productId')->unique())
            ->get()->groupBy(fn ($c) => $c->vendor_id . ':' . $c->product_id);

        return $lines->groupBy(fn ($l) => $l['productId'] . ':' . $l['vendorId'])
            ->map(function ($g) use ($vendors, $caps) {
                $first = $g->first();
                $cap = $caps->get($first['vendorId'] . ':' . $first['productId'])?->first();
                return [
                    'productId' => $first['productId'],
                    'id' => $first['productId'] . '-' . $first['vendorId'],
                    'vendorProfile' => $this->vendorName($vendors->get($first['vendorId'])),
                    'productName' => $first['productName'],
                    'unitQuotedPrice' => round($g->avg('price'), 2),
                    'leadTime' => $cap?->default_lead_days ?? ($g->whereNotNull('leadDays')->avg('leadDays')),
                    'capabilityTier' => $cap?->capability_level ?? '-',
                ];
            })
            ->groupBy('productId')
            ->flatMap(function ($rows) {
                return $rows->sortBy('unitQuotedPrice')->values()
                    ->map(function ($r, $i) {
                        $r['rank'] = $i + 1;
                        unset($r['productId']);
                        return $r;
                    });
            })->take(500)->values()->all();
    }

    /* ------------------------------------------------------------------ */
    /* 5. Delivery Performance                                             */
    /* ------------------------------------------------------------------ */
    private function deliveryPerformance(array $f): array
    {
        [$from, $to] = $this->range($f, 3);

        return $this->grns($f, $from, $to)
            ->when(($f['otifStatus'] ?? '') === 'on_time', fn ($c) => $c->filter(fn ($g) => ($d = $this->delay($g)) !== null && $d <= 0))
            ->when(($f['otifStatus'] ?? '') === 'late', fn ($c) => $c->filter(fn ($g) => ($d = $this->delay($g)) !== null && $d > 0))
            ->take(500)->map(function ($grn) {
            $po = $grn->purchaseOrder;
            $target = $po?->expectedDeliveryDate ?? $po?->deliveryDate;
            $actual = $grn->grnDate ?? $grn->receivedDate ?? null;
            $delay = $this->delay($grn);

            return [
                'id' => $grn->id,
                'grnCode' => $grn->grnNo,
                'poReference' => $po?->poNo ?? '-',
                'targetDelivery' => $target ? Carbon::parse($target)->toDateString() : '-',
                'actualDelivery' => $actual ? Carbon::parse($actual)->toDateString() : '-',
                'delayDays' => $delay,
                'otifStatus' => $delay === null ? '-' : ($delay <= 0 ? 'On time' : 'Late'),
            ];
        })->values()->all();
    }

    /* ------------------------------------------------------------------ */
    /* 6. Response Analysis                                                */
    /* ------------------------------------------------------------------ */
    private function responseAnalysis(array $f): array
    {
        $rows = RfqVendor::query()->with('vendor')
            ->whereHas('rfq', function ($r) use ($f) {
                if (!empty($f['companyId'])) $r->where('companyId', (int) $f['companyId']);
                if (!empty($f['fromDate'])) $r->whereDate('issueDate', '>=', $f['fromDate']);
                if (!empty($f['toDate'])) $r->whereDate('issueDate', '<=', $f['toDate']);
            })
            ->when(!empty($f['vendorId']), fn ($q) => $q->where('vendorId', (int) $f['vendorId']))
            ->get();

        return $rows->groupBy('vendorId')->map(function ($g) {
            $v = $g->first()->vendor;
            $invited = $g->count();
            $responded = $g->whereNotNull('respondedAt')->count();
            return [
                'id' => $g->first()->vendorId,
                'vendorCode' => $v?->vendor_code ?? '-',
                'name' => $this->vendorName($v),
                'invitedCount' => $invited,
                'respondedCount' => $responded,
                'pendingCount' => $invited - $responded,
                'responseRate' => $invited ? round(100 * $responded / $invited, 2) : 0,
            ];
        })
            ->when(($f['responseStatus'] ?? '') === 'responded', fn ($c) => $c->filter(fn ($r) => $r['respondedCount'] > 0))
            ->when(($f['responseStatus'] ?? '') === 'pending', fn ($c) => $c->filter(fn ($r) => $r['pendingCount'] > 0))
            ->when(($f['responseStatus'] ?? '') === 'none', fn ($c) => $c->filter(fn ($r) => $r['respondedCount'] === 0))
            ->values()->all();
    }

    /* ------------------------------------------------------------------ */
    /* 7. RFQ Summary                                                      */
    /* ------------------------------------------------------------------ */
    private function rfqSummary(array $f): array
    {
        return Rfq::query()->withCount('items')
            ->when(!empty($f['companyId']), fn ($q) => $q->where('companyId', (int) $f['companyId']))
            ->when(!empty($f['fromDate']), fn ($q) => $q->whereDate('issueDate', '>=', $f['fromDate']))
            ->when(!empty($f['toDate']), fn ($q) => $q->whereDate('issueDate', '<=', $f['toDate']))
            ->orderByDesc('id')->limit(500)->get()
            ->map(fn ($rfq) => [
                'id' => $rfq->id,
                'rfqCode' => $rfq->rfqNo ?? $rfq->rfqCode ?? ('RFQ-' . $rfq->id),
                'itemsCount' => $rfq->items_count ?? 0,
                'bidsReceived' => $rfq->quotationsReceived ?? 0,
                'lowestBid' => null,        // needs the quotation lines model
                'estimatedSaving' => null,  // needs the quotation lines model
                'status' => $rfq->status ?? '-',
            ])->all();
    }

    /* ================================================================== */
    /* Helpers                                                             */
    /* ================================================================== */

    private function range(array $f, int $defaultMonths): array
    {
        $to = !empty($f['toDate']) ? Carbon::parse($f['toDate'])->endOfDay() : Carbon::now()->endOfDay();
        $from = !empty($f['fromDate'])
            ? Carbon::parse($f['fromDate'])->startOfDay()
            : $to->copy()->subMonths($defaultMonths)->startOfDay();
        return [$from, $to];
    }

    private function grns(array $f, Carbon $from, Carbon $to): Collection
    {
        return GoodsReceiveNote::query()->with(['vendor', 'purchaseOrder'])
            ->whereNotNull('vendorId')->whereNotNull('grnDate')
            ->when(!empty($f['companyId']), fn ($q) => $q->where('companyId', (int) $f['companyId']))
            ->when(!empty($f['vendorId']), fn ($q) => $q->where('vendorId', (int) $f['vendorId']))
            ->whereDate('grnDate', '>=', $from->toDateString())
            ->whereDate('grnDate', '<=', $to->toDateString())
            ->orderByDesc('id')->get();
    }

    /** Days late (positive) or early (negative or 0). Null if no target date. */
    private function delay($grn): ?int
    {
        $po = $grn->purchaseOrder;
        $target = $po?->expectedDeliveryDate ?? $po?->deliveryDate;
        $actual = $grn->grnDate ?? $grn->receivedDate ?? null;
        if (!$target || !$actual) {
            return null;
        }
        return (int) Carbon::parse($target)->startOfDay()
            ->diffInDays(Carbon::parse($actual)->startOfDay(), false);
    }

    private function leadDays($grn): ?int
    {
        $po = $grn->purchaseOrder;
        if (!$po?->poDate || !$grn->grnDate) {
            return null;
        }
        return max(0, (int) Carbon::parse($po->poDate)->startOfDay()
            ->diffInDays(Carbon::parse($grn->grnDate)->startOfDay(), false));
    }

    private function summarise(Collection $grns): array
    {
        $withTarget = 0;
        $onTime = 0;
        $leads = [];
        foreach ($grns as $g) {
            $d = $this->delay($g);
            if ($d !== null) {
                $withTarget++;
                if ($d <= 0) $onTime++;
            }
            $l = $this->leadDays($g);
            if ($l !== null) $leads[] = $l;
        }
        return [
            'grnCount' => $grns->count(),
            'onTimeRate' => $withTarget ? round(100 * $onTime / $withTarget, 2) : null,
            'avgLeadDays' => $leads ? round(array_sum($leads) / count($leads), 1) : null,
        ];
    }

    /**
     * QC pass / defect rate from PO line quantities (acceptedQty, rejectedQty).
     * Returns both keys: "vendorId" (whole range) and "vendorId|Y-m" (PO month).
     * pass = accepted / (accepted + rejected); defect = rejected / (accepted + rejected).
     * Lines with no QC result yet (accepted + rejected = 0) are skipped.
     */
    private function qcPassRates(array $f, Carbon $from, Carbon $to): array
    {
        $pos = PurchaseOrder::query()->with('items')
            ->whereNotNull('vendorId')
            ->when(!empty($f['vendorId']), fn ($q) => $q->where('vendorId', (int) $f['vendorId']))
            ->when(!empty($f['companyId']), fn ($q) => $q->whereIn(
                'vendorId',
                Vendor::query()->where('company_id', (int) $f['companyId'])->pluck('id')
            ))
            ->whereDate('poDate', '>=', $from->toDateString())
            ->whereDate('poDate', '<=', $to->toDateString())
            ->get();

        $tot = [];
        foreach ($pos as $po) {
            $keys = [(string) $po->vendorId, $po->vendorId . '|' . Carbon::parse($po->poDate)->format('Y-m')];
            foreach ($po->items as $it) {
                $acc = (float) $it->acceptedQty;
                $rej = (float) $it->rejectedQty;
                foreach ($keys as $k) {
                    $tot[$k]['acc'] = ($tot[$k]['acc'] ?? 0) + $acc;
                    $tot[$k]['rej'] = ($tot[$k]['rej'] ?? 0) + $rej;
                }
            }
        }

        $out = [];
        foreach ($tot as $k => $t) {
            $inspected = $t['acc'] + $t['rej'];
            if ($inspected > 0) {
                $out[$k] = [
                    'pass' => round(100 * $t['acc'] / $inspected, 2),
                    'defect' => round(100 * $t['rej'] / $inspected, 2),
                ];
            }
        }
        return $out;
    }

    private function average(array $values): ?float
    {
        $v = array_values(array_filter($values, fn ($x) => $x !== null));
        return $v ? round(array_sum($v) / count($v), 2) : null;
    }

    private function grade(?float $score): string
    {
        return match (true) {
            $score === null => '-',
            $score >= 90 => 'Class A',
            $score >= 75 => 'Class B',
            $score >= 60 => 'Class C',
            default => 'Class D',
        };
    }

    private function vendorsById($ids): Collection
    {
        return Vendor::query()->whereIn('id', collect($ids)->filter()->unique()->values())->get()->keyBy('id');
    }

    private function vendorName($v): string
    {
        return $v?->display_name ?? $v?->legal_name ?? '-';
    }
}