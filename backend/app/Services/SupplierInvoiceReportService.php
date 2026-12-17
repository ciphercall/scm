<?php

namespace App\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use App\Models\GoodsReceiveNote;

/**
 * Supplier invoice / payment / payable reports.
 *
 * Paid amounts come from supplier_invoices itself (paidAmount, advanceAdjusted, creditNoteAdjusted);
 * there is no per-invoice payment table in the SCM database.
 * Sector is taken from the invoice's Purchase Order (purchase_orders.sectorId - check this column exists).
 */
class SupplierInvoiceReportService
{
    public const TABS = [
        'inv_detail'         => 'Invoice Details',
        'inv_payment'        => 'Paid Invoices',
        'inv_payable'        => 'Payable (Outstanding)',
        'inv_aging'          => 'Payable Aging',
        'inv_vendor_payable' => 'Vendor Wise Payable',
    ];

    // field => [table, column]
    public const OPTION_SOURCES = [
        'invoiceNo' => ['supplier_invoices', 'invoiceNo'],
        'poNo'      => ['purchase_orders', 'poNo'],
        'grnNo'     => ['(model)', 'grnNo'], // table resolved from GoodsReceiveNote in options()
        'vendor'    => ['vendors', 'display_name'],
    ];

    private const EXCLUDED_STATUS = ['draft', 'cancelled', 'rejected']; // never payable

    public function report(string $tab, array $f, ?array $scope): array
    {
        $limit = (int) ($f['per_page'] ?? 5000);

        $rows = match ($tab) {
            'inv_detail'         => $this->applyComputedFilters(
                                        $this->invoices($f, $scope, false)->orderBy('si.invoiceDate')->orderBy('si.id')->get(), $f
                                    )->take($limit),
            'inv_payment'        => $this->applyComputedFilters(
                                        $this->invoices($f, $scope, true)->whereRaw('COALESCE(si."paidAmount", 0) > 0')
                                            ->orderBy('si.invoiceDate')->orderBy('si.id')->get(), $f
                                    )->take($limit),
            'inv_payable'        => $this->payableRows($f, $scope)->take($limit),
            'inv_aging'          => $this->aging($f, $scope),
            'inv_vendor_payable' => $this->vendorPayable($f, $scope),
        };

        return ['rows' => $rows->values()->map(fn ($r) => (array) $r)->all()];
    }

    /** Real GRN table name, taken from the model (it is not called "grns"). */
    private function grnTable(): string
    {
        return (new GoodsReceiveNote())->getTable();
    }

    public function options(string $field, ?array $scope): array
    {
        [$table, $column] = $field === 'grnNo'
            ? [$this->grnTable(), 'grnNo']
            : self::OPTION_SOURCES[$field];

        try {
            return DB::table($table)
                ->whereNotNull($column)
                ->distinct()->orderBy($column)->limit(3000)
                ->pluck($column)->map(fn ($v) => (string) $v)->all();
        } catch (\Throwable $e) {
            Log::error("SupplierInvoiceReport options[$field] failed: " . $e->getMessage());
            return [];
        }
    }

    /** Base invoice query with paid / balance / due calculations. */
    private function invoices(array $f, ?array $scope, bool $payableOnly)
    {
        $paid    = 'COALESCE(si."paidAmount", 0) + COALESCE(si."advanceAdjusted", 0) + COALESCE(si."creditNoteAdjusted", 0)';
        $dueDate = 'COALESCE(si."dueDate", si."invoiceDate")::date';

        $q = DB::table('supplier_invoices as si')
            ->leftJoin('vendors as v', 'v.id', '=', 'si.vendorId')
            ->leftJoin('purchase_orders as po', 'po.id', '=', 'si.poId')
            ->leftJoin($this->grnTable() . ' as g', 'g.id', '=', 'si.grnId')
            ->leftJoin('sectors as s', 's.id', '=', 'po.sectorId')
            ->whereNull('si.deleted_at')
            ->selectRaw('
                si.id AS "id", si.id AS "invoiceId", si."invoiceNo", si."vendorInvoiceNo", si."invoiceDate", si."vendorId",
                COALESCE(v.display_name, v.legal_name) AS "vendorName",
                po."poNo", g."grnNo", s.name AS "sectorName", si."companyId", po."sectorId",
                si."subtotal", si."grandTotal", si."status", si."paymentType", si."paymentHead",
                CASE WHEN COALESCE(si."isPoMatched", false) AND COALESCE(si."isGrnMatched", false)
                      AND COALESCE(si."isQtyMatched", false) AND COALESCE(si."isPriceMatched", false)
                     THEN \'Matched\' ELSE \'Mismatch\' END AS "matchStatus",
                ' . $dueDate . ' AS "dueDate",
                (' . $paid . ') AS "paidAmount",
                GREATEST(si."grandTotal" - (' . $paid . '), 0) AS "balanceAmount",
                CASE WHEN (' . $paid . ') <= 0 THEN \'Unpaid\'
                     WHEN (' . $paid . ') >= si."grandTotal" THEN \'Fully paid\'
                     ELSE \'Partially paid\' END AS "paymentState",
                GREATEST((CURRENT_DATE - ' . $dueDate . '), 0) AS "daysOverdue",
                CASE WHEN ' . $dueDate . ' < CURRENT_DATE THEN \'Overdue\'
                     WHEN ' . $dueDate . ' = CURRENT_DATE THEN \'Due today\'
                     ELSE \'Not due\' END AS "dueState"
            ');

        if ($scope !== null)          $q->whereIn('po.sectorId', $scope ?: [-1]);
        if (!empty($f['companyId']))  $q->where('si.companyId', $f['companyId']);
        if (!empty($f['sectorId']))   $q->where('po.sectorId', $f['sectorId']);
        if (!empty($f['invoiceNo']))  $q->where('si.invoiceNo', 'ilike', '%' . $f['invoiceNo'] . '%');
        if (!empty($f['poNo']))       $q->where('po.poNo', 'ilike', '%' . $f['poNo'] . '%');
        if (!empty($f['grnNo']))      $q->where('g.grnNo', 'ilike', '%' . $f['grnNo'] . '%');
        if (!empty($f['vendor'])) {
            $q->where(fn ($w) => $w->where('v.display_name', 'ilike', '%' . $f['vendor'] . '%')
                                   ->orWhere('v.legal_name', 'ilike', '%' . $f['vendor'] . '%'));
        }
        if (!empty($f['status']))     $q->where('si.status', $f['status']);
        if (!empty($f['dateFrom']))   $q->whereDate('si.invoiceDate', '>=', $f['dateFrom']);
        if (!empty($f['dateTo']))     $q->whereDate('si.invoiceDate', '<=', $f['dateTo']);

        if ($payableOnly) {
            $q->whereNotIn('si.status', self::EXCLUDED_STATUS);
        }
        return $q;
    }

    /** paymentState / dueState are computed, so they are filtered after the query. */
    private function applyComputedFilters(Collection $rows, array $f): Collection
    {
        if (!empty($f['paymentState'])) $rows = $rows->where('paymentState', $f['paymentState']);
        if (!empty($f['dueState']))     $rows = $rows->where('dueState', $f['dueState']);
        return $rows->values();
    }

    private function payableRows(array $f, ?array $scope): Collection
    {
        $rows = $this->invoices($f, $scope, true)
            ->orderBy('vendorName')->orderBy('dueDate')
            ->get()
            ->filter(fn ($r) => (float) $r->balanceAmount > 0.004);

        return $this->applyComputedFilters($rows, $f);
    }

    /** Buckets are measured against the "To Date" (as-on date), not today. */
    private function aging(array $f, ?array $scope): Collection
    {
        $asOn = strtotime($f['dateTo'] ?? date('Y-m-d'));

        return $this->payableRows($f, $scope)
            ->groupBy('vendorId')
            ->map(function (Collection $g, $vendorId) use ($asOn) {
                $b = ['notDue' => 0, 'd1_30' => 0, 'd31_60' => 0, 'd61_90' => 0, 'd90plus' => 0];
                foreach ($g as $r) {
                    $days = (int) floor(($asOn - strtotime($r->dueDate)) / 86400);
                    $key  = $days <= 0 ? 'notDue' : ($days <= 30 ? 'd1_30' : ($days <= 60 ? 'd31_60' : ($days <= 90 ? 'd61_90' : 'd90plus')));
                    $b[$key] += (float) $r->balanceAmount;
                }
                return (object) (['id' => $vendorId, 'vendorName' => $g->first()->vendorName, 'invoiceCount' => $g->count()]
                    + array_map(fn ($v) => round($v, 2), $b)
                    + ['totalBalance' => round(array_sum($b), 2)]);
            })
            ->sortByDesc('totalBalance')->values();
    }

    private function vendorPayable(array $f, ?array $scope): Collection
    {
        return $this->invoices($f, $scope, true)->get()
            ->groupBy('vendorId')
            ->map(function (Collection $g, $vendorId) {
                $payable = $g->filter(fn ($r) => (float) $r->balanceAmount > 0.004);
                return (object) [
                    'id'              => $vendorId,
                    'vendorName'      => $g->first()->vendorName,
                    'invoiceCount'    => $g->count(),
                    'invoicedAmount'  => round($g->sum('grandTotal'), 2),
                    'paidAmount'      => round($g->sum('paidAmount'), 2),
                    'balanceAmount'   => round($g->sum('balanceAmount'), 2),
                    'overdueAmount'   => round($payable->where('dueState', 'Overdue')->sum('balanceAmount'), 2),
                    'lastInvoiceDate' => $g->max('invoiceDate'),
                ];
            })
            ->sortByDesc('balanceAmount')->values();
    }
}