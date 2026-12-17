<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Stock;
use App\Models\Reports\MaterialAuditExceptionView;
use App\Models\Reports\MaterialConsumptionMovementView;
use App\Models\Reports\MaterialCustodyReconciliationView;
use App\Models\Reports\MaterialIssueAuthorizationView;
use App\Models\Reports\MaterialReturnInspectionView;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MaterialAuditReportController extends Controller
{
    /**
     * Multi-sector and legacy single-sector filter.
     *
     * Multi: sector_ids[]=1&sector_ids[]=2
     * Single: sector=1
     * Empty selection: all sectors.
     */
    private function applySectorFilter($query, Request $request): void
    {
        $request->validate([
            'sector_ids' => ['sometimes', 'array'],
            'sector_ids.*' => [
                'required',
                'integer',
                'min:1',
                'distinct'
            ],
            'sector' => [
                'sometimes',
                'nullable',
                'integer',
                'min:1'
            ],
        ]);

        $sectorIds = $request->input('sector_ids', []);

        if (
            count($sectorIds) === 0 &&
            $request->filled('sector')
        ) {
            $sectorIds = [$request->input('sector')];
        }

        if (count($sectorIds) > 0) {
            $query->whereIn(
                'sectorId',
                array_values(
                    array_unique(
                        array_map('intval', $sectorIds)
                    )
                )
            );
        }
    }

    // ==========================================
    // ISSUE & AUTHORIZATION
    // ==========================================
    public function issueAuthorization(Request $request)
    {
        $query = MaterialIssueAuthorizationView::query();

        $this->applySectorFilter($query, $request);

        $query
            ->when(
                $request->filled('company'),
                fn ($q) => $q->where(
                    'companyId',
                    $request->company
                )
            )
            ->when(
                $request->filled('department'),
                fn ($q) => $q->where(
                    'departmentId',
                    $request->department
                )
            )
            ->when(
                $request->filled('issue_type'),
                fn ($q) => $q->where(
                    'issueType',
                    'ilike',
                    "%{$request->issue_type}%"
                )
            )
            // ->when(
            //     $request->filled('employee'),
            //     fn ($q) => $q
            //         ->where('custodyType', 'employee')
            //         ->where(
            //             'holder',
            //             'ilike',
            //             "%{$request->employee}%"
            //         )
            // )
            // ->when(
            //     $request->filled('vehicle'),
            //     fn ($q) => $q
            //         ->where('custodyType', 'vehicle')
            //         ->where(
            //             'holder',
            //             'ilike',
            //             "%{$request->vehicle}%"
            //         )
            // )
            // ->when(
            //     $request->filled('flock'),
            //     fn ($q) => $q
            //         ->where('custodyType', 'flock')
            //         ->where(
            //             'holder',
            //             'ilike',
            //             "%{$request->flock}%"
            //         )
            // )
            // ->when(
            //     $request->filled('product'),
            //     fn ($q) => $q->where(
            //         'productName',
            //         'ilike',
            //         "%{$request->product}%"
            //     )
            // )

            ->when($request->filled('issue_type'), fn ($q) =>
                $q->where('issueType', $request->issue_type))          // exact: 'vehicle'
            ->when($request->filled('holder_name'), fn ($q) =>
                $q->whereRaw('LOWER(TRIM("holder")) = LOWER(TRIM(?))', [$request->holder_name]))
            ->when($request->filled('issue_type_id'), fn ($q) =>
                $q->where('issueTypeId', (int) $request->issue_type_id))
            ->when($request->filled('product_id'), fn ($q) =>
                $q->where('productId', (int) $request->product_id))
            ->when(
                $request->filled('issue_no'),
                fn ($q) => $q->where(
                    'issueNo',
                    'ilike',
                    "%{$request->issue_no}%"
                )
            )
            ->when(
                $request->filled('status'),
                fn ($q) => $q->where(
                    'status',
                    $request->status
                )
            )
            ->when(
                $request->filled('requested_by'),
                fn ($q) => $q->where(
                    'requestedByName',
                    'ilike',
                    "%{$request->requested_by}%"
                )
            )
            ->when(
                $request->filled('approved_by'),
                fn ($q) => $q->where(
                    'approvedByName',
                    'ilike',
                    "%{$request->approved_by}%"
                )
            )
            ->when(
                $request->filled('issued_by'),
                fn ($q) => $q->where(
                    'issuedByName',
                    'ilike',
                    "%{$request->issued_by}%"
                )
            )
            ->when(
                $request->filled('from_date'),
                fn ($q) => $q->whereDate(
                    'issueDate',
                    '>=',
                    $request->from_date
                )
            )
            ->when(
                $request->filled('to_date'),
                fn ($q) => $q->whereDate(
                    'issueDate',
                    '<=',
                    $request->to_date
                )
            );

        return response()->json([
            'data' => $query
                ->orderByDesc('issueDate')
                ->limit(1000)
                ->get()
        ]);
    }

    // ==========================================
    // CUSTODY RECONCILIATION
    // ==========================================
    public function custodyReconciliation(Request $request)
    {
        $query = MaterialCustodyReconciliationView::query();

        $this->applySectorFilter($query, $request);

        $query
            ->when(
                $request->filled('company'),
                fn ($q) => $q->where(
                    'companyId',
                    $request->company
                )
            )
            ->when($request->filled('employee'), fn ($q) => $q->where('custodyType', 'employee')->where('holder', 'ilike', $request->employee))
            ->when($request->filled('vehicle'), fn ($q) => $q->where('custodyType', 'vehicle')->where('holder', 'ilike', $request->vehicle))
            ->when($request->filled('flock'), fn ($q) => $q->where('custodyType', 'flock')->where('holder', 'ilike', $request->flock))
            ->when(
                $request->filled('custody_type'),
                fn ($q) => $q->where(
                    'custodyType',
                    $request->custody_type
                )
            )
            ->when(
                $request->filled('department'),
                fn ($q) => $q->where(
                    'departmentId',
                    $request->department
                )
            )
            ->when(
                $request->filled('project'),
                fn ($q) => $q->where(
                    'projectId',
                    $request->project
                )
            )
            ->when(
                $request->filled('product'),
                fn ($q) => $q->where(
                    'productName',
                    'ilike',
                    "%{$request->product}%"
                )
            )
            ->when(
                $request->filled('issue_no'),
                fn ($q) => $q->where(
                    'issueNo',
                    'ilike',
                    "%{$request->issue_no}%"
                )
            )
            ->when(
                $request->filled('age_bucket'),
                fn ($q) => $q->where(
                    'ageBucket',
                    $request->age_bucket
                )
            )
            ->when(
                $request->filled('status'),
                fn ($q) => $q->where(
                    'status',
                    $request->status
                )
            )
            ->when(
                $request->filled('from_date'),
                fn ($q) => $q->whereDate(
                    'issueDate',
                    '>=',
                    $request->from_date
                )
            )
            ->when(
                $request->filled('to_date'),
                fn ($q) => $q->whereDate(
                    'issueDate',
                    '<=',
                    $request->to_date
                )
            );

        $query->when(
            $request->filled('outstanding_only'),
            function ($q) use ($request) {
                if (
                    $request->outstanding_only ===
                    'outstanding_only'
                ) {
                    $q->where('outstandingQty', '>', 0);
                } elseif (
                    $request->outstanding_only ===
                    'fully_returned'
                ) {
                    $q->where('outstandingQty', '<=', 0);
                }
            }
        );

        return response()->json([
            'data' => $query
                ->orderByDesc('ageDays')
                ->limit(1000)
                ->get()
        ]);
    }

    // ==========================================
    // RETURN & INSPECTION
    // ==========================================
    public function returnInspection(Request $request)
    {
        $query = MaterialReturnInspectionView::query();

        $this->applySectorFilter($query, $request);

        $query
            ->when(
                $request->filled('company'),
                fn ($q) => $q->where(
                    'companyId',
                    $request->company
                )
            )
            ->when(
                $request->filled('employee'),
                fn ($q) => $q
                    ->where('custodyType', 'employee')
                    ->where(
                        'holder',
                        'ilike',
                        "%{$request->employee}%"
                    )
            )
            ->when(
                $request->filled('vehicle'),
                fn ($q) => $q
                    ->where('custodyType', 'vehicle')
                    ->where(
                        'holder',
                        'ilike',
                        "%{$request->vehicle}%"
                    )
            )
            ->when(
                $request->filled('flock'),
                fn ($q) => $q
                    ->where('custodyType', 'flock')
                    ->where(
                        'holder',
                        'ilike',
                        "%{$request->flock}%"
                    )
            )
            ->when(
                $request->filled('product'),
                fn ($q) => $q->where(
                    'productName',
                    'ilike',
                    "%{$request->product}%"
                )
            )
            ->when(
                $request->filled('return_no'),
                fn ($q) => $q->where(
                    'returnNo',
                    'ilike',
                    "%{$request->return_no}%"
                )
            )
            ->when(
                $request->filled('return_type'),
                fn ($q) => $q->where(
                    'returnType',
                    $request->return_type
                )
            )
            ->when(
                $request->filled('condition'),
                fn ($q) => $q->where(
                    'condition',
                    $request->condition
                )
            )
            ->when(
                $request->filled('status'),
                fn ($q) => $q->where(
                    'status',
                    $request->status
                )
            )
            ->when(
                $request->filled('returned_by'),
                fn ($q) => $q->where(
                    'returnedByName',
                    'ilike',
                    "%{$request->returned_by}%"
                )
            )
            ->when(
                $request->filled('inspected_by'),
                fn ($q) => $q->where(
                    'inspectedByName',
                    'ilike',
                    "%{$request->inspected_by}%"
                )
            )
            ->when(
                $request->filled('accepted_by'),
                fn ($q) => $q->where(
                    'acceptedByName',
                    'ilike',
                    "%{$request->accepted_by}%"
                )
            )
            ->when(
                $request->filled('from_date'),
                fn ($q) => $q->whereDate(
                    'returnDate',
                    '>=',
                    $request->from_date
                )
            )
            ->when(
                $request->filled('to_date'),
                fn ($q) => $q->whereDate(
                    'returnDate',
                    '<=',
                    $request->to_date
                )
            );

        return response()->json([
            'data' => $query
                ->orderByDesc('returnDate')
                ->limit(1000)
                ->get()
        ]);
    }

    // ==========================================
    // CONSUMPTION & MOVEMENT
    // ==========================================
    public function consumptionMovement(Request $request)
    {
        [$rows, $label, $summary] = $this->consumptionData($request);

        return response()->json([
            'data' => $rows,
            'groupByLabel' => $label,
            'summary' => $summary,
        ]);
    }

    // ==========================================
    // OVERALL SUMMARY
    // ==========================================
    public function overallSummary(Request $request)
    {
        [$rows, $label] = $this->consumptionData($request);

        return response()->json([
            'data' => $rows,
            'groupByLabel' => $label
        ]);
    }

    /**
     * Current available GOOD stock (available pool + good condition) per group.
     * Only meaningful when grouped by product or sector; null otherwise.
     */
    private function availableGoodStock(Request $request, string $groupKey): ?array
    {
        if (!in_array($groupKey, ['product', 'sector'], true)) {
            return null;
        }

        $q = DB::table('stocks as s')
            ->whereNull('s.deleted_at')
            ->where('s.stockPool', Stock::POOL_AVAILABLE)
            ->where('s.stockCondition', Stock::CONDITION_GOOD);

        if ($request->filled('company')) {
            $q->where('s.companyId', $request->company);
        }

        $sectorIds = array_values(array_unique(array_map('intval', $request->input('sector_ids', []))));
        if (!$sectorIds && $request->filled('sector')) {
            $sectorIds = [(int) $request->input('sector')];
        }
        if ($sectorIds) {
            $q->whereIn('s.sectorId', $sectorIds);
        }

        if ($groupKey === 'product' || $request->filled('product')) {
            $q->join('products as p', 'p.id', '=', 's.productId');
            if ($request->filled('product')) {
                $q->where('p.productName', 'ilike', "%{$request->product}%");
            }
        }

        if ($groupKey === 'product') {
            return $q->selectRaw('p."productName" AS gname, SUM(COALESCE(s."availableQty", 0)) AS qty')
                ->groupByRaw('p."productName"')
                ->pluck('qty', 'gname')
                ->all();
        }

        return $q->selectRaw('s."sectorId" AS gname, SUM(COALESCE(s."availableQty", 0)) AS qty')
            ->groupByRaw('s."sectorId"')
            ->pluck('qty', 'gname')
            ->all();
    }

    private function consumptionData(Request $request): array
    {
        $groupByMap = [
            'product' => [
                'col' => 'productName',
                'label' => 'Product'
            ],
            'department' => [
                'col' => 'departmentName',
                'label' => 'Department'
            ],
            'project' => [
                'col' => 'projectName',
                'label' => 'Project'
            ],
            'holder' => [
                'col' => 'holder',
                'label' => 'Holder'
            ],
            'sector' => [
                'col' => 'sectorId',
                'label' => 'Sector'
            ],
            'month' => [
                'col' => 'issueMonth',
                'label' => 'Month'
            ],
        ];

        $groupByKey = $request->input(
            'group_by',
            'product'
        );

        $groupBy = $groupByMap[$groupByKey]
            ?? $groupByMap['product'];

        $col = $groupBy['col'];

        $query = MaterialConsumptionMovementView::query();

        $this->applySectorFilter($query, $request);

        $query
            ->when(
                $request->filled('company'),
                fn ($q) => $q->where(
                    'companyId',
                    $request->company
                )
            )
            ->when(
                $request->filled('department'),
                fn ($q) => $q->where(
                    'departmentId',
                    $request->department
                )
            )
            ->when(
                $request->filled('project'),
                fn ($q) => $q->where(
                    'projectId',
                    $request->project
                )
            )
            ->when(
                $request->filled('employee'),
                fn ($q) => $q->where(
                    'employeeId',
                    $request->employee
                )
            )
            ->when(
                $request->filled('vehicle'),
                fn ($q) => $q->where(
                    'vehicleId',
                    $request->vehicle
                )
            )
            ->when(
                $request->filled('flock'),
                fn ($q) => $q->where(
                    'flockId',
                    $request->flock
                )
            )
            ->when(
                $request->filled('product'),
                fn ($q) => $q->where(
                    'productName',
                    'ilike',
                    "%{$request->product}%"
                )
            )
            ->when(
                $request->filled('from_date'),
                fn ($q) => $q->whereDate(
                    'issueDate',
                    '>=',
                    $request->from_date
                )
            )
            ->when(
                $request->filled('to_date'),
                fn ($q) => $q->whereDate(
                    'issueDate',
                    '<=',
                    $request->to_date
                )
            );

        // Vehicle-wise maintenance cost = total issue cost - Diesel issue cost.
        // Computed from the same filtered lines, independent of the Group By choice.
        $summary = null;
        if ($request->filled('vehicle')) {
            $t = (clone $query)
                ->selectRaw('COALESCE(SUM("issuedValue"), 0) AS "total"')
                ->selectRaw('COALESCE(SUM(CASE WHEN LOWER(TRIM("productName")) = \'diesel\' THEN "issuedValue" ELSE 0 END), 0) AS "diesel"')
                ->first();
            $total = (float) ($t->total ?? 0);
            $diesel = (float) ($t->diesel ?? 0);
            $summary = [
                'issuedValue' => $total,
                'dieselIssuedValue' => $diesel,
                'maintenanceCost' => $total - $diesel,
            ];
        }

        $typeCase = "(CASE WHEN \"employeeId\" IS NOT NULL THEN 'Employee'"
            . " WHEN \"vehicleId\" IS NOT NULL THEN 'Vehicle'"
            . " WHEN \"flockId\" IS NOT NULL THEN 'Flock'"
            . " WHEN \"projectId\" IS NOT NULL THEN 'Project'"
            . " WHEN \"departmentId\" IS NOT NULL THEN 'Department'"
            . " ELSE 'Sector' END)";

        $rows = $query
            ->select(
                DB::raw("\"$col\" as \"group\"")
            )
            ->selectRaw(
                'SUM("issuedQty") as "issuedQty"'
            )
            ->selectRaw(
                'SUM("returnedQty") as "returnedQty"'
            )
            ->selectRaw(
                'SUM("acceptedReturnQty") as "acceptedReturnQty"'
            )
            ->selectRaw(
                'SUM("netConsumptionQty") as "netConsumptionQty"'
            )
            ->selectRaw(
                'SUM("issuedValue") as "issuedValue"'
            )
            ->selectRaw(
                'SUM("returnedValue") as "returnedValue"'
            )
            ->selectRaw(
                'SUM("netConsumptionValue") as "netConsumptionValue"'
            )
            ->selectRaw('COUNT(*) as "lineCount"')
            // Issue type is derived from whichever holder id is set on the line.
            ->selectRaw(
                'STRING_AGG(DISTINCT ' . $typeCase . ', \', \' ORDER BY ' . $typeCase . ') as "issueTypes"'
            )
            ->selectRaw(
                'ARRAY_TO_STRING((ARRAY_AGG(DISTINCT "holder"::text ORDER BY "holder"::text) FILTER (WHERE "holder" IS NOT NULL))[1:5], \', \') as "holders"'
            )
            ->selectRaw('COUNT(DISTINCT "holder") as "holderCount"')
            ->groupBy($col)
            ->orderByDesc(
                DB::raw('SUM("netConsumptionValue")')
            )
            ->limit(500)
            ->get();

        $stockKey = array_key_exists($groupByKey, $groupByMap) ? $groupByKey : 'product';
        $stockMap = $this->availableGoodStock($request, $stockKey);
        foreach ($rows as $row) {
            $row->availableGoodQty = $stockMap === null
                ? null
                : (float) ($stockMap[$row->group ?? ''] ?? 0);
        }

        return [$rows, $groupBy['label'], $summary];
    }

    // ==========================================
    // AUDIT EXCEPTION
    // ==========================================
    public function auditException(Request $request)
    {
        $query = MaterialAuditExceptionView::query();

        $this->applySectorFilter($query, $request);

        $query
            ->when(
                $request->filled('company'),
                fn ($q) => $q->where(
                    'companyId',
                    $request->company
                )
            )
            ->when(
                $request->filled('reference_no'),
                fn ($q) => $q->where(
                    'referenceNo',
                    'ilike',
                    "%{$request->reference_no}%"
                )
            )
            ->when(
                $request->filled('product'),
                fn ($q) => $q->where(
                    'productName',
                    'ilike',
                    "%{$request->product}%"
                )
            )
            ->when(
                $request->filled('exception_type'),
                fn ($q) => $q->where(
                    'exceptionType',
                    $request->exception_type
                )
            )
            ->when(
                $request->filled('risk_level'),
                fn ($q) => $q->where(
                    'riskLevel',
                    $request->risk_level
                )
            )
            ->when(
                $request->filled('status'),
                fn ($q) => $q->where(
                    'status',
                    $request->status
                )
            )
            ->when(
                $request->filled('action_user'),
                fn ($q) => $q->where(
                    'responsibleUserName',
                    'ilike',
                    "%{$request->action_user}%"
                )
            )
            ->when(
                $request->filled('from_date'),
                fn ($q) => $q->whereDate(
                    'exceptionDate',
                    '>=',
                    $request->from_date
                )
            )
            ->when(
                $request->filled('to_date'),
                fn ($q) => $q->whereDate(
                    'exceptionDate',
                    '<=',
                    $request->to_date
                )
            );

        return response()->json([
            'data' => $query
                ->orderByDesc('exceptionDate')
                ->limit(1000)
                ->get()
        ]);
    }
}