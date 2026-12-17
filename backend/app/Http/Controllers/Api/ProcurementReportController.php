<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Reports\ProcurementOutstandingPoView;
use App\Models\Reports\ProcurementPrAgingView;
use App\Models\Reports\ProcurementPrPoCycleView;
use App\Models\Reports\ProcurementQuotationComparisonView;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class ProcurementReportController extends Controller
{
    // GET /api/v2/procurement-reports/pr-po-cycle
    public function prPoCycle(Request $request)
    {
        $query = ProcurementPrPoCycleView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
              ->when($request->filled('department'), fn ($q) => $q->where('departmentId', $request->department))
              ->when($request->filled('requester'), fn ($q) => $q->where('requesterId', $request->requester))
              ->when($request->filled('pr_number'), fn ($q) => $q->where('prNo', 'ilike', "%{$request->pr_number}%"))
              ->when($request->filled('po_number'), fn ($q) => $q->where('poNo', 'ilike', "%{$request->po_number}%"))
              ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
              ->when($request->filled('from_date'), fn ($q) => $q->whereDate('requisitionDate', '>=', $request->from_date))
              ->when($request->filled('to_date'), fn ($q) => $q->whereDate('requisitionDate', '<=', $request->to_date));

        $rows = $query->orderByDesc('requisitionDate')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // GET /api/v2/procurement-reports/quotation-comparison
    public function quotationComparison(Request $request)
    {
        $query = ProcurementQuotationComparisonView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
              ->when($request->filled('vendor'), fn ($q) => $q->where('vendorId', $request->vendor))
              ->when($request->filled('quotation_no'), fn ($q) => $q->where('quotationNo', 'ilike', "%{$request->quotation_no}%"))
              ->when($request->filled('pr_number'), fn ($q) => $q->where('prNo', 'ilike', "%{$request->pr_number}%"))
              ->when($request->filled('comparison_status'), fn ($q) => $q->where('evaluationStatus', $request->comparison_status))
              ->when($request->filled('from_date'), fn ($q) => $q->whereDate('created_at', '>=', $request->from_date))
              ->when($request->filled('to_date'), fn ($q) => $q->whereDate('created_at', '<=', $request->to_date));

        $rows = $query->orderByDesc('created_at')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // GET /api/v2/procurement-reports/outstanding-po
    public function outstandingPo(Request $request)
    {
        $query = ProcurementOutstandingPoView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
              ->when($request->filled('vendor'), fn ($q) => $q->where('vendorId', $request->vendor))
              ->when($request->filled('po_number'), fn ($q) => $q->where('poNo', 'ilike', "%{$request->po_number}%"))
              ->when($request->filled('po_status'), fn ($q) => $q->where('status', $request->po_status))
              ->when($request->filled('due_status'), function ($q) use ($request) {
                  if ($request->due_status === 'overdue') {
                      $q->where('overdueDays', '>', 0);
                  } elseif ($request->due_status === 'upcoming') {
                      $q->where('overdueDays', '<=', 0);
                  }
              })
              ->when($request->filled('from_date'), fn ($q) => $q->whereDate('orderDate', '>=', $request->from_date))
              ->when($request->filled('to_date'), fn ($q) => $q->whereDate('orderDate', '<=', $request->to_date));

        $rows = $query->orderByDesc('overdueDays')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // GET /api/v2/procurement-reports/pr-aging
    public function prAging(Request $request)
    {
        $query = ProcurementPrAgingView::query();

        $query->when($request->filled('company'), fn ($q) => $q->where('companyId', $request->company))
              ->when($request->filled('department'), fn ($q) => $q->where('departmentId', $request->department))
              ->when($request->filled('pr_number'), fn ($q) => $q->where('prNo', 'ilike', "%{$request->pr_number}%"))
              ->when($request->filled('age_bucket'), fn ($q) => $q->where('ageBucket', $request->age_bucket))
              ->when($request->filled('status'), fn ($q) => $q->where('status', $request->status))
              ->when($request->filled('from_date'), fn ($q) => $q->whereDate('createdAt', '>=', $request->from_date))
              ->when($request->filled('to_date'), fn ($q) => $q->whereDate('createdAt', '<=', $request->to_date));

        $rows = $query->orderByDesc('pendingDays')->limit(1000)->get();

        return response()->json(['data' => $rows]);
    }

    // Which "searchable dropdown" fields are allowed per report, and which
    // view column backs the value/label. When value === label (PR/PO/Quotation
    // numbers) we only select that single column once to avoid a duplicate
    // column name in the query.
    private const FILTER_OPTION_FIELDS = [
        'pr_po_cycle' => [
            'pr_number' => ['value' => 'prNo', 'label' => 'prNo'],
            'po_number' => ['value' => 'poNo', 'label' => 'poNo'],
        ],
        'quotation_comparison' => [
            'pr_number' => ['value' => 'prNo', 'label' => 'prNo'],
            'quotation_no' => ['value' => 'quotationNo', 'label' => 'quotationNo'],
        ],
        'outstanding_po' => [
            'po_number' => ['value' => 'poNo', 'label' => 'poNo'],
        ],
        'pr_aging' => [
            'pr_number' => ['value' => 'prNo', 'label' => 'prNo'],
        ],
    ];

    private const FILTER_OPTION_MODELS = [
        'pr_po_cycle' => ProcurementPrPoCycleView::class,
        'quotation_comparison' => ProcurementQuotationComparisonView::class,
        'outstanding_po' => ProcurementOutstandingPoView::class,
        'pr_aging' => ProcurementPrAgingView::class,
    ];

    // GET /api/v2/procurement-reports/{report}/filter-options?field=pr_number&search=...
    // Powers the searchable dropdowns for PR Number / PO Number / Quotation No —
    // pulled as distinct real values straight from the same views the reports use,
    // instead of hardcoded/static options.
    public function filterOptions(Request $request, string $report)
    {
        $field = (string) $request->query('field');
        $fieldMap = self::FILTER_OPTION_FIELDS[$report] ?? null;
        $modelClass = self::FILTER_OPTION_MODELS[$report] ?? null;

        if (! $fieldMap || ! $modelClass || ! isset($fieldMap[$field])) {
            return response()->json(['data' => []]);
        }

        $valueCol = $fieldMap[$field]['value'];
        $labelCol = $fieldMap[$field]['label'];
        $search = $request->query('search');

        $selectCols = $valueCol === $labelCol ? [$valueCol] : [$valueCol, $labelCol];

        $rows = $modelClass::query()
            ->whereNotNull($valueCol)
            ->when($search, fn ($q) => $q->where($labelCol, 'ilike', "%{$search}%"))
            ->select($selectCols)
            ->distinct()
            ->orderBy($labelCol)
            ->limit(100)
            ->get();

        $options = $rows
            ->map(fn ($row) => [
                'value' => $row->{$valueCol},
                'label' => $row->{$labelCol},
            ])
            ->unique('value')
            ->values();

        return response()->json(['data' => $options]);
    }

}
