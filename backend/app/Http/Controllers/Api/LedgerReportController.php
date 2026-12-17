<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AccountLedgerName;
use App\Models\BankTransaction;
use App\Models\Dealer;
use App\Models\Transaction;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class LedgerReportController extends Controller
{
    public function companyWiseDealerLedgerReportOLD(Request $request, $id)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;
        $previousBalance = Transaction::join('account_ledger_name', 'account_ledger_name.id', '=', 'transactions.chartOfHeadId')
            ->where([
                ['transactions.voucherDate', '<', $fromDate],
                ['transactions.companyId', '=', $id],
                ['account_ledger_name.partyType', '=', 'D']
            ])
            ->selectRaw('SUM(transactions.debit) - SUM(transactions.credit) AS balance')
            ->value('balance');
        $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;
        $reportData = Transaction::join('account_ledger_name', 'account_ledger_name.id', '=', 'transactions.chartOfHeadId')
            ->leftJoin('dealers', DB::raw('dealers.id::bigint'), '=', DB::raw('account_ledger_name."partyId"::bigint'))
            ->leftJoin('companies', 'companies.id', '=', 'transactions.companyId')
            ->where([
                ['transactions.voucherDate', '>=', $fromDate],
                ['transactions.voucherDate', '<=', $toDate],
                ['transactions.companyId', $id],
                ['account_ledger_name.partyType', 'D']
            ])->select(
                'transactions.*',
                'account_ledger_name.name AS ledgerName',
                'account_ledger_name.code AS ledgerCode',
                'account_ledger_name.partyId AS dealerId',
                DB::raw("CONCAT(dealers.\"tradeName\", ' - ', dealers.\"dealerCode\") AS dealerInfo"),
                'companies.nameEn AS companyName'
            )->get();
        $data = [
            'previousBalance' => $previousBalance,
            'reportData' => $reportData
        ];
        return response()->json([
            'data' => $data
        ], 200);
    }

    public function companyWiseDealerLedgerReport(Request $request, $id)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;
        $previousBalance = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '<', $fromDate],
            ['companyId', '=', $id]
        ])
            ->selectRaw('SUM(debit) - SUM(credit) AS balance')
            ->value('balance');

        $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;
        $reportData = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '>=', $fromDate],
            ['voucherDate', '<=', $toDate],
            ['companyId', $id]
        ])->get();
        $data = [
            'previousBalance' => $previousBalance,
            'reportData' => $reportData
        ];
        return response()->json([
            'data' => $data
        ], 200);
    }

    public function dealerLedgerReportOLD(Request $request, $id)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;

        $previousBalance = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '<', $fromDate],
            ['chartOfHeadId', $id]
        ])->selectRaw('SUM(debit) - SUM(credit) AS balance')
            ->value('balance');

        $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

        // Fetch report data with dealer and company info
        $reportData = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '>=', $fromDate],
            ['voucherDate', '<=', $toDate],
            ['chartOfHeadId', $id]
        ])
            ->get();

        // Prepare data for response
        $data = [
            'previousBalance' => $previousBalance,
            'reportData' => $reportData
        ];

        return response()->json([
            'data' => $data
        ], 200);
    }

    public function dealerLedgerReport0000(Request $request, $id, EggSalesOrderService $eggSalesOrderService)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;

        // Calculate the previous balance
        $previousBalance = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '<', $fromDate],
            ['chartOfHeadId', $id]
        ])->selectRaw('SUM(debit) - SUM(credit) AS balance')
            ->value('balance');

        $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

        // Fetch report data with dealer and company info
        $reportData = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '>=', $fromDate],
            ['voucherDate', '<=', $toDate],
            ['chartOfHeadId', $id]
        ])->get();

        // Enrich report data with Egg Sales Order details
        $enrichedReportData = $reportData->map(function ($transaction) use ($eggSalesOrderService) {
            if ($transaction->voucherType === 'SalesOrder') {
                $salesOrderInfo = $eggSalesOrderService->getSalesOrderDetailsWithProducts($transaction->voucherNo, $transaction->voucherType);
                $transaction->salesOrderDetails = $salesOrderInfo; // Add sales order info to the transaction
            } elseif ($transaction->voucherType === 'PaymentRecieve') {
                $transaction->salesOrderDetails = null; // Set to null for PaymentRecieve
            }
            return $transaction;
        });
        // dd($enrichedReportData);
        // Prepare data for response
        $data = [
            'previousBalance' => $previousBalance,
            'reportData' => $enrichedReportData
        ];

        return response()->json([
            'data' => $data
        ], 200);
    }
    public function dealerLedgerReport(Request $request, $id, EggSalesOrderService $eggSalesOrderService)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;

        // ✅ Step 1: Fetch opening balance from account_ledger_name
        $openingBalance = AccountLedgerName::where('id', $id)->value('opening_balance');
        $openingBalance = floatval($openingBalance ?? 0);

        // ✅ Step 2: Calculate the previous balance from transaction view
        $previousBalance = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '<', $fromDate],
            ['chartOfHeadId', $id]
        ])
        ->selectRaw('SUM(debit) - SUM(credit) AS balance')
        ->value('balance');

        $previousBalance = floatval($previousBalance ?? 0);

        // ✅ Step 3: Add opening balance
        $previousBalance += $openingBalance;

        // ✅ Step 4: Get transaction data for the requested period
        $reportData = CompanyAndDealerBasedTransactionView::where([
            ['voucherDate', '>=', $fromDate],
            ['voucherDate', '<=', $toDate],
            ['chartOfHeadId', $id]
        ])
        ->orderBy('voucherDate', 'asc')
        ->get();

        // ✅ Step 5: Attach Egg Sales Order info where applicable
        $enrichedReportData = $reportData->map(function ($transaction) use ($eggSalesOrderService) {
            if ($transaction->voucherType === 'SalesOrder') {
                $transaction->salesOrderDetails = $eggSalesOrderService->getSalesOrderDetailsWithProducts(
                    $transaction->voucherNo,
                    $transaction->voucherType
                );
            } else {
                $transaction->salesOrderDetails = null;
            }
            return $transaction;
        });

        // ✅ Step 6: Return final response
        return response()->json([
            'data' => [
                'previousBalance' => $previousBalance,
                'reportData' => $enrichedReportData
            ]
        ], 200);
    }

//helper start
    // order
    private function resolveSalesOrderDetails(string $voucherNo, string $voucherType): ?array
    {
        if ($voucherType === 'PaymentRecieve') return null;

        if (str_starts_with($voucherNo, 'CFO') || $voucherType === 'SalesOrder') {
            return $this->feedSalesOrderService->getSalesOrderDetailsWithProducts($voucherNo, $voucherType);
        }
        if (str_starts_with($voucherNo, 'CSO') || $voucherType === 'ChicksSalesOrder') {
            return $this->chicksSalesOrderService->getSalesOrderDetailsWithProducts($voucherNo, $voucherType);
        }
        if (str_starts_with($voucherNo, 'ESO') || $voucherType === 'EggSalesOrder') {
            return $this->eggSalesOrderService->getSalesOrderDetailsWithProducts($voucherNo, $voucherType);
        }
        return null;
    }
    private function normalizeDetailsForUI(?array $rows): ?array
    {
        if (!$rows) return null;

        return array_map(function ($r) {

            $qty = $r->bagQty ?? $r->saleQty ?? $r->qty ?? 0;

            $r->displayQty = $qty;
            $r->qtyLabel   = isset($r->bagQty) ? 'bag'
                            : (isset($r->saleQty) ? 'pcs' : 'qty');
            return $r;
        }, $rows);
    }

    // Payment receive
    private function resolvePaymentReceiveLines(string $voucherNo, ?string $voucherType): ?array
    {

        $vt = strtolower(trim($voucherType ?? ''));
        if (
            !str_starts_with(strtoupper($voucherNo), 'PRI') &&
            !in_array($vt, ['paymentreceive', 'paymentrecieve'], true)
        ) {
            return null;
        }

        $rows = DB::table('view_payment_receive_infos as pri')
            ->selectRaw('COALESCE(pri."shortname", pri."bankname") AS banklabel')
            ->selectRaw('pri.amount')
            ->whereRaw('pri."voucherNo" = ?', [$voucherNo])
            ->get();

        if ($rows->isEmpty()) {
            return null;
        }

        return $rows->map(fn ($r) => [
            'bankName' => $r->banklabel ?? '—',
            'amount'   => (float) ($r->amount ?? 0),
        ])->toArray();
    }

    //return
    private function isReturnVoucher(string $voucherNo, string $voucherType): bool
    {
        return str_starts_with($voucherNo, 'FSR')
            || strcasecmp($voucherType, 'FeedSalesReturn') === 0
            || str_starts_with($voucherNo, 'CSR')
            || strcasecmp($voucherType, 'ChicksSalesReturn') === 0;
    }
    private function resolveReturnDetails(string $voucherNo, string $voucherType): ?array
    {
        return $this->salesReturnService->getReturnDetails($voucherNo, $voucherType);
    }

//helper end

    // feedDealerLedgerReport
    public function feedDealerLedgerReportOld(Request $request, $id)
    {
        $fromDate = $request->fromDate;
        $toDate   = $request->toDate;

        $openingBalance = (float) (AccountLedgerName::where('id', $id)->value('opening_balance') ?? 0);
        $previousBalance = (float) (CompanyAndDealerBasedTransactionView::where('chartOfHeadId', $id)
            ->where('voucherDate', '<', $fromDate)
            ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
            ->value('balance') ?? 0);
        $previousBalance += $openingBalance;

        $reportData = CompanyAndDealerBasedTransactionView::where('chartOfHeadId', $id)
            ->whereBetween('voucherDate', [$fromDate, $toDate])
            ->orderBy('voucherDate', 'asc')
            ->get();

        $enriched = $reportData->map(function ($t) {
            $details = $this->resolveSalesOrderDetails($t->voucherNo, $t->voucherType);
            $t->salesOrderDetails = $this->normalizeDetailsForUI($details);
            return $t;
        });

        return response()->json([
            'data' => [
                'previousBalance' => $previousBalance,
                'reportData'      => $enriched,
            ]
        ], 200);
    }
    public function feedDealerLedgerReport(Request $request, $id)
    {
        $request->validate([
            'fromDate' => 'required|date',
            'toDate'   => 'required|date|after_or_equal:fromDate',
            'type'     => 'nullable|in:feed,chicks,all',
        ]);

        $fromDate = $request->fromDate;
        $toDate   = $request->toDate;
        $type = strtolower($request->type ?? 'feed');

        $FEED_COMPANY_ID   = 2;
        $CHICKS_COMPANY_ID = 3;

        $openingBalance = (float) (AccountLedgerName::where('id', $id)->value('opening_balance') ?? 0);

        $applyTypeFilter = function ($q) use ($type, $FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
            if ($type === 'feed') {
                $q->where(function ($w) use ($FEED_COMPANY_ID) {
                    $w->where('companyId', $FEED_COMPANY_ID)
                    ->orWhere(function ($w2) { $w2->whereNull('companyId')->where('voucherType', 'not ilike', 'Chicks%'); });
                });
            } elseif ($type === 'chicks') {
                $q->where(function ($w) use ($CHICKS_COMPANY_ID) {
                    $w->where('companyId', $CHICKS_COMPANY_ID)
                    ->orWhere(function ($w2) { $w2->whereNull('companyId')->where('voucherType', 'ilike', 'Chicks%'); });
                });
            } else {
                $q->where(function ($w) use ($FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
                    $w->whereIn('companyId', [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID])->orWhereNull('companyId');
                });
            }
        };

        $prevQ = CompanyAndDealerBasedTransactionView::query()
            ->where('chartOfHeadId', $id)
            ->where('voucherDate', '<', $fromDate);
        $applyTypeFilter($prevQ);

        $previousBalance = (float) ($prevQ
            ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
            ->value('balance') ?? 0);
        $previousBalance += $openingBalance;

        $listQ = CompanyAndDealerBasedTransactionView::query()
            ->where('chartOfHeadId', $id)
            ->whereBetween('voucherDate', [$fromDate, $toDate])
            ->orderBy('voucherDate', 'asc');
        $applyTypeFilter($listQ);

        $reportData = $listQ->get();

        $enriched = $reportData->map(function ($t) {
            $details = $this->resolveSalesOrderDetails($t->voucherNo, $t->voucherType);
            $t->salesOrderDetails = $this->normalizeDetailsForUI($details);
            return $t;
        });

        return response()->json([
            'data' => [
                'previousBalance' => $previousBalance,
                'reportData'      => $enriched,
            ]
        ], 200);
    }

    // chicksDealerLedgerReport

public function chicksDealerLedgerReportOld(Request $request, $id)
{
    $request->validate([
        'fromDate' => 'required|date',
        'toDate'   => 'required|date|after_or_equal:fromDate',
        'type'     => 'nullable|in:feed,chicks,all',
    ]);

    $fromDate = $request->fromDate;
    $toDate   = $request->toDate;
    $type     = strtolower($request->type ?? 'chicks');

    $FEED_COMPANY_ID   = 2;
    $CHICKS_COMPANY_ID = 3;

    $acc = AccountLedgerName::select('id', 'opening_balance', 'othersPCurrentBalance')
        ->find($id);

    $openingFeed   = (float) ($acc->opening_balance ?? 0);
    $openingChicks = (float) ($acc->othersPCurrentBalance ?? 0);

    $applyTypeFilter = function ($q) use ($type, $FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
        if ($type === 'feed') {
            $q->where(function ($w) use ($FEED_COMPANY_ID) {
                $w->where('companyId', $FEED_COMPANY_ID)
                  ->orWhere(function ($w2) {
                      $w2->whereNull('companyId')->where('voucherType', 'not ilike', 'Chicks%');
                  });
            });
        } elseif ($type === 'chicks') {
            $q->where(function ($w) use ($CHICKS_COMPANY_ID) {
                $w->where('companyId', $CHICKS_COMPANY_ID)
                  ->orWhere(function ($w2) {
                      $w2->whereNull('companyId')->where('voucherType', 'ilike', 'Chicks%');
                  });
            });
        } else {
            $q->where(function ($w) use ($FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
                $w->whereIn('companyId', [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID])
                  ->orWhereNull('companyId');
            });
        }
    };

    $basePrevQ = CompanyAndDealerBasedTransactionView::query()
        ->where('chartOfHeadId', $id)
        ->where('voucherDate', '<', $fromDate);

    $feedPrevTxn = (float) ((clone $basePrevQ)
        ->where(function ($w) use ($FEED_COMPANY_ID) {
            $w->where('companyId', $FEED_COMPANY_ID)
              ->orWhere(function ($w2) {
                  $w2->whereNull('companyId')->where('voucherType', 'not ilike', 'Chicks%');
              });
        })
        ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
        ->value('balance') ?? 0);

    $chicksPrevTxn = (float) ((clone $basePrevQ)
        ->where(function ($w) use ($CHICKS_COMPANY_ID) {
            $w->where('companyId', $CHICKS_COMPANY_ID)
              ->orWhere(function ($w2) {
                  $w2->whereNull('companyId')->where('voucherType', 'ilike', 'Chicks%');
              });
        })
        ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
        ->value('balance') ?? 0);

    $previousFeed   = $feedPrevTxn   + $openingFeed;
    $previousChicks = $chicksPrevTxn + $openingChicks;

    $listQ = CompanyAndDealerBasedTransactionView::query()
        ->where('chartOfHeadId', $id)
        ->whereBetween('voucherDate', [$fromDate, $toDate])
        ->orderBy('voucherDate', 'asc');

    $applyTypeFilter($listQ);
    $reportData = $listQ->get();

    $enriched = $reportData->map(function ($t) {
        // Order
        $details = $this->resolveSalesOrderDetails($t->voucherNo, $t->voucherType);
        $t->salesOrderDetails = $this->normalizeDetailsForUI($details);
        // PaymentReceive
        $t->paymentLines = $this->resolvePaymentReceiveLines($t->voucherNo, $t->voucherType);
        //  Return
        $t->returnDetails = $this->resolveReturnDetails($t->voucherNo, $t->voucherType);
        return $t;
    });

    $previousBalances = [
        'feed'   => $previousFeed,
        'chicks' => $previousChicks,
        'total'  => $previousFeed + $previousChicks,
    ];

    $previousBalanceForType = $type === 'feed'
        ? $previousFeed
        : ($type === 'chicks' ? $previousChicks : ($previousFeed + $previousChicks));

   //  dealer/partyId PaymentReceiveView chartOfHeadId same dealer id)
   $dealerId = (int) (
    ($reportData->first()->partyId ?? null)
    ?? CompanyAndDealerBasedTransactionView::query()
           ->where('chartOfHeadId', $id)
           ->orderBy('id', 'asc')
           ->value('partyId')
    ?? 0
);

// ---------- Pending(0) PaymentReceive : separate table ----------
$prPending  = [];

if ($dealerId > 0) {
    $prQ = DB::table('view_payment_receive_infos as pri')
        ->selectRaw('pri."voucherNo" AS "voucherNo"')
        ->selectRaw('COALESCE(pri."shortname", pri."bankname") AS "bankLabel"')
        ->selectRaw('pri.amount AS "amount"')
        ->selectRaw('COALESCE(pri."recDate", pri.created_at::date) AS "date"')
        ->selectRaw('pri."paymentforname" AS "paymentforname"')
        ->selectRaw('pri.status AS "status"')

        ->whereRaw('pri."chartOfHeadId" = ?', [$dealerId])
        ->whereBetween(DB::raw('COALESCE(pri."recDate", pri.created_at::date)'), [$fromDate, $toDate])
        ->where('pri.status', 0); //Pending=0

    if ($type === 'feed') {
        $prQ->whereRaw('pri."companyId" = ?', [$FEED_COMPANY_ID]);
    } elseif ($type === 'chicks') {
        $prQ->whereRaw('pri."companyId" = ?', [$CHICKS_COMPANY_ID]);
    } else {
        $prQ->whereIn(DB::raw('pri."companyId"'), [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID]);
    }

    $prRows = $prQ
        ->orderByRaw('COALESCE(pri."recDate", pri.created_at::date) ASC, pri."id" ASC')
        ->get();

        foreach ($prRows as $r) {
            $prPending[] = [
                'voucherNo'      => $r->voucherNo,
                'bankLabel'      => $r->bankLabel ?? '—',   // shortname or bankname
                'amount'         => (float) ($r->amount ?? 0),
                'date'           => $r->date,
                'paymentforname' => $r->paymentforname,
                'status'         => (int) $r->status,
            ];
    }
}
        return response()->json([
        'data' => [
            'previousBalance'   => $previousBalanceForType,
            'previousBalances'  => $previousBalances,
            'reportData'        => $enriched,
            'prPending'         => $prPending,
        ],
    ], 200);
}


public function chicksDealerLedgerReport(Request $request, $id)
{
    $request->validate([
        'fromDate' => 'required|date',
        'toDate'   => 'required|date|after_or_equal:fromDate',
        'type'     => 'nullable|in:feed,chicks,all',
    ]);

    $fromDate = $request->fromDate;
    $toDate   = $request->toDate;
    $type     = strtolower($request->type ?? 'chicks');

    $FEED_COMPANY_ID   = 2;
    $CHICKS_COMPANY_ID = 3;

    // ✅ need name & code for D/B Name column
    $acc = AccountLedgerName::select('id', 'name', 'code', 'opening_balance', 'othersPCurrentBalance')
        ->find($id);

    $openingFeed   = (float) ($acc->opening_balance ?? 0);
    $openingChicks = (float) ($acc->othersPCurrentBalance ?? 0);

    $applyTypeFilter = function ($q) use ($type, $FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
        if ($type === 'feed') {
            $q->where(function ($w) use ($FEED_COMPANY_ID) {
                $w->where('companyId', $FEED_COMPANY_ID)
                  ->orWhere(function ($w2) {
                      $w2->whereNull('companyId')->where('voucherType', 'not ilike', 'Chicks%');
                  });
            });
        } elseif ($type === 'chicks') {
            $q->where(function ($w) use ($CHICKS_COMPANY_ID) {
                $w->where('companyId', $CHICKS_COMPANY_ID)
                  ->orWhere(function ($w2) {
                      $w2->whereNull('companyId')->where('voucherType', 'ilike', 'Chicks%');
                  });
            });
        } else {
            $q->where(function ($w) use ($FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
                $w->whereIn('companyId', [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID])
                  ->orWhereNull('companyId');
            });
        }
    };

    // ================= Previous balance =================
    $basePrevQ = CompanyAndDealerBasedTransactionView::query()
        ->where('chartOfHeadId', $id)
        ->where('voucherDate', '<', $fromDate);

    $feedPrevTxn = (float) ((clone $basePrevQ)
        ->where(function ($w) use ($FEED_COMPANY_ID) {
            $w->where('companyId', $FEED_COMPANY_ID)
              ->orWhere(function ($w2) {
                  $w2->whereNull('companyId')->where('voucherType', 'not ilike', 'Chicks%');
              });
        })
        ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
        ->value('balance') ?? 0);

    $chicksPrevTxn = (float) ((clone $basePrevQ)
        ->where(function ($w) use ($CHICKS_COMPANY_ID) {
            $w->where('companyId', $CHICKS_COMPANY_ID)
              ->orWhere(function ($w2) {
                  $w2->whereNull('companyId')->where('voucherType', 'ilike', 'Chicks%');
              });
        })
        ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
        ->value('balance') ?? 0);

    $previousFeed   = $feedPrevTxn   + $openingFeed;
    $previousChicks = $chicksPrevTxn + $openingChicks;

    $previousBalances = [
        'feed'   => $previousFeed,
        'chicks' => $previousChicks,
        'total'  => $previousFeed + $previousChicks,
    ];

    $previousBalanceForType = $type === 'feed'
        ? $previousFeed
        : ($type === 'chicks' ? $previousChicks : ($previousFeed + $previousChicks));

    // ================= Approved list =================
    $listQ = CompanyAndDealerBasedTransactionView::query()
        ->where('chartOfHeadId', $id)
        ->whereBetween('voucherDate', [$fromDate, $toDate])
        ->orderBy('voucherDate', 'asc');

    $applyTypeFilter($listQ);
    $reportData = $listQ->get();

    $enriched = $reportData->map(function ($t) {
        // Order
        $details = $this->resolveSalesOrderDetails($t->voucherNo, $t->voucherType);
        $t->salesOrderDetails = $this->normalizeDetailsForUI($details);

        // PaymentReceive
        $t->paymentLines = $this->resolvePaymentReceiveLines($t->voucherNo, $t->voucherType);

        // Return
        $t->returnDetails = $this->resolveReturnDetails($t->voucherNo, $t->voucherType);

        return $t;
    });

    // ================= dealerId from view =================
    $dealerId = (int) (
        ($reportData->first()->partyId ?? null)
        ?? CompanyAndDealerBasedTransactionView::query()
               ->where('chartOfHeadId', $id)
               ->orderBy('id', 'asc')
               ->value('partyId')
        ?? 0
    );

    $pendingRows = collect();
    $dbName = trim(($acc->name ?? '') . ' (' . ($acc->code ?? '') . ')');

    // =========================================================
    // ✅ 1) Pending PaymentReceive (status=0)
    // =========================================================
    if ($dealerId > 0) {

        $prQ = DB::table('view_payment_receive_infos as pri')
            ->select([
                'pri.id',
                'pri.companyId',
                DB::raw('pri."voucherNo" AS "voucherNo"'),
                DB::raw('COALESCE(pri."recDate", pri.created_at::date) AS "voucherDate"'),
                DB::raw('pri.amount AS amount'),
                DB::raw('pri."paymentforname" AS "paymentforname"'),
                DB::raw('COALESCE(pri."shortname", pri."bankname") AS "bankLabel"'),
                'pri.status',
            ])
            ->whereRaw('pri."chartOfHeadId" = ?', [$dealerId])
            ->whereBetween(DB::raw('COALESCE(pri."recDate", pri.created_at::date)'), [$fromDate, $toDate])
            ->where('pri.status', 0);

        if ($type === 'feed') {
            $prQ->whereRaw('pri."companyId" = ?', [$FEED_COMPANY_ID]);
        } elseif ($type === 'chicks') {
            $prQ->whereRaw('pri."companyId" = ?', [$CHICKS_COMPANY_ID]);
        } else {
            $prQ->whereIn(DB::raw('pri."companyId"'), [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID]);
        }

        $prRows = $prQ
            ->orderByRaw('COALESCE(pri."recDate", pri.created_at::date) ASC, pri."id" ASC')
            ->get();

        foreach ($prRows as $r) {
            $pendingRows->push((object)[
                'id'           => (int) $r->id,
                'chartOfHeadId' => (int) $id,
                'nameEn'       => 'Supply Chain',
                'name'         => $dbName,
                'voucherNo'    => $r->voucherNo,
                'voucherType'  => 'PaymentReceive',
                'voucherDate'  => $r->voucherDate,
                'debit'        => 0,
                'credit'       => (float) ($r->amount ?? 0),
                'note'         => 'Payment Receive pending credit entry',

                'paymentLines' => [[
                    'shortName' => $r->bankLabel ?? '—',
                    'bankName'  => $r->bankLabel ?? '—',
                    'amount'    => (float) ($r->amount ?? 0),
                ]],
                'salesOrderDetails' => [],
                'returnDetails'     => [],
            ]);
        }
    }

    // =========================================================
    // ✅ 2) Pending Chicks Sale (exact columns + FIXED join type)
    //
    // chicks_sales:
    //   id(bigint), dealerId(bigint), invoiceDate(date), totalAmount, status, companyId, chicksId(text code)
    // chicks_sale_details:
    //   chicksId(bigint FK -> chicks_sales.id), invoiceName, saleQty, salePrice
    // =========================================================
    if ($dealerId > 0 && $type !== 'feed') {

        $soQ = DB::table('chicks_sales as so')
            ->select([
                'so.id',
                'so.companyId',
                'so.dealerId',
                'so.chicksId',      // ✅ voucher code like CSO25111928
                'so.invoiceDate',
                DB::raw('COALESCE(so."totalAmount",0) as "totalAmount"'),
                'so.status',
            ])
            ->where('so.dealerId', $dealerId)
            ->whereBetween('so.invoiceDate', [$fromDate, $toDate])
            ->where(function ($w) {
                // your status values: pending/draft/0
                $w->whereRaw("LOWER(COALESCE(so.status::text,'')) IN ('pending','draft','0')");
            })
            ->orderBy('so.invoiceDate', 'asc');

        // type filter
        if ($type === 'chicks') {
            $soQ->where('so.companyId', $CHICKS_COMPANY_ID);
        } elseif ($type === 'all') {
            $soQ->whereIn('so.companyId', [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID]);
        } else {
            $soQ->where('so.companyId', $FEED_COMPANY_ID);
        }

        $soRows = $soQ->get();

        foreach ($soRows as $r) {

            // ✅ FIX: details join by SALE ID (bigint)
            // d.chicksId = so.id (NOT so.chicksId)
            $details = DB::table('chicks_sale_details as d')
                ->select([
                    DB::raw('COALESCE(d."invoiceName", \'Product\') as "productName"'),
                    DB::raw('COALESCE(d."saleQty",0) as "displayQty"'),
                    DB::raw('COALESCE(d."salePrice",0) as "salePrice"'),
                ])
                ->where('d.chicksId', $r->id)
                ->orderBy('d.id','asc')
                ->get()
                ->map(function ($x) {
                    return [
                        'productName' => $x->productName ?? 'Product',
                        'displayQty'  => (float) ($x->displayQty ?? 0),
                        'salePrice'   => (float) ($x->salePrice ?? 0),
                    ];
                })->values()->all();

            $pendingRows->push((object)[
                'id'           => (int) $r->id,
                'chartOfHeadId' => (int) $id,
                'nameEn'       => 'Supply Chain',
                'name'         => $dbName,

                // ✅ show voucher code
                'voucherNo'    => $r->chicksId, // CSO...

                'voucherType'  => 'ChicksSales',
                'voucherDate'  => $r->invoiceDate,
                'debit'        => (float) ($r->totalAmount ?? 0),
                'credit'       => 0,
                'note'         => 'Chicks sale pending debit entry',

                'salesOrderDetails' => $details,
                'paymentLines'      => [],
                'returnDetails'     => [],
            ]);
        }
    }

    $pendingReportData = $pendingRows->sortBy('voucherDate')->values();

    return response()->json([
        'data' => [
            'previousBalance'    => $previousBalanceForType,
            'previousBalances'   => $previousBalances,
            'reportData'         => $enriched,
            'pendingReportData'  => $pendingReportData,
        ],
    ], 200);
}




 // fertilizerDealerLedgerReport
 public function fzDealerLedgerReport(Request $request, $id)
 {
     $request->validate([
         'fromDate' => 'required|date',
         'toDate'   => 'required|date|after_or_equal:fromDate',
         'type'     => 'nullable|in:fertilizer,chicks,all',
     ]);

     $fromDate = $request->fromDate;
     $toDate   = $request->toDate;
     $type = strtolower($request->type ?? 'fertilizer');

     $FEED_COMPANY_ID   = 8;
     $CHICKS_COMPANY_ID = 3;

     $openingBalance = (float) (AccountLedgerName::where('id', $id)->value('opening_balance') ?? 0);

     $applyTypeFilter = function ($q) use ($type, $FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
         if ($type === 'fertilizer') {
             $q->where(function ($w) use ($FEED_COMPANY_ID) {
                 $w->where('companyId', $FEED_COMPANY_ID)
                 ->orWhere(function ($w2) { $w2->whereNull('companyId')->where('voucherType', 'not ilike', 'Chicks%'); });
             });
         } elseif ($type === 'chicks') {
             $q->where(function ($w) use ($CHICKS_COMPANY_ID) {
                 $w->where('companyId', $CHICKS_COMPANY_ID)
                 ->orWhere(function ($w2) { $w2->whereNull('companyId')->where('voucherType', 'ilike', 'Chicks%'); });
             });
         } else {
             $q->where(function ($w) use ($FEED_COMPANY_ID, $CHICKS_COMPANY_ID) {
                 $w->whereIn('companyId', [$FEED_COMPANY_ID, $CHICKS_COMPANY_ID])->orWhereNull('companyId');
             });
         }
     };

     $prevQ = CompanyAndDealerBasedTransactionView::query()
         ->where('chartOfHeadId', $id)
         ->where('voucherDate', '<', $fromDate);
     $applyTypeFilter($prevQ);

     $previousBalance = (float) ($prevQ
         ->selectRaw('COALESCE(SUM(debit),0) - COALESCE(SUM(credit),0) AS balance')
         ->value('balance') ?? 0);
     $previousBalance += $openingBalance;

     $listQ = CompanyAndDealerBasedTransactionView::query()
         ->where('chartOfHeadId', $id)
         ->whereBetween('voucherDate', [$fromDate, $toDate])
         ->orderBy('voucherDate', 'asc');
     $applyTypeFilter($listQ);

     $reportData = $listQ->get();

     $enriched = $reportData->map(function ($t) {
         $details = $this->resolveSalesOrderDetails($t->voucherNo, $t->voucherType);
         $t->salesOrderDetails = $this->normalizeDetailsForUI($details);
         return $t;
     });

     return response()->json([
         'data' => [
             'previousBalance' => $previousBalance,
             'reportData'      => $enriched,
         ]
     ], 200);
 }
    public function bankLedgerReportOldMain(Request $request, $id)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;

        $previousBalance = BankTransaction::where([
            ['voucherDate', '<', $fromDate],
            ['chartOfHeadId', $id]
        ])
            ->selectRaw('SUM(debit) - SUM(credit) AS balance')
            ->value('balance');

        $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

        $reportData = BankTransaction::where([
            ['voucherDate', '>=', $fromDate],
            ['voucherDate', '<=', $toDate],
            ['chartOfHeadId', $id]
        ])
            ->select('voucherNo', 'voucherDate', 'debit', 'credit', 'note', 'voucherType', 'bankname', 'bankcode', 'companyname')
            ->get();

        $data = [
            'previousBalance' => $previousBalance,
            'reportData' => $reportData
        ];

        return response()->json([
            'data' => $data
        ], 200);
    }

    public function bankLedgerReport(Request $request, $id)
{
    $fromDate = $request->fromDate;
    $toDate = $request->toDate;
    $companyId = $request->companyId;
    $limit = $this->resolvePaginationLimit($request, $request->boolean('forPrint') ? 1000 : 100, 3000);
    $page = max(1, (int) $request->input('page', 1));
    $offset = ($page - 1) * $limit;

    $previousBalanceQuery = BankTransaction::where([
        ['voucherDate', '<', $fromDate],
        ['chartOfHeadId', $id]
    ]);

    if ($companyId) {
        $previousBalanceQuery->where('companyId', $companyId);
    }

    $previousBalance = $previousBalanceQuery
        ->selectRaw('SUM(debit) - SUM(credit) AS balance')
        ->value('balance');

    $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

    $reportQuery = BankTransaction::where([
        ['voucherDate', '>=', $fromDate],
        ['voucherDate', '<=', $toDate],
        ['chartOfHeadId', $id]
    ]);

    if ($companyId) {
        $reportQuery->where('companyId', $companyId);
    }

    $reportQuery->orderBy('voucherDate')->orderBy('voucherNo');

    $total = (clone $reportQuery)->count();

    $pageOpeningBalance = $previousBalance;
    if ($offset > 0) {
        $priorPageRows = (clone $reportQuery)
            ->select('debit', 'credit')
            ->limit($offset)
            ->get();

        $pageOpeningBalance += $priorPageRows->sum(function ($row) {
            return (float) ($row->debit ?? 0) - (float) ($row->credit ?? 0);
        });
    }

    $reportData = (clone $reportQuery)
        ->select('voucherNo', 'voucherDate', 'debit', 'credit', 'note', 'voucherType', 'bankname', 'bankcode', 'companyname')
        ->skip($offset)
        ->take($limit)
        ->get();

    $lastPage = max(1, (int) ceil($total / max(1, $limit)));

    $data = [
        'previousBalance' => $previousBalance,
        'pageOpeningBalance' => $pageOpeningBalance,
        'reportData' => $reportData
    ];

    return response()->json([
        'data' => $data,
        'meta' => [
            'current_page' => $page,
            'last_page' => $lastPage,
            'per_page' => $limit,
            'total' => $total,
            'currentPage' => $page,
            'lastPage' => $lastPage,
            'perPage' => $limit,
        ],
    ], 200);
}


    public function bankLedgerReportOld(Request $request, $id)
    {
        $fromDate = $request->fromDate;
        $toDate = $request->toDate;

        // Calculate previous balance
        $previousBalance = Transaction::join('account_ledger_name', 'account_ledger_name.id', '=', 'transactions.chartOfHeadId')
            ->where([
                ['transactions.voucherDate', '<', $fromDate],
                ['transactions.chartOfHeadId', $id],
                ['account_ledger_name.partyType', 'B']  // Filter for banks
            ])
            ->selectRaw('SUM(transactions.debit) - SUM(transactions.credit) AS balance')
            ->value('balance');
        $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

        // Fetch report data with bank and company info
        $reportData = Transaction::join('account_ledger_name', 'account_ledger_name.id', '=', 'transactions.chartOfHeadId')
            ->leftJoin('companies', 'companies.id', '=', 'transactions.companyId')
            ->where([
                ['transactions.voucherDate', '>=', $fromDate],
                ['transactions.voucherDate', '<=', $toDate],
                ['transactions.chartOfHeadId', $id],
                ['account_ledger_name.partyType', 'B']  // Filter for banks
            ])
            ->select(
                'transactions.*',
                'account_ledger_name.name AS bankName',
                'account_ledger_name.code AS bankCode',
                'account_ledger_name.current_balance AS currentBalance',
                'companies.nameEn AS companyName'
            )
            ->get();

        // Prepare data for response
        $data = [
            'previousBalance' => $previousBalance,
            'reportData' => $reportData
        ];

        return response()->json([
            'data' => $data
        ], 200);
    }

    public function getDealerClosingBalanceReportOld(Request $request)
    {
        $query = Dealer::join('account_ledger_name', 'account_ledger_name.partyId', 'dealers.id')
            ->where('account_ledger_name.partyType', 'D');

        // Apply dynamic filters
        $filters = ['dealerType', 'zoneId', 'dealerGroup'];
        foreach ($filters as $filter) {
            if ($request->filled($filter)) {
                $query->where("dealers.$filter", $request->$filter);
            }
        }

        $report = $query->select(
            'dealers.id as dealerId',
            'dealers.tradeName',
            'dealers.dealerCode',
            'dealers.dealerType',
            'dealers.zoneId',
            'dealers.dealerGroup',
            'account_ledger_name.current_balance',
            'account_ledger_name.id as chartOfHeadId'
        )->get();

        return response()->json([
            'data' => $report
        ], 200);
    }

    public function getDealerClosingBalanceReport(Request $request)
    {
        $query = DB::table('dealer_account_ledger_view');
        // Apply dynamic filters
        $filters = ['dealerType', 'zoneId', 'dealerGroup'];
        foreach ($filters as $filter) {
            if ($request->filled($filter)) {
                $query->where("$filter", $request->$filter);
            }
        }


        $report = $query->select(
            'dealerId',
            'tradeName',
            'dealerCode',
            'dealerType',
            'zoneId',
            'dealerGroup',
            'current_balance',
            'chicksCurrentBalance',
            'othersPCurrentBalance',
            'chartOfHeadId'
        )->get();

        return response()->json([
            'data' => $report
        ], 200);
    }


//// DealerGroup wise Egg, Feed,Chicks Closing Balance
    public function getFeedDealerClosingBalanceReport(Request $request)
{
    //return $this->getDealerClosingBalanceByGroup($request, 'Feed');
    return $this->getDealerClosingBalanceByGroup($request, ['Feed', 'Feed And Chicks']);
}

//fertilizer
public function getFzDealerClosingBalanceReport(Request $request)
{
    return $this->getDealerClosingBalanceByGroup($request, 'Fertilizer');
}

//live bird
public function getLbDealerClosingBalanceReport(Request $request)
{
    return $this->getDealerClosingBalanceByGroup($request, 'Live Bird');
}

//wastage
public function getWsDealerClosingBalanceReport(Request $request)
{
    return $this->getDealerClosingBalanceByGroup($request, 'Wastage');
}

public function getEggDealerClosingBalanceReport(Request $request)
{
    return $this->getDealerClosingBalanceByGroup($request, 'Egg');
}

public function getChicksDealerClosingBalanceReport(Request $request)
{
    return $this->getDealerClosingBalanceByGroup($request, dealerGroup: ['Chicks', 'Feed And Chicks']);
}

// private function getDealerClosingBalanceByGroup(Request $request, $dealerGroup)
// {
//     $query = DB::table('dealer_account_ledger_view as dal')
//         ->leftJoin('zones as z', 'dal.zoneId', '=', 'z.id')
//         ->where('dal.dealerGroup', $dealerGroup);

//     // Apply dynamic filters
//     $filters = ['dealerType', 'zoneId'];
//     foreach ($filters as $filter) {
//         if ($request->filled($filter)) {
//             $query->where("dal.$filter", $request->$filter);
//         }
//     }

//     $report = $query->select(
//         'dal.dealerId',
//         'dal.tradeName',
//         'dal.dealerCode',
//         'dal.dealerType',
//         'dal.zoneId',
//         'z.zoneName',
//         'dal.dealerGroup',
//         'dal.current_balance',
//         'dal.chartOfHeadId'
//     )
//     ->orderBy('dal.dealerId', 'desc')
//     ->get();

//     return response()->json([
//         'data' => $report
//     ], 200);
// }

// with Feed And Chicks
private function getDealerClosingBalanceByGroupOld(Request $request, $dealerGroup)
{
    $dealerGroups = is_array($dealerGroup)
        ? $dealerGroup
        : [$dealerGroup];

    $query = DB::table('dealer_account_ledger_view as dal')
        ->leftJoin('zones as z', 'dal.zoneId', '=', 'z.id')
        ->whereIn('dal.dealerGroup', $dealerGroups);
    // Apply dynamic filters
    $filters = ['tradeName','dealerType', 'zoneId'];
    foreach ($filters as $filter) {
        if ($request->filled($filter)) {
            $query->where("dal.$filter", $request->$filter);
        }
    }

    $report = $query->select(
        'dal.dealerId',
        'dal.tradeName',
        'dal.dealerCode',
        'dal.dealerType',
        'dal.zoneId',
        'z.zoneName',
        'dal.dealerGroup',
        'dal.current_balance',
        'dal.chicksCurrentBalance',
        'dal.othersPCurrentBalance',
        'dal.chartOfHeadId'
    )
    ->orderBy('dal.dealerId', 'desc')
    ->get();

    return response()->json([
        'data' => $report
    ], 200);
}

private function getDealerClosingBalanceByGroup(Request $request, $dealerGroup)
{
    $dealerGroups = is_array($dealerGroup) ? $dealerGroup : [$dealerGroup];

    $query = DB::table('dealer_account_ledger_view as dal')
        ->leftJoin('zones as z', 'dal.zoneId', '=', 'z.id')
        ->whereIn('dal.dealerGroup', $dealerGroups);

    // Apply dynamic filters
    $filters = ['dealerId', 'dealerType', 'zoneId'];
    foreach ($filters as $filter) {
        if ($request->filled($filter)) {
            $query->where("dal.$filter", $request->$filter);
        }
    }

    $report = $query->select(
        'dal.dealerId',
        'dal.tradeName',
        'dal.dealerCode',
        'dal.dealerType',
        'dal.zoneId',
        'z.zoneName',
        'dal.dealerGroup',
        'dal.current_balance',
        'dal.chicksCurrentBalance',
        'dal.othersPCurrentBalance',
        'dal.chartOfHeadId'
    )
    ->orderBy('dal.dealerId', 'desc')
    ->get();

    return response()->json(['data' => $report], 200);
}


//

/// All ChartOfHeadId
// public function chartOfHeadLedgerReport(Request $request, $id)
// {
//     $fromDate = $request->fromDate;
//     $toDate = $request->toDate;

//     if (!$fromDate || !$toDate) {
//         return response()->json(['message' => 'fromDate and toDate are required.'], 422);
//     }

//     $transactions = AllChartOfHeadTransactionView::where('chartOfHeadId', $id)
//         ->whereBetween('voucherDate', [$fromDate, $toDate])
//         ->orderBy('voucherDate')
//         ->get();

//     $previousBalance = AllChartOfHeadTransactionView::where('chartOfHeadId', $id)
//         ->where('voucherDate', '<', $fromDate)
//         ->selectRaw('SUM(debit) - SUM(credit) AS balance')
//         ->value('balance');

//     $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

//     return response()->json([
//         'data' => [
//             'previousBalance' => $previousBalance,
//             'reportData' => $transactions
//         ]
//     ], 200);
// }

// All ChartOfHeadId with sales order details
public function chartOfHeadLedgerReport(Request $request, $id)
{
    $fromDate = $request->fromDate;
    $toDate = $request->toDate;
    $limit = $this->resolvePaginationLimit($request, $request->boolean('forPrint') ? 1000 : 100, 3000);
    $page = max(1, (int) $request->input('page', 1));
    $offset = ($page - 1) * $limit;

    if (!$fromDate || !$toDate) {
        return response()->json(['message' => 'fromDate and toDate are required.'], 422);
    }

    $query = DB::table('view_all_chart_of_head_transactions')
        ->where('chartOfHeadId', $id)
        ->whereBetween('voucherDate', [$fromDate, $toDate])
        ->orderBy('voucherDate')
        ->orderBy('voucherNo');

    $previousBalance = DB::table('view_all_chart_of_head_transactions')
        ->where('chartOfHeadId', $id)
        ->where('voucherDate', '<', $fromDate)
        ->selectRaw('SUM(debit) - SUM(credit) AS balance')
        ->value('balance');

    $previousBalance = is_null($previousBalance) ? 0 : $previousBalance;

    $total = (clone $query)->count();
    $pageOpeningBalance = $previousBalance;

    if ($offset > 0) {
        $priorPageRows = (clone $query)
            ->select('debit', 'credit')
            ->limit($offset)
            ->get();

        $pageOpeningBalance += $priorPageRows->sum(function ($row) {
            return (float) ($row->debit ?? 0) - (float) ($row->credit ?? 0);
        });
    }

    $transactions = (clone $query)
        ->select(
            'id',
            'chartOfHeadId',
            'companyname',
            'name',
            'voucherNo',
            'voucherType',
            'voucherDate',
            'debit',
            'credit',
            'note'
        )
        ->skip($offset)
        ->take($limit)
        ->get();

    $includeDetails = $request->boolean('includeDetails') && class_exists(\App\Services\EggSalesOrderService::class);
    $eggSalesOrderService = $includeDetails ? app(\App\Services\EggSalesOrderService::class) : null;
    $enrichedTransactions = $includeDetails ? $transactions->map(function ($transaction) use ($eggSalesOrderService) {
        if ($transaction->voucherType === 'SalesOrder') {
            $salesOrderInfo = $eggSalesOrderService->getSalesOrderDetailsWithProducts($transaction->voucherNo, $transaction->voucherType);
            $transaction->salesOrderDetails = $salesOrderInfo;
        } else {
            $transaction->salesOrderDetails = null;
        }
        return $transaction;
    }) : $transactions;

    $lastPage = max(1, (int) ceil($total / max(1, $limit)));

    return response()->json([
        'data' => [
            'previousBalance' => $previousBalance,
            'pageOpeningBalance' => $pageOpeningBalance,
            'reportData' => $enrichedTransactions
        ],
        'meta' => [
            'current_page' => $page,
            'last_page' => $lastPage,
            'per_page' => $limit,
            'total' => $total,
            'currentPage' => $page,
            'lastPage' => $lastPage,
            'perPage' => $limit,
        ],
    ], 200);
}



public function getDealerPaymentStatementReport(Request $request)
{
    $dealerId = $request->dealerId;

    $dealer = DB::table('dealer_account_ledger_view as dal')
        ->leftJoin('zones as z', 'dal.zoneId', '=', 'z.id')
        ->where('dal.dealerId', $dealerId)
        ->select(
            'dal.dealerId',
            'dal.tradeName',
            'dal.dealerCode',
            'z.zoneName',
            'dal.current_balance as feedClosing',
            'dal.chicksCurrentBalance as chicksClosing'
        )
        ->first();

    if (!$dealer) {
        return response()->json(['message' => 'Dealer not found'], 404);
    }

    $FEED_ID   = 1;
    $CHICKS_ID = 2;

    $dealerCol = 'chartOfHeadId';

    $feedPayments = DB::table('view_payment_receive_infos')
        ->where($dealerCol, $dealerId)
        ->where('status', 0)
        ->where('paymentFor', $FEED_ID)
        ->select(
            'status',
            'voucherNo',
            DB::raw('"bankname" as "bankName"'),
            DB::raw('"shortname" as "shortName"'),
            'amount',
            DB::raw('"recDate" as "paymentDate"')
        )
        ->orderBy('recDate', 'desc')
        ->get();

    $chicksPayments = DB::table('view_payment_receive_infos')
        ->where($dealerCol, $dealerId)
        ->where('status', 0)
        ->where('paymentFor', $CHICKS_ID)
        ->select(
            'status',
            'voucherNo',
            DB::raw('"bankname" as "bankName"'),
            DB::raw('"shortname" as "shortName"'),
            'amount',
            DB::raw('"recDate" as "paymentDate"')
        )
        ->orderBy('recDate', 'desc')
        ->get();

    return response()->json([
        'feed' => [
            'dealerId'   => $dealer->dealerId,
            'tradeName'  => $dealer->tradeName,
            'dealerCode' => $dealer->dealerCode,
            'zoneName'   => $dealer->zoneName,
            'closing'    => $dealer->feedClosing,
            'payments'   => $feedPayments,
        ],
        'chicks' => [
            'dealerId'   => $dealer->dealerId,
            'tradeName'  => $dealer->tradeName,
            'dealerCode' => $dealer->dealerCode,
            'zoneName'   => $dealer->zoneName,
            'closing'    => $dealer->chicksClosing,
            'payments'   => $chicksPayments,
        ],
    ], 200);
}


public function getDealerPaymentStatementsBulk(Request $request)
{
    $dealerIds = $request->input('dealerIds', []);
    if (is_string($dealerIds)) {
        $dealerIds = array_filter(array_map('intval', explode(',', $dealerIds)));
    }
    if (!is_array($dealerIds) || empty($dealerIds)) {
        return response()->json(['message' => 'dealerIds is required (array or comma-separated)'], 422);
    }

    $FEED_ID   = 1;
    $CHICKS_ID = 2;

    $dealerCol      = 'chartOfHeadId';
    $dealerColQuoted = DB::raw('"'.$dealerCol.'"');
    $recDateQuoted   = DB::raw('"recDate"');

    // ---- Dealer base info
    $dealers = DB::table('dealer_account_ledger_view as dal')
        ->leftJoin('zones as z', 'dal.zoneId', '=', 'z.id')
        ->whereIn('dal.dealerId', $dealerIds)
        ->select(
            'dal.dealerId',
            'dal.tradeName',
            'dal.dealerCode',
            'z.zoneName',
            'dal.current_balance as feedClosing',
            'dal.chicksCurrentBalance as chicksClosing'
        )
        ->get()
        ->keyBy('dealerId');

    if ($dealers->isEmpty()) {
        return response()->json(['message' => 'No dealers found'], 404);
    }

    // ---- FEED payments
    $feedRows = DB::table('view_payment_receive_infos')
        ->whereIn($dealerColQuoted, $dealerIds)
        ->where('status', 0)
        ->where('paymentFor', $FEED_ID)
        ->select(
            DB::raw('"chartOfHeadId" as "dealerId"'),
            'status',
            'voucherNo',
            DB::raw('"bankname" as "bankName"'),
            DB::raw('"shortname" as "shortName"'),
            'amount',
            DB::raw('"recDate" as "paymentDate"')
        )
        ->orderBy($recDateQuoted, 'desc')
        ->get()
        ->groupBy('dealerId');

    // ---- CHICKS payments
    $chicksRows = DB::table('view_payment_receive_infos')
        ->whereIn($dealerColQuoted, $dealerIds)
        ->where('status', 0)
        ->where('paymentFor', $CHICKS_ID)
        ->select(
            DB::raw('"chartOfHeadId" as "dealerId"'),
            'status',
            'voucherNo',
            DB::raw('"bankname" as "bankName"'),
            DB::raw('"shortname" as "shortName"'),
            'amount',
            DB::raw('"recDate" as "paymentDate"')
        )
        ->orderBy($recDateQuoted, 'desc')
        ->get()
        ->groupBy('dealerId');

    // ---- Build map: dealerId => { feed, chicks }
    $out = [];
    foreach ($dealers as $dId => $d) {
        $out[$dId] = [
            'feed' => [
                'dealerId'   => $d->dealerId,
                'tradeName'  => $d->tradeName,
                'dealerCode' => $d->dealerCode,
                'zoneName'   => $d->zoneName,
                'closing'    => $d->feedClosing,
                'payments'   => array_values(($feedRows[$dId] ?? collect())->toArray()),
            ],
            'chicks' => [
                'dealerId'   => $d->dealerId,
                'tradeName'  => $d->tradeName,
                'dealerCode' => $d->dealerCode,
                'zoneName'   => $d->zoneName,
                'closing'    => $d->chicksClosing,
                'payments'   => array_values(($chicksRows[$dId] ?? collect())->toArray()),
            ],
        ];
    }

    return response()->json($out, 200);
}



/// BankClosingBalanceReport
public function getBankClosingBalanceReport(Request $request)
{
    $query = DB::table('bank_account_ledger_view');
    // Apply dynamic filters
    $filters = ['shortName', 'companyId', 'bankaAccountType'];
    foreach ($filters as $filter) {
        if ($request->filled($filter)) {
            $query->where("$filter", $request->$filter);
        }
    }


    $report = $query->select(
        'bankListId',
        'bankName',
        'shortName',
        'accountNo',
        'companyId',
        'companyNameEn',
        'bankaAccountType',
        'opening_balance',
        'current_balance',
        'chicksCurrentBalance',
        'othersPCurrentBalance',
        'chartOfHeadId'
    )
    ->orderBy('bankListId', 'desc')
    ->get();

    return response()->json([
        'data' => $report
    ], 200);
}







}