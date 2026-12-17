<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\PaymentReceiveFormUpdateRequest;
use App\Http\Requests\PaymentReceiveInfoRequest;
use App\Http\Resources\PaymentReceiveInfoResource;
use App\Models\AccountLedgerName;
use App\Models\ChicksSales;
use App\Models\InvoiceWisePaymentReceive;
use App\Models\PaymentReceiveInfo;
use App\Models\SalesOrder;
use App\Services\AccountsCreditService;
use App\Services\AccountsDebitService;
use App\Services\InvoiceWisePaymentService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\CacheService;
use Illuminate\Support\Facades\Log;

class PaymentReceiveInfoController extends Controller
{
  private $accountDebit;
  private $accountCredit;
  protected $invoiceWisePayment;
  protected $cacheService;
  public function __construct(AccountsDebitService $accountDebit, AccountsCreditService $accountCredit, InvoiceWisePaymentService $invoiceWisePayment,CacheService $cacheService)
  {
    $this->accountDebit = $accountDebit;
    $this->accountCredit = $accountCredit;
    $this->invoiceWisePayment = $invoiceWisePayment;
    $this->cacheService = $cacheService;

  }
  public function indexOld(Request $request)
  {
    $oneYearAgo = now()->subYear()->format('Y-m-d');
    $today = today()->format('Y-m-d');

    $voucherNo = $request->voucherNo ?? null;
    $chartOfHeadId = $request->chartOfHeadId ?? null;
    $companyId = $request->companyId ?? null;
    $paymentFor = $request->paymentFor ?? null;
    // $bankId = $request->bankId ?? null;
    $paymentType = $request->paymentType ?? null;
    $startDate = $request->input('startDate', $oneYearAgo);
    $endDate = $request->input('endDate', $today);
    $status = $request->status ?? null;
    $query = PaymentReceiveInfo::query();

    // Filter by voucherNo
    if ($voucherNo) {
      $query->where('voucherNo', 'LIKE', '%' . $voucherNo . '%');
    }

    // Filter by chartOfHeadId
    if ($chartOfHeadId) {
      $query->where('chartOfHeadId', operator: $chartOfHeadId);
    }

    // Filter by companyId
    if ($companyId) {
        $query->where('companyId', operator: $companyId);
    }

     // Filter by paymentFor
     if ($paymentFor) {
        $query->where('paymentFor', $paymentFor);
      }

    // Filter by paymentType
    if ($paymentType) {
      $query->where('paymentType', $paymentType);
    }

    //filter recDate
    if ($startDate && $endDate) {
      $query->whereBetween('recDate', [$startDate, $endDate]);
    }

     // Filter by status
     if (!is_null($status)) {  // Ensure status can be 0
        $query->where('status', $status);
    }

    // Fetch pr_infos with eager loading of related data
    //$pr_infos = $query->latest()->get();
    $pr_infos = $query->with(['company', 'dealer', 'employee', 'bank', 'pFor', 'invoicePaymentReceivesList.saleInvoice'])->latest()->get();

    // Check if any pr_infos found
    if ($pr_infos->isEmpty()) {
      return response()->json(['message' => 'No Payment Receive Info found', 'data' => []], 200);
    }

    // Use the PaymentReceiveInfoResource to transform the data
    $transformedPaymentReceives = PaymentReceiveInfoResource::collection($pr_infos);

    // Return Payment receive transformed with the resource
    return response()->json([
      'message' => 'Success!',
      'data' => $transformedPaymentReceives
    ], 200);
  }

  public function index(Request $request)
  {
    $oneYearAgo = now()->subYear()->format('Y-m-d');
    $today = today()->format('Y-m-d');

    // Filters
    $voucherNo       = $request->voucherNo;
    $chartOfHeadId   = $request->chartOfHeadId;
    $companyId       = $request->companyId;
    $paymentFor      = $request->paymentFor;
    $paymentType     = $request->paymentType;
    $amount          = $request->amount;
    $startDate       = $request->input('startDate', $oneYearAgo);
    $endDate         = $request->input('endDate', $today);
    $status          = $request->status;
    $limit           = $this->resolvePaginationLimit($request, 25, 3000);

    $query = PaymentReceiveInfo::query();

    // Filter by voucherNo
    if ($voucherNo) {
      $query->where('voucherNo', 'LIKE', '%' . $voucherNo . '%');
    }

    // Filter by chartOfHeadId
    if ($chartOfHeadId) {
      $query->where('chartOfHeadId', operator: $chartOfHeadId);
    }

    // Filter by companyId
    if ($companyId) {
        $query->where('companyId', operator: $companyId);
    }

     // Filter by paymentFor
     if ($paymentFor) {
        $query->where('paymentFor', operator: $paymentFor);
      }

    // Filter by paymentType
    if ($paymentType) {
      $query->where('paymentType', operator: $paymentType);
    }

    // Filter by amount
    if ($amount) {
        $query->where('amount', operator: $amount);
      }

    //filter recDate
    if ($startDate && $endDate) {
      $query->whereBetween('recDate', [$startDate, $endDate]);
    }

     // Filter by status
     if (!is_null($status)) {  // Ensure status can be 0
        $query->where('status', $status);
    }

    // Fetch pr_infos with eager loading of related data
    //$pr_infos = $query->latest()->get();
    // Phase B4 perf: dropped the deep `invoicePaymentReceivesList.saleInvoice`
    // eager-load from the list endpoint. The list page does not render those
    // nested rows; detail/show endpoints still load the full graph on demand.
    $pr_infos = $query->with([
      'company:id,nameEn',
      'dealer:id,tradeName,dealerCode,contactPerson,phone,address',
      'employee:id,first_name,last_name,emp_id,email,phone_number',
      'bank:id,bankName,accountNo,shortName',
      'pFor:id,name',
      'createBy:id,name,username',
      'approvedBy:id,name,username',
      'creator:id,name,username',
      'updater:id,name,username',
      'submitter:id,name,username',
      'approver:id,name,username',
    ])->latest()->paginate($limit);

    // Return paginated response
    return response()->json([
        'message' => 'Success!',
      'data' => PaymentReceiveInfoResource::collection($pr_infos->getCollection())->resolve($request),
      'meta' => $this->paginationMeta($pr_infos),
    ], 200);
  }

  public function store(PaymentReceiveInfoRequest $request)
  {
    $dataArray = [];
    DB::beginTransaction();
    try {
      foreach ($request->payments as $key => $singlePayment) {
        $pr_infos = new PaymentReceiveInfo();
        $pr_infos->voucherNo = $singlePayment['voucherNo'] ?? null;
        $pr_infos->companyId = $singlePayment['companyId'];
        $pr_infos->recType = $singlePayment['recType'];
        $pr_infos->chartOfHeadId = $singlePayment['receiverId'];
        $pr_infos->amount = $singlePayment['amount'];
        $pr_infos->recDate = $singlePayment['recDate'];
        $pr_infos->paymentType = $singlePayment['paymentType'];
        $pr_infos->paymentMode = $singlePayment['paymentMode'];
        $pr_infos->paymentFor = $singlePayment['paymentFor'];
        $pr_infos->note = $singlePayment['note'];
        $pr_infos->invoiceType = $singlePayment['invoiceType'];
        $pr_infos->checkNo = $singlePayment['checkNo'];
        $pr_infos->checkDate = $singlePayment['checkDate'];
        $pr_infos->trxId = $singlePayment['trxId'];
        $pr_infos->ref = $singlePayment['ref'];
        $pr_infos->createdBy = auth()->user()->id;
        $pr_infos->save();
        $paidAmount = $singlePayment['amount'];
        $paymentReceiveId = $pr_infos->id;
        if (isset($singlePayment['sale_order']) && is_array($singlePayment['sale_order']) && count($singlePayment['sale_order']) > 0) {
          foreach ($singlePayment['sale_order'] as $detail) {
            $saleId = $detail['id'] ?? null;
            $dueAmount = $detail['dueAmount'] ?? 0;
            $tAmount = $detail['totalAmount'] ?? 0;
            // $dueAmount = $tAmount - $paidAmount;

            if ($saleId) {
              $dbDetail = new InvoiceWisePaymentReceive();
              $dbDetail->paymentReceiveId = $paymentReceiveId;
              $dbDetail->saleInvoiceId = $saleId;
              $dbDetail->dueAmount = $dueAmount;
              $dbDetail->paidAmount = min($paidAmount, $dueAmount);
              $dbDetail->paidDate = $pr_infos->recDate;
              $dbDetail->save();

              $paidAmount -= $dueAmount;
              if ($paidAmount <= 0) {
                break;
              }
            } else {
              // \Log::warning('Missing sale ID in sale order detail:', $detail);
            }
          }
        } else {
          // \Log::warning('Sale order is missing or invalid for payment index ' . $key);
        }
        $dataArray[] = new PaymentReceiveInfoResource($pr_infos);
      }
      DB::commit();
      return response()->json([
        'message' => 'Payment Receive Info created successfully',
        'data' => $dataArray,
      ], 200);
    } catch (\Exception $e) {
      DB::rollBack();
      return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
  }


  public function show($id)
  {
    $pr_info = PaymentReceiveInfo::with([
      'company:id,nameEn',
      'dealer.zone',
      'employee',
      'bank',
      'pFor',
      'createBy:id,name,username',
      'approvedBy:id,name,username',
      'creator:id,name,username',
      'updater:id,name,username',
      'submitter:id,name,username',
      'approver:id,name,username',
      'invoicePaymentReceivesList.saleInvoice',
    ])->find($id);

    if (!$pr_info) {
      return response()->json(['message' => 'Payment Receive Info not found'], 404);
    }
    return new PaymentReceiveInfoResource($pr_info);
  }


  public function update(PaymentReceiveFormUpdateRequest $request, $id)
  {
    DB::beginTransaction();
    try {
      $pr_infos = PaymentReceiveInfo::find($id);
      if (!$pr_infos) {
        return $this->sendError('Payment Receive Info not found.');
      }

      // Check if the status is 'Approved' (integer value 1)
      if ($pr_infos->status === 1) {
        return response()->json([
          'message' => 'Updates are not allowed. Payment Receive Info is already approved.'
        ], 403);
      }


      $pr_infos->voucherNo = $request->voucherNo;
      $pr_infos->companyId = $request->companyId;
      $pr_infos->recType = $request->recType;
      $pr_infos->chartOfHeadId = $request->receiverId;
      $pr_infos->amount = $request->amount;
      $pr_infos->recDate = $request->recDate;
      $pr_infos->paymentType = $request->paymentType;
      $pr_infos->paymentMode = $request->paymentMode;
      $pr_infos->paymentFor = $request->paymentFor;
      $pr_infos->note = $request->note;
      $pr_infos->invoiceType = $request->invoiceType;
      $pr_infos->checkNo = $request->checkNo;
      $pr_infos->checkDate = $request->checkDate;
      $pr_infos->trxId = $request->trxId;
      $pr_infos->ref = $request->ref;
      $pr_infos->modifiedBy = auth()->user()->id;

      $pr_infos->save();
      $paidAmount = $request->amount;
      InvoiceWisePaymentReceive::where('paymentReceiveId', $id)->delete();
      if (isset($request->sale_order) && count($request->sale_order) > 0 && $request->invoiceType == 1) {
        foreach ($request->sale_order as $detail) {
          $saleId = $detail['id'] ?? null;
          $dueAmount = $detail['dueAmount'] ?? 0;
          $tAmount = $detail['totalAmount'] ?? 0;

          if ($saleId) {
            $dbDetail = new InvoiceWisePaymentReceive();
            $dbDetail->paymentReceiveId = $id;
            $dbDetail->saleInvoiceId = $saleId;
            $dbDetail->dueAmount = $dueAmount;
            $dbDetail->paidAmount = min($paidAmount, $dueAmount);
            $dbDetail->paidDate = $pr_infos->recDate;
            $dbDetail->save();

            $paidAmount -= $dueAmount;
            if ($paidAmount <= 0) {
              break;
            }
          } else {
            // \Log::warning('Missing sale ID in sale order detail:', $detail);
          }
        }
      }

      DB::commit();
      return response()->json([
        'message' => 'Payment Receive Updated successfully',
        'data' => new PaymentReceiveInfoResource($pr_infos),
      ], 200);
    } catch (\Exception $e) {
      DB::rollBack();
      // Handle the exception here
      return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
    }
  }

  public function destroy($id)
  {
    $pr_infos = PaymentReceiveInfo::find($id);
    if (!$pr_infos) {
      return response()->json(['message' => 'Payment Receive not found'], 404);
    }

    $pr_infos->delete();
    return response()->json([
      'message' => 'Payment Receive deleted successfully',
    ], 200);
  }


  public function updateStatus(Request $request, $id)
  {
      DB::beginTransaction();
      try {
          $pr_infos = PaymentReceiveInfo::with(
              'invoicePaymentReceivesList',
              'invoicePaymentReceivesList.saleInvoice'
          )->find($id);

          if (!$pr_infos) {
              return response()->json(['message' => 'Payment Receive not found'], 404);
          }

          // 🚫 Block if already approved
          if ($pr_infos->status == 'approved' || $pr_infos->status == 1) {
              return response()->json([
                  'message' => 'Status change is not allowed for already approved records.'
              ], 403);
          }

          $pr_infos->status = $request->status;

          if ($request->status == 1) {
              // ===== Voucher Info =====
              $voucherNo   = $pr_infos->voucherNo;
              $voucherType = 'PaymentReceive';
              $voucherDate = $pr_infos->recDate;
              $companyId   = $pr_infos->companyId;

              // ===== Ledger Heads =====
              if ($pr_infos->recType == 1) {
                  $dealerHead  = AccountLedgerName::where([
                      'partyId'   => $pr_infos->chartOfHeadId,
                      'partyType' => 'D'
                  ])->first();

                  $paymentHead = AccountLedgerName::where([
                      'partyId'   => $pr_infos->paymentType,
                      'partyType' => 'B'
                  ])->first();
              }

              // ===== Ledger Entries =====
              $this->accountCredit->setCreditData(
                  chartOfHeadId: $dealerHead->id,
                  companyId:     $companyId,
                  voucherNo:     $voucherNo,
                  voucherType:   $voucherType,
                  voucherDate:   $voucherDate,
                  note:          'Payment Receive approved credit entry',
                  credit:        $pr_infos->amount,
                  trCategory:    $pr_infos->paymentFor
              );

              $this->accountDebit->setDebitData(
                  chartOfHeadId: $paymentHead->id,
                  companyId:     $companyId,
                  voucherNo:     $voucherNo,
                  voucherType:   $voucherType,
                  voucherDate:   $voucherDate,
                  note:          'Payment Receive approved debit entry',
                  debit:         $pr_infos->amount,
                  trCategory:    $pr_infos->paymentFor
              );

              // ===== Ledger Balance Update =====
              if ((int)$pr_infos->paymentFor === 2) {
                  // 🔹 Chicks Payment: update chicks balance
                  $dealerHead->decrement('chicksCurrentBalance', $pr_infos->amount);
                  $paymentHead->increment('current_balance', $pr_infos->amount);
              } else {
                  // 🔹 Default: feed/sales
                  $dealerHead->decrement('current_balance', $pr_infos->amount);
                  $paymentHead->increment('current_balance', $pr_infos->amount);
              }
          }

          // ===== Invoice Payment Allocation =====
          if ($pr_infos->paymentFor != 14) {
              if ($pr_infos->invoicePaymentReceivesList && count($pr_infos->invoicePaymentReceivesList) > 0) {
                  foreach ($pr_infos->invoicePaymentReceivesList as $invoicePaymentReceive) {
                      $saleInvoice = $invoicePaymentReceive->saleInvoice;
                      $newDueAmount = $saleInvoice->dueAmount - $invoicePaymentReceive->paidAmount;
                      $paymentStatus = $newDueAmount == 0 ? 'Paid' : 'Partial';

                      $saleInvoice->update([
                          'dueAmount'     => $newDueAmount,
                          'paymentStatus' => $paymentStatus
                      ]);
              }
              } else {
                  // 🔀 Choose model based on paymentFor
                  if ($pr_infos->paymentFor == 5) {
                      $orderModel = SalesOrder::class;
                  } elseif ($pr_infos->paymentFor == 1 && $pr_infos->companyId == 2) {
                      $orderModel = FeedOrder::class;
                  } elseif ($pr_infos->paymentFor == 7 && $pr_infos->companyId == 8) {
                      $orderModel = FeedOrder::class;
                  } elseif ($pr_infos->paymentFor == 2 && $pr_infos->companyId == 3) {
                      $orderModel = ChicksSales::class;
                  } else {
                      throw new \Exception('Unsupported paymentFor or companyId combination.');
                  }

                  $sales_orders = $orderModel::where('companyId', $pr_infos->companyId)
                      ->where('dealerId', $pr_infos->chartOfHeadId)
                      ->where('dueAmount', '>', 0)
                      ->where('status', 'approved')
                      ->where('paymentStatus', '!=', 'Paid')
                      ->orderBy('invoiceDate', 'asc')
                      ->get();

                  $totalAmount = $pr_infos->amount;
                  $lastTotal   = $totalAmount;

                  foreach ($sales_orders as $sales_order) {
                      if ($lastTotal <= 0) break;

                      $dueAmount   = $sales_order->dueAmount;
                      $totalAmount = $totalAmount - $dueAmount;

                      if ($totalAmount >= 0) {
                          $sales_order->update([
                              'dueAmount'     => 0,
                              'paymentStatus' => 'Paid'
                          ]);
                          $invoiceStatus    = 'Paid';
                          $invoiceNote      = 'Paid in full';
                          $paidAmount       = $dueAmount;
                          $invoicedueAmount = 0;
                          $lastTotal        = $totalAmount;
                      } else {
                          $sales_order->update([
                              'dueAmount'     => $dueAmount - $lastTotal,
                              'paymentStatus' => 'Partial'
                          ]);
                          $invoiceStatus    = 'Partial';
                          $invoiceNote      = 'Partially paid';
                          $paidAmount       = $lastTotal;
                          $invoicedueAmount = $dueAmount - $lastTotal;
                          $lastTotal        = -1;
                      }

                      $this->invoiceWisePayment->setPaymentInvoice(
                          saleInvoiceId: $pr_infos->id,
                          paymentReceiveId: $sales_order->id,
                          dueAmount:     $invoicedueAmount,
                          paidAmount:    $paidAmount,
                          paidDate:      $voucherDate,
                          note:          $invoiceNote,
                          status:        $invoiceStatus,
                          invoiceType:   $pr_infos->paymentFor
                      );
                  }
              }
          }

          // ===== Final Save =====
          $pr_infos->appBy = auth()->id();
          $pr_infos->save();

          DB::commit();
          return response()->json([
              'message' => 'Payment Receive Status changed successfully',
          ], 200);

      } catch (\Exception $e) {
          DB::rollBack();
          return \App\Support\ApiError::from($e, 'REQUEST_FAILED', 'The request could not be completed. If this keeps happening, contact support.', 500);
      }
  }


  public function autoGenerateNextVouNo()
  {
    try {
      $latestId = PaymentReceiveInfo::max('id');
      $nextId = $latestId ? $latestId + 1 : 1;
      $newVouNo = 'PRI' . date('y') . date('m') . str_pad($nextId, 4, '0', STR_PAD_LEFT);

      return response()->json(['voucherNo' => $newVouNo], 200);
    } catch (\Exception $e) {
      return response()->json(['message' => 'Failed to generate PRI ID: ' . $e->getMessage()], 500);
    }
  }


public function updateMultiStatus(Request $request)
{
    try {
        $targetStatus = (int) $request->status;

        // Block records that are already approved
        $alreadyApproved = PaymentReceiveInfo::whereIn('id', $request->ids)
            ->where(function ($q) {
                $q->where('status', 1);
            })
            ->pluck('id')
            ->toArray();

        if (!empty($alreadyApproved)) {
            return response()->json([
                'status'    => 'error',
                'message'   => 'One or more records are already approved — these cannot be updated.',
                'unchanged' => $alreadyApproved,
            ], 422);
        }

        DB::beginTransaction();

        $ids            = $request->ids;
        $invalidDateIds = [];
        $dateSet        = [];

        foreach ($ids as $id) {
            $pr_infos = PaymentReceiveInfo::with(
                'invoicePaymentReceivesList',
                'invoicePaymentReceivesList.saleInvoice'
            )->findOrFail($id);

            if (is_null($pr_infos->recDate)) {
                $invalidDateIds[] = $pr_infos->id;
                continue;
            }

            if ($targetStatus === 1) {
                $dateSet[$pr_infos->recDate] = true;
                if (count($dateSet) > 1) {
                    DB::rollBack();
                    return response()->json([
                        'status'            => 'error',
                        'message'           => 'Records with multiple different recDate values cannot be approved together.',
                        'conflicting_date'  => $pr_infos->recDate,
                        'invalid_dates'     => $invalidDateIds,
                    ], 422);
                }
            }

            $pr_infos->status = $targetStatus;

            if ($targetStatus === 1) {
                // ===== Voucher Info =====
                $voucherNo   = $pr_infos->voucherNo;
                $voucherType = 'PaymentReceive';
                $voucherDate = $pr_infos->recDate;
                $companyId   = $pr_infos->companyId;

                // ===== Ledger Heads =====
                $dealerHead  = null;
                $paymentHead = null;

                if ((int) $pr_infos->recType === 1) {
                    // Dealer (D), Bank/Cash (B)
                    $dealerHead = AccountLedgerName::where([
                        'partyId'   => $pr_infos->chartOfHeadId,
                        'partyType' => 'D',
                    ])->first();

                    $paymentHead = AccountLedgerName::where([
                        'partyId'   => $pr_infos->paymentType,
                        'partyType' => 'B',
                    ])->first();

                    if (!$dealerHead || !$paymentHead) {
                        throw new \Exception('Dealer/Payment ledger head not found.');
                    }

                    // ===== Ledger Entries (Credit / Debit) =====
                    $this->accountCredit->setCreditData(
                        chartOfHeadId: $dealerHead->id,
                        companyId:     $companyId,
                        voucherNo:     $voucherNo,
                        voucherType:   $voucherType,
                        voucherDate:   $voucherDate,
                        note:          'Payment Receive approved credit entry',
                        credit:        $pr_infos->amount,
                        trCategory:    $pr_infos->paymentFor
                    );

                    $this->accountDebit->setDebitData(
                        chartOfHeadId: $paymentHead->id,
                        companyId:     $companyId,
                        voucherNo:     $voucherNo,
                        voucherType:   $voucherType,
                        voucherDate:   $voucherDate,
                        note:          'Payment Receive approved debit entry',
                        debit:         $pr_infos->amount,
                        trCategory:    $pr_infos->paymentFor
                    );

                    // ===== Ledger Balance Update =====
                    if ((int) $pr_infos->paymentFor === 2) {
                        $dealerHead->decrement('chicksCurrentBalance', $pr_infos->amount);
                        $paymentHead->increment('current_balance', $pr_infos->amount);
                    } else {
                        $dealerHead->decrement('current_balance', $pr_infos->amount);
                        $paymentHead->increment('current_balance', $pr_infos->amount);
                    }
                }

                // ===== Invoice Payment Allocation =====
                if ((int) $pr_infos->paymentFor !== 14) {
                    if ($pr_infos->invoicePaymentReceivesList && count($pr_infos->invoicePaymentReceivesList) > 0) {
                        foreach ($pr_infos->invoicePaymentReceivesList as $invoicePaymentReceive) {
                            $saleInvoice   = $invoicePaymentReceive->saleInvoice;
                            $newDueAmount  = ($saleInvoice->dueAmount ?? 0) - ($invoicePaymentReceive->paidAmount ?? 0);
                            $paymentStatus = $newDueAmount <= 0 ? 'Paid' : 'Partial';

                            $saleInvoice->update([
                                'dueAmount'     => max(0, $newDueAmount),
                                'paymentStatus' => $paymentStatus,
                            ]);
                        }
                    } else {
                        if ((int) $pr_infos->paymentFor === 5) {
                            $orderModel = SalesOrder::class;
                        } elseif ((int) $pr_infos->paymentFor === 1 && (int) $pr_infos->companyId === 2) {
                            $orderModel = FeedOrder::class;
                        } elseif ((int) $pr_infos->paymentFor === 7 && (int) $pr_infos->companyId === 8) {
                            $orderModel = FeedOrder::class;
                        } elseif ((int) $pr_infos->paymentFor === 2 && (int) $pr_infos->companyId === 3) {
                            $orderModel = ChicksSales::class;
                        } else {
                            throw new \Exception('Unsupported paymentFor or companyId combination.');
                        }

                        $sales_orders = $orderModel::where('companyId', $pr_infos->companyId)
                            ->where('dealerId', $pr_infos->chartOfHeadId)
                            ->where('dueAmount', '>', 0)
                            ->where('status', 'approved')
                            ->where('paymentStatus', '!=', 'Paid')
                            ->orderBy('invoiceDate', 'asc')
                            ->get();

                        $lastTotal = (float) $pr_infos->amount;

                        foreach ($sales_orders as $sales_order) {
                            if ($lastTotal <= 0) break;

                            $dueAmount   = (float) $sales_order->dueAmount;
                            $remaining   = $lastTotal - $dueAmount;

                            if ($remaining >= 0) {
                                $sales_order->update([
                                    'dueAmount'     => 0,
                                    'paymentStatus' => 'Paid',
                                ]);

                                $invoiceStatus    = 'Paid';
                                $invoiceNote      = 'Paid in full';
                                $paidAmount       = $dueAmount;
                                $invoicedueAmount = 0;
                                $lastTotal        = $remaining;
                            } else {
                                $sales_order->update([
                                    'dueAmount'     => $dueAmount - $lastTotal,
                                    'paymentStatus' => 'Partial',
                                ]);

                                $invoiceStatus    = 'Partial';
                                $invoiceNote      = 'Partially paid';
                                $paidAmount       = $lastTotal;
                                $invoicedueAmount = $dueAmount - $lastTotal;
                                $lastTotal        = 0;
                            }

                            $this->invoiceWisePayment->setPaymentInvoice(
                                saleInvoiceId:    $sales_order->id,
                                paymentReceiveId: $pr_infos->id,
                                dueAmount:        $invoicedueAmount,
                                paidAmount:       $paidAmount,
                                paidDate:         $voucherDate,
                                note:             $invoiceNote,
                                status:           $invoiceStatus,
                                invoiceType:      $pr_infos->paymentFor
                            );
                        }
                    }
                }
            }

            $pr_infos->appBy = auth()->id();
            $pr_infos->save();
        }

        DB::commit();

        // Clear cache if available
        if (property_exists($this, 'cacheService') && $this->cacheService) {
            try { $this->cacheService->clearAllCache(); } catch (\Throwable $e) { /* ignore */ }
        }

        return response()->json([
            'status'        => 'success',
            'message'       => 'Total ' . count($ids) . ' record(s) status updated successfully.',
            'invalid_dates' => $invalidDateIds,
        ], 200);

    } catch (\Exception $e) {
        DB::rollBack();
        return response()->json([
            'status'  => 'error',
            'message' => 'An error occurred while updating statuses.',
            'error'   => $e->getMessage(),
        ], 500);
    }
}

//
public function getLast10ByForAndHead(Request $request)
{
    $paymentFor    = $request->query('paymentFor');
    $chartOfHeadId = $request->query('chartOfHeadId');
    $companyId     = $request->query('companyId'); // optional

    if (!$paymentFor || !$chartOfHeadId) {
        return response()->json([
            'message' => 'paymentFor and chartOfHeadId are required'
        ], 422);
    }

    $q = DB::table('view_payment_receive_infos')
        ->whereNull('deleted_at')
        ->where('paymentFor', (int)$paymentFor)
        ->where('chartOfHeadId', (int)$chartOfHeadId)
          //  only pending + approved
        ->whereIn('status', [0, 1]);

    if ($companyId) {
        $q->where('companyId', (int)$companyId);
    }

    $rows = $q->select([
            'id',
            'voucherNo',
            'recDate',
            'amount',
            'paymentMode',
            'paymentType',

            'bankname',
            'shortname',

            'checkNo',
            'checkDate',
            'trxId',
            'ref',
            'status',
            'chartOfHeadId',
            'chartofheadname',
            'paymentFor',
            'paymentforname',
            'createdbyname',
            'appbyname',
            'created_at',
        ])
        ->orderBy('recDate', 'desc')
        ->orderBy('id', 'desc')
        ->limit(10)
        ->get();

    return response()->json(['data' => $rows], 200);
}



}
