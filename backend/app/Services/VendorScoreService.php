<?php

namespace App\Services;

use App\Models\ApprovedVendorList;
use App\Models\GoodsReceiveNote;
use App\Models\GrnItem;
use App\Models\QcInspection;
use App\Models\Vendor;
use App\Models\VendorProductScore;
use App\Models\VendorQuotationItem;
use App\Models\VendorReviewCycle;
use App\Models\VendorReturnItem;
use App\Models\VendorScoreFactor;
use App\Models\VendorScorecard;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class VendorScoreService
{
    private ?Collection $defaultFactorsCache = null;

    private array $productMetricsCache = [];

    public function ensureDefaultFactors(): Collection
    {
        if ($this->defaultFactorsCache !== null) {
            return $this->defaultFactorsCache;
        }

        $defaults = [
            ['factorCode' => 'price_competitiveness', 'factorName' => 'Price Competitiveness', 'weightPercent' => 25],
            ['factorCode' => 'on_time_delivery', 'factorName' => 'On-time Delivery', 'weightPercent' => 25],
            ['factorCode' => 'qc_pass_rate', 'factorName' => 'QC Pass Rate', 'weightPercent' => 20],
            ['factorCode' => 'return_rate', 'factorName' => 'Return Rate', 'weightPercent' => 15],
            ['factorCode' => 'responsiveness', 'factorName' => 'Responsiveness / Lead Time', 'weightPercent' => 15],
        ];

        foreach ($defaults as $factor) {
            VendorScoreFactor::query()->updateOrCreate(
                ['factorCode' => $factor['factorCode']],
                $factor + ['isActive' => true]
            );
        }

        return $this->defaultFactorsCache = VendorScoreFactor::query()->where('isActive', true)->orderBy('id')->get();
    }

    public function buildScorecard(int $companyId, int $vendorId, int $productId, ?int $userId = null, ?Carbon $scoreDate = null): VendorScorecard
    {
        $vendor = Vendor::query()->find($vendorId);

        if (!$vendor) {
            throw new InvalidArgumentException('Vendor not found.');
        }

        $scoreDate = $scoreDate ?? now();
        $factors = $this->ensureDefaultFactors();
        $productMetrics = $this->buildProductMetrics($productId);
        $factorScores = $this->calculateFactorScoresFromMetrics($vendorId, $factors, $productMetrics);

        return $this->persistScorecard($companyId, $vendorId, $productId, $userId, $scoreDate, $factorScores);
    }

    public function getPreferredVendorsForProduct(int $companyId, int $productId, ?int $userId = null): Collection
    {
        $vendorIds = ApprovedVendorList::query()
            ->active()
            ->where('companyId', $companyId)
            ->where('productId', $productId)
            ->pluck('vendorId');

        if ($vendorIds->isEmpty()) {
            $vendorIds = VendorQuotationItem::query()
                ->join('vendor_quotations', 'vendor_quotation_items.quotationId', '=', 'vendor_quotations.id')
                ->where('vendor_quotation_items.productId', $productId)
                ->where('vendor_quotation_items.isAwarded', true)
                ->whereIn('vendor_quotations.status', ['selected', 'approved'])
                ->whereNull('vendor_quotations.deleted_at')
                ->pluck('vendor_quotations.vendorId')
                ->filter()
                ->unique()
                ->values();
        }

        $vendorIds = $vendorIds
            ->map(fn ($vendorId) => (int) $vendorId)
            ->filter()
            ->unique()
            ->values();

        if ($vendorIds->isEmpty()) {
            return collect();
        }

        $validVendorIds = Vendor::query()
            ->whereIn('id', $vendorIds)
            ->pluck('id')
            ->map(fn ($vendorId) => (int) $vendorId)
            ->values();

        if ($validVendorIds->isEmpty()) {
            return collect();
        }

        $scoreDate = now();
        $factors = $this->ensureDefaultFactors();
        $productMetrics = $this->buildProductMetrics($productId);

        return $validVendorIds->map(
            fn (int $vendorId) => $this->persistScorecard(
                $companyId,
                $vendorId,
                $productId,
                $userId,
                $scoreDate,
                $this->calculateFactorScoresFromMetrics($vendorId, $factors, $productMetrics),
            )
        )
            ->sortByDesc('totalScore')
            ->values();
    }

    public function calculateFactorScores(int $vendorId, int $productId, Collection $factors): Collection
    {
        return $this->calculateFactorScoresFromMetrics($vendorId, $factors, $this->buildProductMetrics($productId));
    }

    private function calculateFactorScoresFromMetrics(int $vendorId, Collection $factors, array $productMetrics): Collection
    {
        return $factors->map(function (VendorScoreFactor $factor) use ($vendorId, $productMetrics) {
            return match ($factor->factorCode) {
                'price_competitiveness' => $this->priceFactorFromMetrics($factor, $vendorId, $productMetrics),
                'on_time_delivery' => $this->deliveryFactorFromMetrics($factor, $vendorId, $productMetrics),
                'qc_pass_rate' => $this->qcFactorFromMetrics($factor, $vendorId, $productMetrics),
                'return_rate' => $this->returnFactorFromMetrics($factor, $vendorId, $productMetrics),
                'responsiveness' => $this->responsivenessFactorFromMetrics($factor, $vendorId, $productMetrics),
                default => [
                    'factor' => $factor,
                    'rawValue' => 0,
                    'scoreValue' => 0,
                    'weightPercent' => $factor->weightPercent,
                    'note' => 'Unsupported factor.',
                ],
            };
        });
    }

    private function priceFactorFromMetrics(VendorScoreFactor $factor, int $vendorId, array $productMetrics): array
    {
        $vendorAverage = (float) ($productMetrics['quote_stats'][$vendorId]['avg_unit_price'] ?? 0.0);
        $bestAverage = (float) $productMetrics['best_avg_price'];
        $score = $vendorAverage > 0 && $bestAverage > 0 ? min(round(($bestAverage / $vendorAverage) * 100, 2), 100.0) : 50.0;

        return [
            'factor' => $factor,
            'rawValue' => $vendorAverage,
            'scoreValue' => $score,
            'weightPercent' => $factor->weightPercent,
            'note' => 'Compared against the best observed quoted average price for this product.',
        ];
    }

    private function deliveryFactorFromMetrics(VendorScoreFactor $factor, int $vendorId, array $productMetrics): array
    {
        $deliveryStats = $productMetrics['delivery_stats'][$vendorId] ?? ['total' => 0, 'on_time' => 0];
        $total = (int) $deliveryStats['total'];
        $onTime = (int) $deliveryStats['on_time'];
        $score = $total > 0 ? round(($onTime / $total) * 100, 2) : 50.0;

        return [
            'factor' => $factor,
            'rawValue' => $score,
            'scoreValue' => $score,
            'weightPercent' => $factor->weightPercent,
            'note' => 'Derived from GRN delivery dates against expected PO delivery dates for this product.',
        ];
    }

    private function qcFactorFromMetrics(VendorScoreFactor $factor, int $vendorId, array $productMetrics): array
    {
        $qcStats = $productMetrics['qc_stats'][$vendorId] ?? ['total' => 0, 'passed' => 0];
        $total = (int) $qcStats['total'];
        $passed = (int) $qcStats['passed'];
        $score = $total > 0 ? round(($passed / $total) * 100, 2) : 50.0;

        return [
            'factor' => $factor,
            'rawValue' => $score,
            'scoreValue' => $score,
            'weightPercent' => $factor->weightPercent,
            'note' => 'Derived from completed QC inspections for this vendor-product combination.',
        ];
    }

    private function returnFactorFromMetrics(VendorScoreFactor $factor, int $vendorId, array $productMetrics): array
    {
        $returnedQty = (float) ($productMetrics['returned_qty'][$vendorId] ?? 0.0);
        $receivedQty = (float) ($productMetrics['received_qty'][$vendorId] ?? 0.0);
        $returnRate = $receivedQty > 0 ? round(($returnedQty / $receivedQty) * 100, 2) : 0;
        $score = max(0.0, round(100 - $returnRate, 2));

        return [
            'factor' => $factor,
            'rawValue' => $returnRate,
            'scoreValue' => $score,
            'weightPercent' => $factor->weightPercent,
            'note' => 'Lower return rate produces a stronger score.',
        ];
    }

    private function responsivenessFactorFromMetrics(VendorScoreFactor $factor, int $vendorId, array $productMetrics): array
    {
        $vendorLead = (float) ($productMetrics['quote_stats'][$vendorId]['avg_lead_time'] ?? 0.0);
        $bestLead = (float) $productMetrics['best_lead_time'];

        if ($vendorLead <= 0 || $bestLead <= 0) {
            $score = 50.0;
        } else {
            $score = min(round(($bestLead / $vendorLead) * 100, 2), 100.0);
        }

        return [
            'factor' => $factor,
            'rawValue' => $vendorLead,
            'scoreValue' => $score,
            'weightPercent' => $factor->weightPercent,
            'note' => 'Shorter quoted lead time scores higher for the same product.',
        ];
    }

    private function generateScorecardNo(int $vendorId, int $productId, Carbon $scoreDate): string
    {
$year = now()->format('y');   
    $month = now()->format('m');  

    $prefix = "VSC-{$year}{$month}";

    $last = VendorScorecards::withTrashed()
        ->where('scorecardNo', 'like', "{$prefix}%")
        ->lockForUpdate()
        ->orderByDesc('id')
        ->first();

    $number = $last
        ? intval(substr($last->scorecardNo, strlen($prefix))) + 1
        : 1;

    return $prefix . $number;    }

    private function persistScorecard(
        int $companyId,
        int $vendorId,
        int $productId,
        ?int $userId,
        Carbon $scoreDate,
        Collection $factorScores,
    ): VendorScorecard {
        $totalScore = round($factorScores->sum(fn (array $item) => ($item['scoreValue'] * $item['weightPercent']) / 100), 2);
        $reviewCycle = VendorReviewCycle::query()->updateOrCreate(
            [
                'companyId' => $companyId,
                'vendorId' => $vendorId,
                'periodStart' => $scoreDate->copy()->startOfMonth()->toDateString(),
                'periodEnd' => $scoreDate->copy()->endOfMonth()->toDateString(),
            ],
            ['status' => 'open']
        );

        return DB::transaction(function () use ($companyId, $vendorId, $productId, $userId, $scoreDate, $reviewCycle, $factorScores, $totalScore) {
            $scorecard = VendorScorecard::query()->updateOrCreate(
                [
                    'companyId' => $companyId,
                    'vendorId' => $vendorId,
                    'productId' => $productId,
                    'scoreDate' => $scoreDate->toDateString(),
                ],
                [
                    'scorecardNo' => $this->generateScorecardNo($vendorId, $productId, $scoreDate),
                    'reviewCycleId' => $reviewCycle->id,
                    'totalScore' => $totalScore,
                    'maxScore' => 100,
                    'status' => 'calculated',
                    'createdBy' => $userId,
                ]
            );

            foreach ($factorScores as $factorScore) {
                VendorProductScore::query()->updateOrCreate(
                    [
                        'scorecardId' => $scorecard->id,
                        'factorId' => $factorScore['factor']->id,
                    ],
                    [
                        'rawValue' => $factorScore['rawValue'],
                        'scoreValue' => $factorScore['scoreValue'],
                        'calculationNote' => $factorScore['note'],
                    ]
                );
            }

            return $scorecard->fresh(['vendor', 'product', 'factorScores.factor']);
        });
    }

    private function buildProductMetrics(int $productId): array
    {
        if (array_key_exists($productId, $this->productMetricsCache)) {
            return $this->productMetricsCache[$productId];
        }

        $quoteStats = VendorQuotationItem::query()
            ->join('vendor_quotations', 'vendor_quotation_items.quotationId', '=', 'vendor_quotations.id')
            ->select(
                'vendor_quotations.vendorId as vendor_id',
                DB::raw('AVG("vendor_quotation_items"."unitPrice") as avg_unit_price'),
                DB::raw('AVG("vendor_quotation_items"."leadTimeDays") as avg_lead_time')
            )
            ->where('vendor_quotation_items.productId', $productId)
            ->where('vendor_quotation_items.isAwarded', true)
            ->whereIn('vendor_quotations.status', ['selected', 'approved'])
            ->whereNull('vendor_quotations.deleted_at')
            ->groupBy('vendor_quotations.vendorId')
            ->get()
            ->mapWithKeys(fn ($row) => [
                (int) $row->vendor_id => [
                    'avg_unit_price' => (float) $row->avg_unit_price,
                    'avg_lead_time' => (float) $row->avg_lead_time,
                ],
            ])
            ->all();

        $deliveryStats = GoodsReceiveNote::query()
            ->join('purchase_orders', 'goods_receive_notes.poId', '=', 'purchase_orders.id')
            ->select(
                'goods_receive_notes.vendorId as vendor_id',
                DB::raw('COUNT(DISTINCT "goods_receive_notes"."id") as total_deliveries'),
                // Delivery columns were removed from GRN in May 2026; use grnDate as the receipt date proxy.
                DB::raw('COUNT(DISTINCT CASE WHEN "goods_receive_notes"."grnDate" IS NOT NULL AND "purchase_orders"."expectedDeliveryDate" IS NOT NULL AND "goods_receive_notes"."grnDate" <= "purchase_orders"."expectedDeliveryDate" THEN "goods_receive_notes"."id" END) as on_time_deliveries')
            )
            ->whereNull('purchase_orders.deleted_at')
            ->whereExists(function ($query) use ($productId) {
                $query->select(DB::raw(1))
                    ->from('grn_items')
                    ->whereColumn('grn_items.grnId', 'goods_receive_notes.id')
                    ->where('grn_items.productId', $productId);
            })
            ->groupBy('goods_receive_notes.vendorId')
            ->get()
            ->mapWithKeys(fn ($row) => [
                (int) $row->vendor_id => [
                    'total' => (int) $row->total_deliveries,
                    'on_time' => (int) $row->on_time_deliveries,
                ],
            ])
            ->all();

        $qcStats = QcInspection::query()
            ->join('goods_receive_notes', 'qc_inspections.grnId', '=', 'goods_receive_notes.id')
            ->select(
                'goods_receive_notes.vendorId as vendor_id',
                DB::raw('COUNT(*) as total_inspections'),
                DB::raw("SUM(CASE WHEN \"qc_inspections\".\"result\" = 'passed' THEN 1 ELSE 0 END) as passed_inspections")
            )
            ->where('qc_inspections.productId', $productId)
            ->where('qc_inspections.status', 'completed')
            ->whereNull('goods_receive_notes.deleted_at')
            ->groupBy('goods_receive_notes.vendorId')
            ->get()
            ->mapWithKeys(fn ($row) => [
                (int) $row->vendor_id => [
                    'total' => (int) $row->total_inspections,
                    'passed' => (int) $row->passed_inspections,
                ],
            ])
            ->all();

        $returnedQty = VendorReturnItem::query()
            ->join('vendor_returns', 'vendor_return_items.returnId', '=', 'vendor_returns.id')
            ->select('vendor_returns.vendorId as vendor_id', DB::raw('SUM("vendor_return_items"."quantity") as returned_qty'))
            ->where('vendor_return_items.productId', $productId)
            ->whereNull('vendor_returns.deleted_at')
            ->groupBy('vendor_returns.vendorId')
            ->get()
            ->mapWithKeys(fn ($row) => [(int) $row->vendor_id => (float) $row->returned_qty])
            ->all();

        $receivedQty = GrnItem::query()
            ->join('goods_receive_notes', 'grn_items.grnId', '=', 'goods_receive_notes.id')
            ->select('goods_receive_notes.vendorId as vendor_id', DB::raw('SUM("grn_items"."receivedQty") as received_qty'))
            ->where('grn_items.productId', $productId)
            ->whereNull('goods_receive_notes.deleted_at')
            ->groupBy('goods_receive_notes.vendorId')
            ->get()
            ->mapWithKeys(fn ($row) => [(int) $row->vendor_id => (float) $row->received_qty])
            ->all();

        return $this->productMetricsCache[$productId] = [
            'quote_stats' => $quoteStats,
            'best_avg_price' => (float) (collect($quoteStats)->pluck('avg_unit_price')->filter(fn ($value) => $value > 0)->min() ?? 0.0),
            'best_lead_time' => (float) (collect($quoteStats)->pluck('avg_lead_time')->filter(fn ($value) => $value > 0)->min() ?? 0.0),
            'delivery_stats' => $deliveryStats,
            'qc_stats' => $qcStats,
            'returned_qty' => $returnedQty,
            'received_qty' => $receivedQty,
        ];
    }
}