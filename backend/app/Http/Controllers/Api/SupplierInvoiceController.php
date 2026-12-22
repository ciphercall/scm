<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\CreateInvoiceFromGrnRequest;
use App\Http\Requests\RecordPaymentRequest;
use App\Models\SupplierInvoice;
use App\Http\Resources\SupplierInvoiceResource;
use App\Models\GoodsReceiveNote;
use App\Services\SupplierInvoiceService;
use App\Services\ThreeWayMatchService;
use App\Services\AddSmsService;
use App\Services\SalesPurchaseInvoiceSyncService;
use App\Http\Requests\StoreInvoiceRequest;
use App\Http\Requests\UpdateInvoiceRequest;
use App\Models\QcInspection;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use RuntimeException;
use Throwable;


class SupplierInvoiceController extends Controller
{
    use \App\Traits\SectorFilter;

    private const INVOICE_COLUMNS = [
        'id', 'invoiceNo', 'vendorInvoiceNo', 'vendorId', 'companyId', 'poId', 'grnId',
        'invoiceDate', 'dueDate', 'receivedDate', 'subtotal', 'taxRate', 'taxAmount', 'vatAmount',
        'aitAmount','discountAmount', 'roundAmount', 'freightCharges', 'otherCharges',
        'deliveryExpense', 'additionalExpense', 'additionalExpenseReason',
        'poDiscountPercent', 'poDiscountAmount', 'unloadBill', 'grandTotal',
        'currency', 'exchangeRate', 'paidAmount', 'balanceAmount', 'advanceAdjusted',
        'creditNoteAdjusted', 'debitNoteAmount', 'status', 'paymentType', 'paymentStatus', 'accountHead', 'paymentHead', 'isPoMatched', 'isGrnMatched',
        'isQtyMatched', 'isPriceMatched', 'matchDiscrepancies', 'note', 'isPosted',
        'sales_transaction_id', 'sales_synced_at',
        'verifiedAt', 'approvedAt', 'postedAt', 'createdBy', 'updatedBy', 'submittedBy', 'verifiedBy', 'approvedBy',
        'created_at', 'updated_at',
    ];

    private const COMPACT_RELATIONS = [
        'vendor:id,display_name,legal_name,vendor_code,phone,email,sales_ledger_id,sales_synced_at',
        'company:id,nameEn,nameBn',
        'purchaseOrder:id,poNo,status,grandTotal,sectorId',
        'creator:id,name,username',
        'updater:id,name,username',
        'submitter:id,name,username',
        'verifier:id,name,username',
        'verifiedByUser:id,name,username',
        'approver:id,name,username',
    ];

    private const DETAIL_RELATIONS = [
        'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
        'vendor:id,display_name,legal_name,vendor_code,phone,email',
        'company:id,nameEn,nameBn',
        'purchaseOrder:id,poNo,status,grandTotal,sectorId',
        'payableSchedule',
        'creator:id,name,username',
        'updater:id,name,username',
        'submitter:id,name,username',
        'verifier:id,name,username',
        'verifiedByUser:id,name,username',
        'approver:id,name,username',
    ];

    public function __construct(
        private SupplierInvoiceService $invoiceService,
        private ThreeWayMatchService $threeWayMatchService,
        private AddSmsService $sendOrderConfirmationSms,
        private SalesPurchaseInvoiceSyncService $purchaseInvoiceSync,
    ) {}

    /**
     * Eager-load a GRN with its QC reference and sector name.
     */
    private static function grnWithQc(): \Closure
    {
        return function ($query) {
            $query->select('id', 'grnNo', 'status', 'grnDate', 'totalReceivedQty', 'sectorId');
            $query->selectSub(
                QcInspection::query()
                    ->select('inspectionNo')
                    ->where(function ($builder) {
                        $builder->whereColumn('grnId', 'goods_receive_notes.id')
                            ->orWhereColumn('poId', 'goods_receive_notes.poId');
                    })
                    ->orderByRaw('CASE WHEN "grnId" = goods_receive_notes.id THEN 0 ELSE 1 END')
                    ->latest('id')
                    ->limit(1),
                'qcReference'
            );

            // NOTE: there used to be a second selectSub here pulling
            // "challanQty" from qc_inspections as "qcChallanQty" — removed.
            // qc_inspections.challanQty is not a real column (Postgres:
            // "column challanQty does not exist... perhaps you meant
            // challanNo"); reading it via Eloquent's magic attribute access
            // silently returned null everywhere else in the app, which is
            // why every inspection payload showed challanQty: null, but a
            // raw SQL subquery actually validates the column and crashes.
            // Challan qty is a per-chunk value (qc_chunk_logs.challanQty)
            // and has no single PO- or inspection-level equivalent to
            // select here — consumers should read it off the specific
            // chunk (chunk.qcChunkLog.challanQty), not off the GRN/PO.

            $query->with('sector:id,name');
        };
    }

    /**
     * Eager-load a PO with its sector object.
     */
    private static function purchaseOrderWithSector(): \Closure
    {
        return fn ($query) => $query->select('id', 'poNo', 'status', 'grandTotal', 'sectorId')
            ->with('sector:id,name');
    }

    private function compactInvoiceResponse(SupplierInvoice $invoice): SupplierInvoiceResource
    {
        $invoice->unsetRelation('items');

        return new SupplierInvoiceResource(
            $invoice->load(array_merge(self::COMPACT_RELATIONS, [
                'grn' => self::grnWithQc(),
                'purchaseOrder' => self::purchaseOrderWithSector(),
            ]))->loadCount(['items'])
        );
    }

    public function index(Request $request)
    {
        $query = SupplierInvoice::query()
            ->select(self::INVOICE_COLUMNS)
            ->with(array_merge(self::COMPACT_RELATIONS, [
                'grn' => self::grnWithQc(),
                'purchaseOrder' => self::purchaseOrderWithSector(),
            ]))
            ->with([
                'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
            ])
            ->withCount(['items']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        if ($request->filled('vendorId')) {
            $query->where('vendorId', $request->input('vendorId'));
        }

        if ($request->filled('companyId')) {
            $query->where('companyId', $request->input('companyId'));
        }

        if ($request->filled('poId')) {
            $query->where('poId', $request->input('poId'));
        }

        if ($request->filled('grnId')) {
            $query->where('grnId', $request->input('grnId'));
        }

        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));

            $query->where(function ($builder) use ($search) {
                $builder->where('invoiceNo', 'ilike', "%{$search}%")
                    ->orWhere('vendorInvoiceNo', 'ilike', "%{$search}%")
                    ->orWhereHas('vendor', function ($vendorQuery) use ($search) {
                        $vendorQuery->where('display_name', 'ilike', "%{$search}%")
                            ->orWhere('legal_name', 'ilike', "%{$search}%")
                            ->orWhere('vendor_code', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('purchaseOrder', fn ($poQuery) => $poQuery->where('poNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('grn', fn ($grnQuery) => $grnQuery->where('grnNo', 'ilike', "%{$search}%"));
            });
        }

        // Stage A: invoice effective sector = GRN sector OR PO sector
        $managed = $this->resolveManagedSectorIds();
        if ($managed !== null) {
            if (empty($managed)) {
                $query->whereRaw('1 = 0');
            } else {
                $query->where(function ($q) use ($managed) {
                    $q->whereHas('grn', fn ($gq) => $gq->whereIn('sectorId', $managed))
                        ->orWhereHas('purchaseOrder', fn ($pq) => $pq->whereIn('sectorId', $managed));
                });
            }
        }

        if ($request->filled('sectorId')) {
            $selected = (int) $request->input('sectorId');
            if ($managed === null || in_array($selected, $managed, true)) {
                $query->where(function ($q) use ($selected) {
                    $q->whereHas('grn', fn ($gq) => $gq->where('sectorId', $selected))
                        ->orWhereHas('purchaseOrder', fn ($pq) => $pq->where('sectorId', $selected));
                });
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        $this->applyDateRangeFilter($request, $query, 'invoiceDate');
        $this->applyProductHierarchyFilter($request, $query, 'items.product');

        return SupplierInvoiceResource::collection(
            $query->latest()->paginate($this->resolvePaginationLimit($request, 100, 100))
        );
    }

    public function store(StoreInvoiceRequest $request)
    {
        try {
            $invoice = $this->invoiceService->create(
                array_merge($request->validated(), [
                    'createdBy' => auth()->id(),
                ])
            );

            $this->notifyVendorInvoiceCreated($invoice);

            return response()->json([
                'success' => true,
                'message' => 'Invoice created successfully',
                'data' => new SupplierInvoiceResource($invoice->load(array_merge(self::COMPACT_RELATIONS, [
                    'grn' => self::grnWithQc(),
                    'purchaseOrder' => self::purchaseOrderWithSector(),
                ]))->loadCount(['items'])),
            ], 201);

        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23502') {
                return response()->json([
                    'success' => false,
                    'message' => 'Missing required field: invoiceNo',
                    'error' => $e->getMessage()
                ], 500);
            }

            throw $e;
        }
    }

    public function createFromGrn(CreateInvoiceFromGrnRequest $request)
    {
        $parent = GoodsReceiveNote::findOrFail($request->parentGrnId);

        $invoice = $this->invoiceService->createFromGrns(
            $parent,
            $request->input('chunkGrnIds', []),
            array_merge($request->validated(), [
                'createdBy' => auth()->id()
            ])
        );

        $this->notifyVendorInvoiceCreated($invoice);

        return $this->compactInvoiceResponse($invoice)
            ->response()
            ->setStatusCode(201);
    }

    public function show(SupplierInvoice $supplierInvoice)
    {
        $snapshot = DB::table('view_scm_supplier_invoice_snapshot')
            ->where('invoiceId', $supplierInvoice->id)
            ->first();

        if (!$snapshot) {
            return new SupplierInvoiceResource(
                $supplierInvoice->load(array_merge(self::DETAIL_RELATIONS, [
                    'grn' => self::grnWithQc(),
                    'purchaseOrder' => self::purchaseOrderWithSector(),
                ]))->loadCount(['items'])
            );
        }

        $supplierInvoice->load([
            'items',
            'vendor:id,display_name,legal_name,vendor_code,phone,email',
            'company:id,nameEn,nameBn',
            'grn' => self::grnWithQc(),
            'purchaseOrder' => self::purchaseOrderWithSector(),
        ]);

        // The snapshot view is convenient for joined reference data (PO/GRN
        // numbers, sector, etc.) but it's a separate SQL artifact from the
        // model — it can silently drift out of sync whenever a field changes
        // without the view being refreshed (or if its own SQL simply
        // re-derives the value from the GRN/PO instead of the invoice's own
        // column). subtotal/discountAmount/taxAmount/grandTotal/
        // balanceAmount are recalculated here and read straight off the
        // freshly-saved model instead of the snapshot; companyId/vendorId/
        // vendorName are the same story — the view was found to reset these
        // back to the GRN's vendor/company after a user explicitly changed
        // them on the invoice — so they're also read off the model here, so
        // this endpoint can never disagree with what was actually saved.
        $supplierInvoice->calculateTotals();
        $supplierInvoice->refresh();

        $items = \App\Http\Resources\SupplierInvoiceItemResource::collection(
            $supplierInvoice->items()->with('product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId')->get()
        )->resolve();

        return response()->json([
            'id' => (int) $snapshot->invoiceId,
            'invoiceNo' => $snapshot->invoiceNo,
            'vendorInvoiceNo' => $snapshot->vendorInvoiceNo,
            'vendorId' => $supplierInvoice->vendorId !== null ? (int) $supplierInvoice->vendorId : null,
            'vendorName' => $supplierInvoice->vendor?->display_name ?? $supplierInvoice->vendor?->legal_name ?? $snapshot->vendorName,
            'companyId' => $supplierInvoice->companyId !== null ? (int) $supplierInvoice->companyId : null,
            'companyName' => $supplierInvoice->company?->nameEn,
            'poId' => $snapshot->poId !== null ? (int) $snapshot->poId : null,
            'poRef' => $snapshot->poNo,
            'qcRef' => $snapshot->grnQcReference ?? $supplierInvoice->grn?->qcReference ?? null,
            'qcChallanQty' => $supplierInvoice->grn?->qcChallanQty !== null
                ? (float) $supplierInvoice->grn->qcChallanQty
                : null,
            'grnId' => $snapshot->grnId !== null ? (int) $snapshot->grnId : null,
            'grnRef' => $snapshot->grnNo,
            'sectorId' => data_get($snapshot, 'grnSectorId')
                ?? data_get($snapshot, 'poSectorId')
                ?? $supplierInvoice->grn?->sectorId
                ?? $supplierInvoice->purchaseOrder?->sectorId
                ?? null,
            'sectorRef' => $snapshot->grnSectorName ?? $supplierInvoice->grn?->sector?->name ?? $supplierInvoice->purchaseOrder?->sector?->name ?? null,
            'invoiceDate' => $this->formatDate($snapshot->invoiceDate ?? null),
            'dueDate' => $this->formatDate($snapshot->dueDate ?? null),
            'receivedDate' => $this->formatDate($snapshot->receivedDate ?? null),
            'subtotal' => (float) $supplierInvoice->subtotal,
            'taxRate' => $supplierInvoice->taxRate !== null ? (float) $supplierInvoice->taxRate : null,
            'taxAmount' => (float) $supplierInvoice->taxAmount,
            'vatAmount' => (float) $supplierInvoice->vatAmount,
            'aitAmount' => (float) $supplierInvoice->aitAmount,
            'discountAmount' => (float) $supplierInvoice->discountAmount,
            'roundAmount' => $supplierInvoice->roundAmount !== null ? (float) $supplierInvoice->roundAmount : null,
            'freightCharges' => (float) $supplierInvoice->freightCharges,
            'otherCharges' => (float) $supplierInvoice->otherCharges,
            'deliveryExpense' => (float) $supplierInvoice->deliveryExpense,
            'additionalExpense' => (float) $supplierInvoice->additionalExpense,
            'additionalExpenseReason' => $supplierInvoice->additionalExpenseReason,
            'poDiscountPercent' => (float) $supplierInvoice->poDiscountPercent,
            'poDiscountAmount' => (float) $supplierInvoice->poDiscountAmount,
            'unloadBill' => (float) $supplierInvoice->unloadBill,
            'grandTotal' => (float) $supplierInvoice->grandTotal,
            'paidAmount' => (float) $supplierInvoice->paidAmount,
            'balanceAmount' => (float) $supplierInvoice->balanceAmount,
            'currency' => $snapshot->currency,
            'exchangeRate' => (float) $snapshot->exchangeRate,
            'status' => $snapshot->status,
            'paymentType' => $snapshot->paymentType ?? null,
            'paymentStatus' => $snapshot->paymentStatus ?? 'due',
            'accountHead' => $snapshot->accountHead ?? null,
            'paymentHead' => $snapshot->paymentHead ?? null,
            'salesTransactionId' => $snapshot->sales_transaction_id !== null ? (int) $snapshot->sales_transaction_id : null,
            'salesSyncedAt' => $this->formatDateTime($snapshot->sales_synced_at ?? null),
            'isPoMatched' => (bool) $snapshot->isPoMatched,
            'isGrnMatched' => (bool) $snapshot->isGrnMatched,
            'isQtyMatched' => (bool) $snapshot->isQtyMatched,
            'isPriceMatched' => (bool) $snapshot->isPriceMatched,
            'matchDiscrepancies' => $snapshot->matchDiscrepancies,
            'itemsCount' => count($items),
            'relatedCounts' => [
                'items' => count($items),
            ],
            'schedule' => $this->serializeScheduleSnapshot($snapshot),
            'items' => $items,
        ]);
    }
  
    public function update(UpdateInvoiceRequest $request, SupplierInvoice $supplierInvoice)
    {
        if (
            $supplierInvoice->status === 'verified'
            && ! $this->canUpdateVerified($request->user())
        ) {
            return response()->json([
                'status'  => 'error',
                'message' => 'You do not have permission to update a verified invoice.',
            ], 403);
        }

        try {
            $invoice = $this->invoiceService->update($supplierInvoice, $request->validated());

            return response()->json([
                'success' => true,
                'message' => 'Invoice updated successfully',
                'data'    => $this->compactInvoiceResponse($invoice),
            ], 200);
        } catch (\RuntimeException $e) {
            return response()->json(['status' => 'error', 'message' => $e->getMessage()], 422);
        } catch (\Throwable $e) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Database operation failed: ' . $e->getMessage(),
            ], 500);
        }
    }

 private function canUpdateVerified($user): bool
{
    if (! $user) {
        return false;
    }

    if ((bool) ($user->isSuperAdmin ?? false)) {
        return true;
    }

    return in_array('supplier_invoice.approve', $user->rolePermissionNames(), true);
}

private function isSuperAdmin($user): bool
{
    // TODO: replace with your app's real superadmin check
    return method_exists($user, 'hasRole') && $user->hasRole('Super Admin');
}
    /* ================= ACTIONS ================= */

    public function verify(SupplierInvoice $supplierInvoice)
    {
        try {
            $invoice = $this->invoiceService->verify($supplierInvoice, auth()->id() ?? 1);
            return $this->compactInvoiceResponse($invoice);
        } catch (RuntimeException|ValidationException $e) {
            return $this->workflowError($e);
        }
    }

    public function cancel(SupplierInvoice $supplierInvoice)
    {
        try {
            $invoice = $this->invoiceService->cancel($supplierInvoice, auth()->id() ?? 1);
            return $this->compactInvoiceResponse($invoice);
        } catch (RuntimeException|ValidationException $e) {
            return $this->workflowError($e);
        }
    }

    public function destroy(SupplierInvoice $supplierInvoice)
    {
        try {
            $this->invoiceService->delete($supplierInvoice);

            return response()->json([
                'success' => true,
                'message' => 'Invoice deleted successfully',
            ]);
        } catch (RuntimeException $e) {
            return $this->workflowError($e);
        } catch (\Illuminate\Database\QueryException $e) {
            return response()->json([
                'success' => false,
                'message' => 'This invoice is referenced elsewhere and could not be deleted.',
                'error' => $e->getMessage(),
            ], 409);
        }
    }

    public function performThreeWayMatch(SupplierInvoice $supplierInvoice)
    {
        $match = $this->threeWayMatchService->performMatch($supplierInvoice);
        return response()->json([
            'status' => $match->status === 'matched' ? 'matched' : 'mismatch',
            'matchedAt' => optional($match->matchedAt)->toISOString(),
            'qtyMatched' => (bool) $match->qtyMatched,
            'priceMatched' => (bool) $match->priceMatched,
            'totalMatched' => (bool) $match->totalMatched,
            'discrepancies' => $match->discrepancies,
        ]);
    }

    private function approveWithSalesLedger(SupplierInvoice $supplierInvoice, int $userId): array
    {
        return DB::transaction(function () use ($supplierInvoice, $userId) {
            $locked = SupplierInvoice::query()->lockForUpdate()->findOrFail($supplierInvoice->id);
            $invoice = $this->invoiceService->approve($locked, $userId);
            $sync = $this->purchaseInvoiceSync->syncOnApprove($invoice);
            if (($sync['ok'] ?? false) !== true || ($sync['skipped'] ?? false)
                || (int) ($sync['transaction_id'] ?? 0) <= 0) {
                $message = $sync['message'] ?? 'Sales Ledger posting was not confirmed.';
                $status = $sync['status'] ?? null;
                throw ValidationException::withMessages([
                    'sales_ledger' => ['Invoice ' . $invoice->invoiceNo . ': '
                        . ($status ? "HTTP {$status}: " : '') . $message],
                ]);
            }
            return ['invoice' => $invoice->refresh(), 'sales_sync' => $sync];
        });
    }

    public function approve(SupplierInvoice $supplierInvoice)
    {
        try {
            $result = $this->approveWithSalesLedger($supplierInvoice, auth()->id() ?? 1);
            return $this->compactInvoiceResponse($result['invoice'])
                ->additional(['sales_sync' => $result['sales_sync']]);
        } catch (RuntimeException|ValidationException $e) {
            if ($this->isLedgerSyncFailure($e)) {
                $this->notifyLedgerSyncFailed($supplierInvoice, $this->ledgerSyncFailureMessage($e));
            }
            return $this->workflowError($e);
        }
    }

    /**
     * PCNS: the Sales ledger posting failure rolled the approval back, so the
     * event is emitted after the transaction unwound (its own short transaction).
     */
    private function notifyLedgerSyncFailed(SupplierInvoice $invoice, ?string $reason): void
    {
        $eventKey = \App\Pcns\Events::key('supplier_invoice.ledger_sync_failed');
        if (! \App\Pcns\Outbox::enabled($eventKey)) {
            return;
        }
        DB::transaction(function () use ($invoice, $eventKey, $reason) {
            $record = \App\Pcns\Events::supplierInvoice($invoice->id);
            if ($record) {
                \App\Pcns\Outbox::emit($eventKey, $record, [
                    'dedupe_suffix' => 'ledger_sync_failed:'.now()->toDateString(),
                    'reason' => $reason,
                ]);
            }
        });
    }

    private function isLedgerSyncFailure(Throwable $e): bool
    {
        return $e instanceof ValidationException && isset($e->errors()['sales_ledger']);
    }

    private function ledgerSyncFailureMessage(Throwable $e): ?string
    {
        if ($e instanceof ValidationException) {
            return collect($e->errors())->flatten()->first();
        }

        return $e->getMessage();
    }

/* ================= BULK ACTIONS ================= */

public function bulkVerify(Request $request)
{
    return $this->runBulkTransition($request, 'verify');
}

public function bulkApprove(Request $request)
{
    return $this->runBulkTransition($request, 'approve');
}

private function runBulkTransition(Request $request, string $action): JsonResponse
{
    $validated = $request->validate([
        'ids'   => ['required', 'array', 'min:1', 'max:50'],
        'ids.*' => ['integer', 'distinct'],
    ]);

    $userId = auth()->id() ?? 1;

    // Same sector scoping as index(), so bulk actions can't touch
    // invoices the user can't even see in the list.
    $query = SupplierInvoice::query()->whereIn('id', $validated['ids']);
    $managed = $this->resolveManagedSectorIds();
    if ($managed !== null) {
        if (empty($managed)) {
            $query->whereRaw('1 = 0');
        } else {
            $query->where(function ($q) use ($managed) {
                $q->whereHas('grn', fn ($gq) => $gq->whereIn('sectorId', $managed))
                    ->orWhereHas('purchaseOrder', fn ($pq) => $pq->whereIn('sectorId', $managed));
            });
        }
    }
    $invoices = $query->get()->keyBy('id');

    $succeeded = [];
    $failed = [];

    foreach ($validated['ids'] as $id) {
        $invoice = $invoices->get($id);

        if (!$invoice) {
            $failed[] = [
                'id' => $id,
                'invoiceNo' => null,
                'message' => 'Invoice not found or outside your sector access.',
            ];
            continue;
        }

        try {
            if ($action === 'approve') {
                $approval = $this->approveWithSalesLedger($invoice, $userId);
                $result = $approval['invoice'];
            } else {
                $result = DB::transaction(fn () => $this->invoiceService->verify($invoice, $userId));
            }
            $row = ['id' => $result->id, 'invoiceNo' => $result->invoiceNo, 'status' => $result->status];
            if ($action === 'approve') {
                $row['sales_sync'] = $approval['sales_sync'];
            }

            $succeeded[] = $row;
        } catch (RuntimeException|ValidationException $e) {
            if ($action === 'approve' && $this->isLedgerSyncFailure($e)) {
                $this->notifyLedgerSyncFailed($invoice, $this->ledgerSyncFailureMessage($e));
            }
            $failed[] = [
                'id' => $invoice->id,
                'invoiceNo' => $invoice->invoiceNo,
                'message' => $e instanceof ValidationException
                    ? collect($e->errors())->flatten()->first()
                    : $e->getMessage(),
            ];
        } catch (Throwable $e) {
            Log::error("Bulk {$action} failed", ['invoiceId' => $invoice->id, 'error' => $e->getMessage()]);
            $failed[] = [
                'id' => $invoice->id,
                'invoiceNo' => $invoice->invoiceNo,
                'message' => 'Unexpected error while processing this invoice.',
            ];
        }
    }

    return response()->json([
        'success'   => count($failed) === 0,
        'message'   => sprintf('%d succeeded, %d failed.', count($succeeded), count($failed)),
        'succeeded' => $succeeded,
        'failed'    => $failed,
    ]);
}


    public function scheduleForPayment(SupplierInvoice $supplierInvoice)
    {
        try {
            $invoice = $this->invoiceService->scheduleForPayment($supplierInvoice);
            return $this->compactInvoiceResponse($invoice);
        } catch (RuntimeException|ValidationException $e) {
            return $this->workflowError($e);
        }
    }

    public function recordPayment(RecordPaymentRequest $request, SupplierInvoice $supplierInvoice)
    {
        try {
            $invoice = $this->invoiceService->recordPayment($supplierInvoice, $request->validated(), auth()->id());
            return $this->compactInvoiceResponse($invoice);
        } catch (RuntimeException|ValidationException $e) {
            return $this->workflowError($e);
        }
    }

    public function postToAccounting(SupplierInvoice $supplierInvoice)
    {
        try {
            $invoice = $this->invoiceService->postToAccounting($supplierInvoice, auth()->id() ?? 1);
            return $this->compactInvoiceResponse($invoice);
        } catch (RuntimeException|ValidationException $e) {
            return $this->workflowError($e);
        }
    }

    /* ================= REPORTS ================= */

    public function dueInvoices(Request $request)
    {
        return SupplierInvoiceResource::collection(
            SupplierInvoice::query()
                ->select(self::INVOICE_COLUMNS)
                ->with(array_merge(self::COMPACT_RELATIONS, [
                    'grn' => self::grnWithQc(),
                    'purchaseOrder' => self::purchaseOrderWithSector(),
                ]))
                ->withCount(['items'])
                ->whereDate('dueDate', '>=', now())
                ->latest('dueDate')
                ->paginate($this->resolvePaginationLimit($request, 100, 100))
        );
    }

    public function overdueInvoices(Request $request)
    {
        return SupplierInvoiceResource::collection(
            SupplierInvoice::query()
                ->select(self::INVOICE_COLUMNS)
                ->with(array_merge(self::COMPACT_RELATIONS, [
                    'grn' => self::grnWithQc(),
                    'purchaseOrder' => self::purchaseOrderWithSector(),
                ]))
                ->withCount(['items'])
                ->whereDate('dueDate', '<', now())
                ->where('balanceAmount', '>', 0)
                ->latest('dueDate')
                ->paginate($this->resolvePaginationLimit($request, 100, 100))
        );
    }

    public function agingReport(Request $request)
    {
        return [
            '0-30' => SupplierInvoice::whereBetween('dueDate', [now()->subDays(30), now()])->sum('balanceAmount'),
            '31-60' => SupplierInvoice::whereBetween('dueDate', [now()->subDays(60), now()->subDays(31)])->sum('balanceAmount'),
            '60+' => SupplierInvoice::where('dueDate', '<', now()->subDays(60))->sum('balanceAmount'),
        ];
    }

    public function print(SupplierInvoice $supplierInvoice)
    {
        return view('print.invoice', compact('supplierInvoice'));
    }

    private function notifyVendorInvoiceCreated(SupplierInvoice $invoice): void
    {
        $invoice->loadMissing('vendor');
        $vendor = $invoice->vendor;

        if (!$vendor?->phone) {
            return;
        }

        $message = sprintf(
            'Dear %s, invoice %s for %s %s has been raised. Due date: %s.',
            $vendor->display_name ?? $vendor->legal_name ?? 'Vendor',
            $invoice->invoiceNo,
            $invoice->currency,
            number_format((float) $invoice->grandTotal, 2),
            $invoice->dueDate ? Carbon::parse($invoice->dueDate)->format('d M Y') : 'N/A'
        );

        try {
            $this->sendOrderConfirmationSms->sendCustomSms($vendor->phone, $message);
        } catch (Throwable $e) {
            // Never let an SMS failure break invoice creation.
            Log::warning('Supplier invoice SMS failed: ' . $e->getMessage(), [
                'invoiceId' => $invoice->id,
                'vendorId' => $vendor->id,
            ]);
        }
    }

    private function workflowError(Throwable $e): JsonResponse
    {
        return response()->json([
            'status' => 'error',
            'message' => $e instanceof ValidationException
                ? collect($e->errors())->flatten()->first()
                : $e->getMessage(),
            'errors' => $e instanceof ValidationException ? $e->errors() : null,
            'code' => 422,
        ], 422);
    }

    private function serializeScheduleSnapshot(object $snapshot): ?array
    {
        if (!$snapshot->scheduleId) {
            return null;
        }

        return [
            'id' => (int) $snapshot->scheduleId,
            'invoiceId' => (int) $snapshot->invoiceId,
            'companyId' => $snapshot->companyId !== null ? (int) $snapshot->companyId : null,
            'vendorId' => $snapshot->vendorId !== null ? (int) $snapshot->vendorId : null,
            'baseDate' => $this->formatDate($snapshot->baseDate ?? null),
            'calculatedDueDate' => $this->formatDate($snapshot->calculatedDueDate ?? null),
            'plannedPaymentDate' => $this->formatDate($snapshot->plannedPaymentDate ?? null),
            'termDays' => (int) ($snapshot->termDays ?? 0),
            'extraDays' => (int) ($snapshot->extraDays ?? 0),
            'status' => $snapshot->scheduleStatus,
            'calculatedAt' => $this->formatDateTime($snapshot->scheduleCalculatedAt ?? null),
            'calculationMeta' => [
                'ruleCode' => $snapshot->scheduleRuleCode ?? '',
                'baseType' => $snapshot->scheduleBaseType ?? 'invoice_date',
            ],
            'remarks' => $snapshot->scheduleRemarks,
        ];
    }

    private function formatDate(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return Carbon::parse($value)->format('Y-m-d');
    }

    private function formatDateTime(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return Carbon::parse($value)->format('Y-m-d H:i:s');
    }

    
}