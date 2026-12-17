<?php

namespace App\Services\Reports;

use App\Models\GoodsReceiveNote;
use App\Models\Rfq;
use App\Models\RfqVendor;
use App\Models\VendorContracts;
use App\Models\VendorProductPrice;
use App\Models\VendorCategoryCapabilities;
use Carbon\Carbon;
use App\Models\VendorKpiMonthly;
use App\Models\VendorScorecard;
use InvalidArgumentException;

class VendorPerformanceReportService
{
    private const TABS = [
        'vendor_scorecard',
        'monthly_kpi',
        'contract_compliance',
        'vendor_comparison',
        'delivery_performance',
        'response_analysis',
        'rfq_summary',
    ];

    public function generate(string $tab, array $filters): array
    {
        if (! in_array($tab, self::TABS, true)) {
            throw new InvalidArgumentException("Unsupported vendor performance report tab: {$tab}");
        }

        $rows = app(VendorPerformanceLiveService::class)->rows($tab, $filters);

        return [
            'rows' => $rows,
            'summary' => ['tab' => $tab, 'rowCount' => count($rows)],
            'filters' => $filters,
        ];
    }

    private function gradeFromScore(float $score, float $max = 100): string
    {
        $pct = $max > 0 ? ($score / $max) * 100 : 0;
        return match (true) {
            $pct >= 90 => 'Class A',
            $pct >= 75 => 'Class B',
            $pct >= 60 => 'Class C',
            default => 'Class D',
        };
    }

    private function vendorScorecard(array $filters): array
    {
        $q = VendorScorecard::query()
            ->with(['vendor', 'factorScores.factor']);
        if (! empty($filters['companyId'])) {
            $q->where('companyId', (int) $filters['companyId']);
        }
        if (! empty($filters['vendorId'])) {
            $q->where('vendorId', (int) $filters['vendorId']);
        }

        return $q->orderByDesc('scoreDate')->limit(500)->get()->map(function (VendorScorecard $card) {
            $vendor = $card->vendor;
            $factors = $card->factorScores ?? collect();
            $quality = (float) ($factors->firstWhere('factor.code', 'quality')?->scoreValue
                ?? $factors->firstWhere('code', 'quality')?->scoreValue
                ?? 0);
            $delivery = (float) ($factors->firstWhere('factor.code', 'delivery')?->scoreValue
                ?? $factors->firstWhere('code', 'delivery')?->scoreValue
                ?? 0);
            $financial = (float) ($factors->firstWhere('factor.code', 'financial')?->scoreValue
                ?? $factors->firstWhere('code', 'financial')?->scoreValue
                ?? 0);
            $total = (float) ($card->totalScore ?? 0);
            $max = (float) ($card->maxScore ?? 100);

            return [
                'id' => $card->id,
                'vendorCode' => $vendor->vendor_code ?? ('V'.$card->vendorId),
                'name' => $vendor->display_name ?? $vendor->legal_name ?? '-',
                'qualityScore' => round($quality, 2),
                'deliveryScore' => round($delivery, 2),
                'financialScore' => round($financial, 2),
                'overallGrade' => $this->gradeFromScore($total, $max),
                'totalScore' => round($total, 2),
            ];
        })->all();
    }

    private function monthlyKpi(array $filters): array
    {
        $q = VendorKpiMonthly::query()->with('vendor');
        if (!empty($filters['companyId'])) $q->where('company_id', (int) $filters['companyId']);
        if (!empty($filters['vendorId'])) $q->where('vendor_id', (int) $filters['vendorId']);
        foreach (['fromDate' => '>=', 'toDate' => '<='] as $key => $op) {
            if (!empty($filters[$key])) {
                $period = Carbon::parse($filters[$key]);
                $q->whereRaw("(year * 100 + month) {$op} ?", [$period->year * 100 + $period->month]);
            }
        }
        return $q->orderByDesc('year')->orderByDesc('month')->limit(500)->get()->map(fn ($k) => [
            'id' => $k->id, 'kpiMonth' => $k->period,
            'vendor' => $k->vendor?->display_name ?? $k->vendor?->legal_name ?? '-',
            'poCount' => $k->po_count, 'grnCount' => $k->grn_count,
            'onTimeRate' => $k->ontime_delivery_rate, 'qcPassRate' => $k->qc_pass_rate,
            'defectRate' => $k->defect_rate, 'leadDays' => $k->avg_lead_days,
            'overallScore' => $k->overall_score,
        ])->all();
    }


    private function contractCompliance(array $filters): array
    {
        $q = VendorContracts::query()->with('vendor');
        if (!empty($filters['companyId'])) $q->where('company_id', (int) $filters['companyId']);
        if (!empty($filters['vendorId'])) $q->where('vendor_id', (int) $filters['vendorId']);
        $today = Carbon::today()->toDateString();
        if (($filters['status'] ?? '') === 'expired') {
            $q->where('status', 'active')->whereDate('end_date', '<', $today);
        } elseif (($filters['status'] ?? '') === 'active') {
            $q->current();
        } elseif (!empty($filters['status'])) {
            $q->where('status', $filters['status']);
        }
        return $q->orderByDesc('id')->limit(500)->get()->map(fn ($c) => [
            'id' => $c->id, 'contractId' => $c->getAttributes()['contract_no'] ?? ('CTR-'.$c->id),
            'vendor' => $c->vendor?->display_name ?? $c->vendor?->legal_name ?? '-',
            'startDate' => $c->start_date ? Carbon::parse($c->start_date)->toDateString() : '-',
            'endDate' => $c->end_date ? Carbon::parse($c->end_date)->toDateString() : '-',
            'slaFulfillment' => null, 'riskLevel' => $c->vendor?->risk_level ?? '-',
            'status' => $c->status === 'active' && $c->end_date && Carbon::parse($c->end_date)->startOfDay()->lt(Carbon::today()) ? 'expired' : $c->status,
        ])->all();
    }


    private function vendorComparison(array $filters): array
    {
        $today = Carbon::today()->toDateString();
        $q = VendorProductPrice::query()->with(['vendor', 'product'])
            ->where('isActive', true)->whereHas('vendor', function ($v) use ($filters) {
                if (!empty($filters['companyId'])) $v->where('company_id', (int) $filters['companyId']);
            })->where(fn ($x) => $x->whereNull('effectiveFrom')->orWhereDate('effectiveFrom', '<=', $today))
            ->where(fn ($x) => $x->whereNull('effectiveTo')->orWhereDate('effectiveTo', '>=', $today));
        if (!empty($filters['productId'])) $q->where('productId', (int) $filters['productId']);
        if (!empty($filters['categoryId'])) {
            $cap = (new VendorCategoryCapabilities)->getTable();
            $price = (new VendorProductPrice)->getTable();
            $q->whereExists(function ($x) use ($cap, $price, $filters) {
                $x->selectRaw('1')->from($cap)->whereColumn("$cap.vendor_id", "$price.vendorId")
                    ->whereColumn("$cap.product_id", "$price.productId")->where("$cap.category_id", (int) $filters['categoryId']);
            });
        }
        $prices = $q->orderBy('productId')->orderBy('id')->limit(500)->get();
        $caps = VendorCategoryCapabilities::query()->whereIn('vendor_id', $prices->pluck('vendorId')->unique())->whereIn('product_id', $prices->pluck('productId')->unique())->get()->groupBy(fn ($c) => $c->vendor_id.':'.$c->product_id);
        return $prices->map(function ($p) use ($caps) {
            $cap = $caps->get($p->vendorId.':'.$p->productId)?->first();
            return [
                'id' => $p->id, 'rank' => null,
                'vendorProfile' => $p->vendor?->display_name ?? $p->vendor?->legal_name ?? '-',
                'productName' => $p->product?->productName ?? ('P-'.$p->productId),
                'unitQuotedPrice' => $p->unitPrice, 'leadTime' => $cap?->default_lead_days,
                'capabilityTier' => $cap?->capability_level ?? '-',
            ];
        })->all();
    }


    private function deliveryPerformance(array $filters): array
    {
        $q = GoodsReceiveNote::query()
            ->with(['vendor', 'purchaseOrder']);
        if (! empty($filters['companyId'])) {
            $q->where('companyId', (int) $filters['companyId']);
        }
        if (! empty($filters['vendorId'])) {
            $q->where('vendorId', (int) $filters['vendorId']);
        }
        if (! empty($filters['fromDate'])) {
            $q->whereDate('grnDate', '>=', $filters['fromDate']);
        }
        if (! empty($filters['toDate'])) {
            $q->whereDate('grnDate', '<=', $filters['toDate']);
        }

        return $q->orderByDesc('id')->limit(500)->get()->map(function (GoodsReceiveNote $grn) {
            $target = $grn->purchaseOrder->expectedDeliveryDate
                ?? $grn->purchaseOrder->deliveryDate
                ?? null;
            $actual = $grn->grnDate ?? $grn->receivedDate ?? null;
            $delay = null;
            if ($target && $actual) {
                $delay = \Carbon\Carbon::parse($target)->diffInDays(\Carbon\Carbon::parse($actual), false);
            }

            return [
                'id' => $grn->id,
                'grnCode' => $grn->grnNo,
                'poReference' => $grn->purchaseOrder->poNo ?? '-',
                'targetDelivery' => $target ? \Carbon\Carbon::parse($target)->toDateString() : '-',
                'actualDelivery' => $actual ? \Carbon\Carbon::parse($actual)->toDateString() : '-',
                'delayDays' => $delay,
                'otifStatus' => ($delay === null) ? '-' : ($delay <= 0 ? 'On time' : 'Late'),
            ];
        })->all();
    }

    private function responseAnalysis(array $filters): array
    {
        $q = RfqVendor::query()->with('vendor')->whereHas('rfq', function ($r) use ($filters) {
            if (!empty($filters['companyId'])) $r->where('companyId', (int) $filters['companyId']);
            if (!empty($filters['fromDate'])) $r->whereDate('issueDate', '>=', $filters['fromDate']);
            if (!empty($filters['toDate'])) $r->whereDate('issueDate', '<=', $filters['toDate']);
        });
        if (!empty($filters['vendorId'])) $q->where('vendorId', (int) $filters['vendorId']);
        return $q->get()->groupBy('vendorId')->map(function ($rows) {
            $v = $rows->first()->vendor;
            $responded = $rows->whereNotNull('respondedAt')->count();
            return [
                'id' => $rows->first()->vendorId, 'vendorCode' => $v?->vendor_code ?? '-',
                'name' => $v?->display_name ?? $v?->legal_name ?? '-',
                'invitedCount' => $rows->count(), 'respondedCount' => $responded,
                'pendingCount' => $rows->count() - $responded,
                'responseRate' => round(100 * $responded / $rows->count(), 2),
            ];
        })->values()->all();
    }


    private function rfqSummary(array $filters): array
    {
        if (! class_exists(Rfq::class)) {
            return [];
        }

        $q = Rfq::query();
        if (! empty($filters['companyId'])) {
            $q->where('companyId', (int) $filters['companyId']);
        }
        if (! empty($filters['fromDate'])) {
            $q->whereDate('issueDate', '>=', $filters['fromDate']);
        }
        if (! empty($filters['toDate'])) {
            $q->whereDate('issueDate', '<=', $filters['toDate']);
        }

        return $q->withCount('items')->orderByDesc('id')->limit(500)->get()->map(function ($rfq) {
            return [
                'id' => $rfq->id,
                'rfqCode' => $rfq->rfqNo ?? $rfq->rfqCode ?? ('RFQ-'.$rfq->id),
                'itemsCount' => $rfq->items_count ?? 0,
                'bidsReceived' => $rfq->quotationsReceived ?? 0,
                'lowestBid' => null,
                'estimatedSaving' => null,
                'status' => $rfq->status ?? '-',
            ];
        })->all();
    }
}