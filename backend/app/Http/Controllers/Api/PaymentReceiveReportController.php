<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
class PaymentReceiveReportController extends Controller
{
    public function index(Request $request)
    {
        $query = $this->buildPaymentReceiveReportQuery($request)
            ->select($this->paymentReceiveReportColumns())
            ->orderByDesc('recDate')
            ->orderByDesc('id');

        if ($request->boolean('forPrint') || $request->boolean('print')) {
            $limit = $this->resolvePaginationLimit($request, 1000, 5000);
            $total = (clone $query)->count();
            $rows = $query->limit($limit)->get();

            return response()->json([
                'data' => $rows,
                'meta' => [
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => $limit,
                    'total' => $total,
                    'currentPage' => 1,
                    'lastPage' => 1,
                    'perPage' => $limit,
                    'truncated' => $rows->count() < $total,
                ],
            ]);
        }

        $limit = $this->resolvePaginationLimit($request, 25, 100);
        $paginator = $query->paginate($limit);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    private function buildPaymentReceiveReportQuery(Request $request)
    {
        $query = DB::table('view_payment_receive_infos');

        if ($request->filled('companyId')) {
            $query->where('companyId', $request->companyId);
        }

        if ($request->filled('recType')) {
            $query->where('recType', $request->recType);
        }

        if ($request->filled('chartOfHeadId')) {
            $query->where('chartOfHeadId', $request->chartOfHeadId);
        }

        if ($request->filled('paymentFor')) {
            $query->where('paymentFor', $request->paymentFor);
        }
        if ($request->filled('paymentType')) {
            $query->where('paymentType', $request->paymentType);
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        return $this->applyDateRangeFilter($request, $query, 'recDate');
    }

    private function paymentReceiveReportColumns(): array
    {
        return [
            'id',
            'voucherNo',
            'companyId',
            'companyname',
            'recType',
            'chartOfHeadId',
            'chartofheadname',
            'amount',
            'recDate',
            'paymentType',
            'bankname',
            'shortname',
            'paymentMode',
            'paymentFor',
            'paymentforname',
            'invoiceType',
            'checkNo',
            'checkDate',
            'trxId',
            'ref',
            'status',
            'note',
        ];
    }


// public function getFilteredCollectionSummary(Request $request)
// {
//     $query = DB::table('view_payment_receive_infos')
//         ->select(
//             'companyname',
//             'paymentforname as category',
//             'bankname',
//             DB::raw('SUM(amount) as totalamount')
//         )
//         ->where('status', 1);

//     // ✅ filter by paymentforname if provided
//     if ($request->filled('paymentforname')) {
//         $query->where('paymentforname', 'like', '%' . $request->paymentforname . '%');
//     }

//     // optional filters
//     if ($request->filled('companyId')) {
//         $query->where('companyid', $request->companyId);
//     }

//     if ($request->filled('startDate') && $request->filled('endDate')) {
//         $query->whereBetween('recdate', [$request->startDate, $request->endDate]);
//     }

//     $query->groupBy('companyname', 'paymentforname', 'bankname')
//           ->orderBy('companyname')
//           ->orderBy('paymentforname')
//           ->orderBy('bankname');

//     $summary = $query->get();

//     return response()->json([
//         'data' => $summary
//     ]);
// }

// with pagination
public function getFilteredCollectionSummary(Request $request)
{
    $query = DB::table('view_payment_receive_infos')
        ->select(
            'companyname',
            'paymentforname as category',
            'bankname',
            DB::raw('SUM(amount) as totalamount')
        )
        ->where('status', 1);

    if ($request->filled('paymentforname')) {
        $query->where('paymentforname', 'like', '%' . $request->paymentforname . '%');
    }

    if ($request->filled('companyId')) {
        $query->where('companyId', $request->companyId);
    }

    $this->applyDateRangeFilter($request, $query, 'recDate');

    $query->groupBy('companyname', 'paymentforname', 'bankname')
          ->orderBy('companyname')
          ->orderBy('paymentforname')
          ->orderBy('bankname');

    $summary = $query->paginate($this->resolvePaginationLimit($request, 25, 100));

    //return response()->json($summary);

    return response()->json([
        'data' => $summary
    ]);
}

public function getCompanyWiseBankSummary(Request $request)
{
    $query = DB::table('view_payment_receive_infos')
        ->select(
            'companyname',
            'bankname',
            DB::raw('SUM(amount) as totalamount')
        )
        ->where('status', 1);

    // Filter by companyId if provided
    if ($request->filled('companyId')) {
        $query->where('companyId', $request->companyId);
    }

    // ✅ New: Filter by company name
    if ($request->filled('companyname')) {
        $query->where('companyname', $request->companyname);
    }

    // Filter by date
    $this->applyDateRangeFilter($request, $query, 'recDate');

    $query->groupBy('companyname', 'bankname')
        ->orderBy('companyname')
        ->orderBy('bankname');

    $summary = $query->get();

    return response()->json([
        'data' => $summary
    ]);
}

}