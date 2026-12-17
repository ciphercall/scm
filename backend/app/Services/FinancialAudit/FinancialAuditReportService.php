<?php

namespace App\Services\FinancialAudit;

use App\Models\CreditNote;
use App\Models\DebitNote;
use App\Models\GoodsReceiveNote;
use App\Models\ProductRequest;
use App\Models\Project;
use App\Models\PurchaseOrder;
use App\Models\PurchasePriceHistory;
use App\Models\PurchaseRequisition;
use App\Models\SupplierInvoice;
use App\Models\ThreeWayMatch;
use App\Models\WorkflowApproval;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class FinancialAuditReportService
{
    private const TABS = [
        'ap_aging',
        'workflow_approvals',
        'invoice_payments',
        'purchase_cost',
        'three_way_match',
        'debit_credit_notes',
        'spending_analysis',
    ];

    private const DOCUMENT_MODEL_MAP = [
        'purchase_order' => PurchaseOrder::class,
        'purchase_requisition' => PurchaseRequisition::class,
        'PURCHASE_REQUISITION' => PurchaseRequisition::class,
        'product_request' => ProductRequest::class,
        'grn' => GoodsReceiveNote::class,
        'goods_receive_note' => GoodsReceiveNote::class,
    ];

    public function generate(string $tab, array $filters): array
    {
        if (! in_array($tab, self::TABS, true)) {
            throw new InvalidArgumentException("Unsupported financial audit tab: {$tab}");
        }

        $method = match ($tab) {
            'ap_aging' => 'apAging',
            'workflow_approvals' => 'workflowApprovals',
            'invoice_payments' => 'invoicePayments',
            'purchase_cost' => 'purchaseCost',
            'three_way_match' => 'threeWayMatch',
            'debit_credit_notes' => 'debitCreditNotes',
            'spending_analysis' => 'spendingAnalysis',
        };

        $rows = $this->{$method}($filters);

        return [
            'rows' => $rows,
            'summary' => [
                'tab' => $tab,
                'rowCount' => count($rows),
            ],
            'filters' => $filters,
        ];
    }

    public static function supportedTabs(): array
    {
        return self::TABS;
    }

    private function apAging(array $filters): array
    {
        $asOf = Carbon::parse($filters['asOfDate'] ?? now()->toDateString())->startOfDay();

        $query = SupplierInvoice::query()
            ->with('vendor')
            ->where('companyId', (int) $filters['companyId'])
            ->where('balanceAmount', '>', 0)
            ->whereNotIn('status', ['cancelled', 'fully_paid']);

        if (! empty($filters['vendorId'])) {
            $query->where('vendorId', (int) $filters['vendorId']);
        }

        $buckets = [];

        foreach ($query->get() as $invoice) {
            $vendorId = (int) $invoice->vendorId;
            if (! isset($buckets[$vendorId])) {
                $vendor = $invoice->vendor;
                $buckets[$vendorId] = [
                    'vendorId' => $vendorId,
                    'vendorName' => $vendor
                        ? ($vendor->display_name ?? $vendor->legal_name ?? $vendor->vendor_code ?? 'Unknown')
                        : 'Unknown',
                    'currentBalance' => 0.0,
                    'bucket_1_30' => 0.0,
                    'bucket_31_60' => 0.0,
                    'bucket_61_90' => 0.0,
                    'bucket_over_90' => 0.0,
                    'totalOutstanding' => 0.0,
                ];
            }

            $balance = (float) $invoice->balanceAmount;
            $dueDate = $invoice->dueDate ? Carbon::parse($invoice->dueDate)->startOfDay() : $asOf;
            $daysOverdue = $dueDate->diffInDays($asOf, false);

            if ($daysOverdue <= 0) {
                $buckets[$vendorId]['currentBalance'] += $balance;
            } elseif ($daysOverdue <= 30) {
                $buckets[$vendorId]['bucket_1_30'] += $balance;
            } elseif ($daysOverdue <= 60) {
                $buckets[$vendorId]['bucket_31_60'] += $balance;
            } elseif ($daysOverdue <= 90) {
                $buckets[$vendorId]['bucket_61_90'] += $balance;
            } else {
                $buckets[$vendorId]['bucket_over_90'] += $balance;
            }

            $buckets[$vendorId]['totalOutstanding'] += $balance;
        }

        return collect($buckets)
            ->map(function (array $row) {
                return [
                    'vendorId' => $row['vendorId'],
                    'vendorName' => $row['vendorName'],
                    'currentBalance' => round($row['currentBalance'], 2),
                    'bucket_1_30' => round($row['bucket_1_30'], 2),
                    'bucket_31_60' => round($row['bucket_31_60'], 2),
                    'bucket_61_90' => round($row['bucket_61_90'], 2),
                    'bucket_over_90' => round($row['bucket_over_90'], 2),
                    'totalOutstanding' => round($row['totalOutstanding'], 2),
                ];
            })
            ->sortBy('vendorName')
            ->values()
            ->all();
    }

    private function workflowApprovals(array $filters): array
    {
        $from = Carbon::parse($filters['fromDate'])->startOfDay();
        $to = Carbon::parse($filters['toDate'])->endOfDay();
        $companyId = (int) $filters['companyId'];

        $query = WorkflowApproval::query()
            ->with(['assignedTo'])
            ->whereBetween('assignedAt', [$from, $to]);

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        } else {
            $query->where('status', 'pending');
        }

        if (! empty($filters['documentType'])) {
            $query->where('documentType', $filters['documentType']);
        }

        $rows = [];

        foreach ($query->orderByDesc('assignedAt')->limit(500)->get() as $approval) {
            $document = $this->resolveDocument($approval->documentType, (int) $approval->documentId);
            if (! $document) {
                continue;
            }

            $docCompanyId = (int) ($document->companyId ?? 0);
            if ($docCompanyId !== $companyId) {
                continue;
            }

            $initiator = null;
            $createdBy = $document->createdBy ?? null;
            if ($createdBy) {
                $initiatorUser = \App\Models\User::find($createdBy);
                if ($initiatorUser) {
                    $initiator = ['id' => $initiatorUser->id, 'name' => $initiatorUser->name];
                }
            }

            $assignedAt = $approval->assignedAt ? Carbon::parse($approval->assignedAt) : null;

            $rows[] = [
                'docRef' => $approval->documentNo
                    ?? ($document->poNo ?? $document->requestNo ?? $document->grnNo ?? (string) $approval->documentId),
                'documentType' => $approval->documentType,
                'documentId' => $approval->documentId,
                'initiator' => $initiator['name'] ?? '-',
                'initiatorId' => $initiator['id'] ?? null,
                'currentSignee' => $approval->assignedTo->name ?? '-',
                'currentSigneeId' => $approval->assignedToUserId,
                'pendingSince' => $assignedAt?->toIso8601String(),
                'pendingDays' => $assignedAt ? $assignedAt->diffInDays(now()) : null,
                'status' => $approval->status,
            ];
        }

        return $rows;
    }

    private function invoicePayments(array $filters): array
    {
        $query = SupplierInvoice::query()
            ->with('purchaseOrder')
            ->where('companyId', (int) $filters['companyId']);

        if (! empty($filters['vendorId'])) {
            $query->where('vendorId', (int) $filters['vendorId']);
        }

        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        $from = Carbon::parse($filters['fromDate'])->startOfDay();
        $to = Carbon::parse($filters['toDate'])->endOfDay();
        $query->whereBetween('invoiceDate', [$from, $to]);

        return $query->orderByDesc('invoiceDate')->limit(1000)->get()->map(function (SupplierInvoice $invoice) {
            return [
                'invoiceNo' => $invoice->invoiceNo,
                'invoiceId' => $invoice->id,
                'poLink' => $invoice->purchaseOrder->poNo ?? '-',
                'poId' => $invoice->poId,
                'grossAmount' => round((float) $invoice->grandTotal, 2),
                'paidAmount' => round((float) $invoice->paidAmount, 2),
                'outstanding' => round((float) $invoice->balanceAmount, 2),
                'paymentStatus' => $invoice->status,
            ];
        })->all();
    }

    private function purchaseCost(array $filters): array
    {
        $from = Carbon::parse($filters['fromDate'])->startOfDay();
        $to = Carbon::parse($filters['toDate'])->endOfDay();
        $periodDays = max(1, $from->diffInDays($to) + 1);
        $prevTo = $from->copy()->subDay();
        $prevFrom = $prevTo->copy()->subDays($periodDays - 1);
        $mid = $from->copy()->addDays((int) floor($periodDays / 2));

        $companyId = (int) $filters['companyId'];

        $baseQuery = function (Carbon $start, Carbon $end) use ($filters, $companyId) {
            $q = PurchasePriceHistory::query()
                ->whereBetween('priceDate', [$start->toDateString(), $end->toDateString()])
                ->whereIn('poId', function ($sub) use ($companyId) {
                    $sub->select('id')->from('purchase_orders')->where('companyId', $companyId);
                });

            if (! empty($filters['productId'])) {
                $q->where('productId', (int) $filters['productId']);
            }
            if (! empty($filters['vendorId'])) {
                $q->where('vendorId', (int) $filters['vendorId']);
            }

            return $q;
        };

        $current = $baseQuery($from, $to)
            ->select(
                'productId',
                DB::raw('AVG("unitPrice") as avg_price'),
                DB::raw('COUNT(*) as sample_count'),
                DB::raw('MAX("unitPrice") as last_price'),
                DB::raw('MAX("priceDate") as last_price_date')
            )
            ->groupBy('productId')
            ->get()
            ->keyBy('productId');

        $benchmark = $baseQuery($prevFrom, $prevTo)
            ->select('productId', DB::raw('AVG("unitPrice") as avg_price'))
            ->groupBy('productId')
            ->pluck('avg_price', 'productId');

        $firstHalf = $baseQuery($from, $mid->copy()->subDay()->max($from))
            ->select('productId', DB::raw('AVG("unitPrice") as avg_price'))
            ->groupBy('productId')
            ->pluck('avg_price', 'productId');

        $secondHalf = $baseQuery($mid, $to)
            ->select('productId', DB::raw('AVG("unitPrice") as avg_price'))
            ->groupBy('productId')
            ->pluck('avg_price', 'productId');

        $productIds = $current->keys()->all();
        $products = \App\Models\Product::query()
            ->whereIn('id', $productIds)
            ->get(['id', 'productId', 'productName'])
            ->keyBy('id');

        $rows = [];
        foreach ($current as $productId => $agg) {
            $avg = (float) $agg->avg_price;
            $bench = isset($benchmark[$productId]) ? (float) $benchmark[$productId] : null;
            $variance = $bench !== null ? round($avg - $bench, 2) : null;

            $h1 = isset($firstHalf[$productId]) ? (float) $firstHalf[$productId] : null;
            $h2 = isset($secondHalf[$productId]) ? (float) $secondHalf[$productId] : null;
            $trend = 'flat';
            if ($h1 !== null && $h2 !== null) {
                $delta = $h2 - $h1;
                if ($delta > 0.01) {
                    $trend = 'up';
                } elseif ($delta < -0.01) {
                    $trend = 'down';
                }
            }

            $product = $products->get($productId);
            $rows[] = [
                'productId' => (int) $productId,
                'productSku' => $product->productId ?? ('ID-'.$productId),
                'productName' => $product->productName ?? '-',
                'benchmarkCost' => $bench !== null ? round($bench, 2) : null,
                'avgProcurementCost' => round($avg, 2),
                'variance' => $variance,
                'trend' => $trend,
                'sampleCount' => (int) $agg->sample_count,
                'lastPrice' => round((float) $agg->last_price, 2),
                'lastPriceDate' => $agg->last_price_date,
            ];
        }

        return collect($rows)->sortBy('productSku')->values()->all();
    }

    private function threeWayMatch(array $filters): array
    {
        $from = Carbon::parse($filters['fromDate'])->startOfDay();
        $to = Carbon::parse($filters['toDate'])->endOfDay();
        $companyId = (int) $filters['companyId'];

        $invoiceQuery = SupplierInvoice::query()
            ->with(['purchaseOrder.items', 'grn'])
            ->where('companyId', $companyId)
            ->whereBetween('invoiceDate', [$from, $to]);

        if (! empty($filters['vendorId'])) {
            $invoiceQuery->where('vendorId', (int) $filters['vendorId']);
        }

        $invoices = $invoiceQuery->orderByDesc('invoiceDate')->limit(500)->get();
        $invoiceIds = $invoices->pluck('id')->all();
        $matches = ThreeWayMatch::query()
            ->whereIn('invoiceId', $invoiceIds)
            ->get()
            ->keyBy('invoiceId');

        $rows = [];
        foreach ($invoices as $invoice) {
            $match = $matches->get($invoice->id);
            $poQty = $invoice->purchaseOrder
                ? (float) $invoice->purchaseOrder->items->sum('quantity')
                : 0.0;

            $receivedQty = 0.0;
            if ($invoice->grnId) {
                $receivedQty = (float) DB::table('grn_items')
                    ->where('grnId', $invoice->grnId)
                    ->sum('receivedQty');
            } elseif ($invoice->grn) {
                $receivedQty = (float) ($invoice->grn->totalReceivedQty ?? 0);
            }

            $discrepancyStatus = $match->status
                ?? ($invoice->status === 'matched' ? 'matched' : ($invoice->status === 'mismatch' ? 'discrepancy' : ($invoice->isPoMatched && $invoice->isGrnMatched ? 'matched' : 'pending')));

            if (! empty($filters['status']) && $discrepancyStatus !== $filters['status']) {
                continue;
            }

            $systemAction = 'none';
            if ($match?->exceptionApproved || $discrepancyStatus === 'exception_approved') {
                $systemAction = 'exception_approved';
            } elseif ($discrepancyStatus === 'discrepancy' || $discrepancyStatus === 'mismatch') {
                $systemAction = 'hold_approval';
            } elseif ($discrepancyStatus === 'matched') {
                $systemAction = 'auto_clear';
            } elseif ($discrepancyStatus === 'pending') {
                $systemAction = 'awaiting_match';
            }

            $rows[] = [
                'invoiceId' => $invoice->id,
                'invoiceNo' => $invoice->invoiceNo,
                'poId' => $invoice->poId,
                'poNo' => $invoice->purchaseOrder->poNo ?? '-',
                'poQty' => round($poQty, 2),
                'grnId' => $invoice->grnId,
                'receivedQty' => round($receivedQty, 2),
                'invoicedValue' => round((float) $invoice->grandTotal, 2),
                'discrepancyStatus' => $discrepancyStatus,
                'systemAction' => $systemAction,
                'qtyVariance' => $match ? round((float) $match->qtyVariance, 2) : round($poQty - $receivedQty, 2),
                'priceVariance' => $match ? round((float) $match->priceVariance, 2) : null,
                'totalVariance' => $match ? round((float) $match->totalVariance, 2) : null,
                'exceptionApproved' => (bool) ($match->exceptionApproved ?? false),
            ];
        }

        return $rows;
    }

    private function debitCreditNotes(array $filters): array
    {
        $companyId = (int) $filters['companyId'];
        $noteType = $filters['noteType'] ?? 'all';
        $rows = collect();

        $mapCredit = function (CreditNote $note) {
            return [
                'noteId' => $note->creditNoteNo,
                'noteType' => 'credit',
                'originalInvoice' => $note->invoice->invoiceNo ?? '-',
                'invoiceId' => $note->invoiceId,
                'vendorEntity' => $note->vendor
                    ? ($note->vendor->display_name ?? $note->vendor->legal_name ?? '-')
                    : '-',
                'vendorId' => $note->vendorId,
                'adjustedType' => $note->reason ?? 'credit',
                'noteAmount' => round((float) ($note->totalAmount ?? $note->amount), 2),
                'authorization' => $note->status,
                'authorizedBy' => $note->approver->name ?? null,
                'noteDate' => optional($note->creditNoteDate)->toDateString(),
            ];
        };

        $mapDebit = function (DebitNote $note) {
            return [
                'noteId' => $note->debitNoteNo,
                'noteType' => 'debit',
                'originalInvoice' => $note->invoice->invoiceNo ?? '-',
                'invoiceId' => $note->invoiceId,
                'vendorEntity' => $note->vendor
                    ? ($note->vendor->display_name ?? $note->vendor->legal_name ?? '-')
                    : '-',
                'vendorId' => $note->vendorId,
                'adjustedType' => $note->reason ?? 'debit',
                'noteAmount' => round((float) ($note->totalAmount ?? $note->amount), 2),
                'authorization' => $note->status,
                'authorizedBy' => null,
                'noteDate' => optional($note->debitNoteDate)->toDateString(),
            ];
        };

        if ($noteType === 'all' || $noteType === 'credit') {
            $cq = CreditNote::query()
                ->with(['vendor', 'invoice', 'approver'])
                ->where('companyId', $companyId);
            if (! empty($filters['vendorId'])) {
                $cq->where('vendorId', (int) $filters['vendorId']);
            }
            if (! empty($filters['fromDate'])) {
                $cq->whereDate('creditNoteDate', '>=', $filters['fromDate']);
            }
            if (! empty($filters['toDate'])) {
                $cq->whereDate('creditNoteDate', '<=', $filters['toDate']);
            }
            if (! empty($filters['status'])) {
                $cq->where('status', $filters['status']);
            }
            $rows = $rows->merge($cq->limit(500)->get()->map($mapCredit));
        }

        if ($noteType === 'all' || $noteType === 'debit') {
            $dq = DebitNote::query()
                ->with(['vendor', 'invoice'])
                ->where('companyId', $companyId);
            if (! empty($filters['vendorId'])) {
                $dq->where('vendorId', (int) $filters['vendorId']);
            }
            if (! empty($filters['fromDate'])) {
                $dq->whereDate('debitNoteDate', '>=', $filters['fromDate']);
            }
            if (! empty($filters['toDate'])) {
                $dq->whereDate('debitNoteDate', '<=', $filters['toDate']);
            }
            if (! empty($filters['status'])) {
                $dq->where('status', $filters['status']);
            }
            $rows = $rows->merge($dq->limit(500)->get()->map($mapDebit));
        }

        return $rows->sortByDesc('noteDate')->values()->all();
    }

    private function spendingAnalysis(array $filters): array
    {
        $query = Project::query()
            ->with('sector')
            ->where('companyId', (int) $filters['companyId'])
            ->whereIn('status', ['planning', 'active', 'on_hold', 'completed']);

        if (! empty($filters['sectorId'])) {
            $query->where('sectorId', (int) $filters['sectorId']);
        }

        if (! empty($filters['fromDate'])) {
            $query->where(function ($q) use ($filters) {
                $q->whereNull('endDate')
                    ->orWhereDate('endDate', '>=', $filters['fromDate']);
            });
        }
        if (! empty($filters['toDate'])) {
            $query->where(function ($q) use ($filters) {
                $q->whereNull('startDate')
                    ->orWhereDate('startDate', '<=', $filters['toDate']);
            });
        }

        return $query->orderBy('projectCode')->limit(500)->get()->map(function (Project $project) {
            $budget = (float) ($project->budget ?? 0);
            $spent = (float) ($project->spent ?? 0);
            $free = round($budget - $spent, 2);
            $burn = $budget > 0 ? round(($spent / $budget) * 100, 2) : 0.0;

            return [
                'costCenter' => $project->sector
                    ? ($project->sector->nameEn ?? $project->sector->name ?? $project->sector->sectorName ?? 'Sector #'.$project->sectorId)
                    : ($project->sectorId ? 'Sector #'.$project->sectorId : '-'),
                'budgetHead' => $project->projectName ?? $project->projectCode ?? '-',
                'projectId' => $project->id,
                'projectCode' => $project->projectCode,
                'consumedFund' => round($spent, 2),
                'budget' => round($budget, 2),
                'freeBalance' => $free,
                'burnRatePercent' => $burn,
            ];
        })->all();
    }

    private function resolveDocument(?string $documentType, int $documentId): ?object
    {
        if (! $documentType || $documentId <= 0) {
            return null;
        }

        $class = self::DOCUMENT_MODEL_MAP[$documentType]
            ?? self::DOCUMENT_MODEL_MAP[strtolower($documentType)]
            ?? null;

        if (! $class) {
            return null;
        }

        return $class::query()->find($documentId);
    }
}
