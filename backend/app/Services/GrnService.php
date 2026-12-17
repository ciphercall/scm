<?php

namespace App\Services;

use App\Models\{
    GoodsReceiveNote,
    GrnItem,
    PurchaseOrder,
    QcChunkLog,
    QcFailedItem,
    QcInspection,
    Stock,
    StockLedger,
};
use Illuminate\Support\Collection;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use App\Traits\SendsSMS;

class GrnService
{
    use SendsSMS;

    public function __construct(
        private StockService $stockService,
        private PurchaseOrderService $purchaseOrderService,
        private WarrantyService $warrantyService,
        private QcService $qcService,
    ) {
    }

    /**
     * Send a "goods received" SMS to the GRN's vendor. Triggered manually from
     * the GRN details page. Allowed once the GRN (or, for a parent GRN, at
     * least one of its chunks) is completed.
     *
     * Testing: SMS_DEMO_MODE=true logs instead of sending;
     * SMS_TEST_NUMBER redirects the real SMS to your own number.
     */
    public function sendCompletionSmsToVendor(GoodsReceiveNote $grn): array
    {
        $grn->loadMissing([
            'chunks:id,parentGrnId,status,totalAcceptedQty',
            'vendor:id,display_name,legal_name,vendor_code,phone',
            'company:id,nameEn',
            'purchaseOrder:id,poNo',
        ]);

        $completedChunks = $grn->chunks->where('status', 'completed');

        if ($grn->status !== 'completed' && $completedChunks->isEmpty()) {
            throw ValidationException::withMessages([
                'status' => ['An SMS can only be sent for a completed GRN.'],
            ]);
        }

        $number = $this->normalizeBdMobile($grn->vendor?->phone);
        if (! $number) {
            throw ValidationException::withMessages([
                'vendor' => ['This vendor has no valid mobile number (expected format 01XXXXXXXXX).'],
            ]);
        }

        $acceptedQty = $grn->chunks->isNotEmpty()
            ? (float) $completedChunks->sum('totalAcceptedQty')
            : (float) $grn->totalAcceptedQty;

        $message = $this->buildGrnCompletedSmsText($grn, $acceptedQty);

        if (config('services.sms.demo_mode')) {
            Log::info('[SMS DEMO] GRN completion SMS (not sent)', [
                'grnId' => $grn->id, 'vendorNumber' => $number, 'message' => $message,
            ]);

            return ['number' => $number, 'message' => $message, 'gateway' => 'demo-mode: not sent', 'demo' => true];
        }

        if ($testNumber = $this->normalizeBdMobile(config('services.sms.test_number'))) {
            $number = $testNumber;
        }

        try {
            $response = $this->sendSms($number, $message, config('services.sms.sender_id'));
        } catch (\Throwable $e) {
            Log::error('GRN completion SMS failed', ['grnId' => $grn->id, 'error' => $e->getMessage()]);
            throw ValidationException::withMessages([
                'sms' => ['SMS gateway error: ' . $e->getMessage()],
            ]);
        }

        Log::info('GRN completion SMS gateway response', ['grnId' => $grn->id, 'number' => $number, 'response' => $response]);

        return ['number' => $number, 'message' => $message, 'gateway' => $response, 'demo' => false];
    }

    private function buildGrnCompletedSmsText(GoodsReceiveNote $grn, float $acceptedQty): string
    {
        $company = $grn->company?->nameEn ?: 'SCM';
        $qty     = rtrim(rtrim(number_format($acceptedQty, 2, '.', ''), '0'), '.');

        $text = "Dear Vendor, your goods have been received against PO {$grn->purchaseOrder?->poNo}. GRN {$grn->grnNo}";

        if ($qty !== '' && (float) $qty > 0) {
            $text .= ", accepted qty: {$qty}";
        }
        if ($grn->grnDate) {
            $text .= ', date: ' . \Carbon\Carbon::parse($grn->grnDate)->format('d M Y');
        }

        return $text . ". - {$company}";
    }

    // Gateway expects 8801XXXXXXXXX. Accepts 01XXXXXXXXX, 1XXXXXXXXX, +8801..., 8801...
    private function normalizeBdMobile(?string $raw): ?string
    {
        $digits = preg_replace('/\D+/', '', (string) $raw);

        if ($digits === '') {
            return null;
        }
        if (str_starts_with($digits, '01')) {
            $digits = '88' . $digits;
        } elseif (strlen($digits) === 10 && str_starts_with($digits, '1')) {
            $digits = '880' . $digits;
        }

        return preg_match('/^8801\d{9}$/', $digits) ? $digits : null;
    }

    public function create(PurchaseOrder $po, array $data): GoodsReceiveNote
    {
        return GoodsReceiveNote::create(array_merge($data, [
            'poId' => $po->id,
            // 'grnNo' => GoodsReceiveNote::generateGrnNo(),
            'status' => 'draft'
        ]));
    }

    
    public function manualCreate(array $data): GoodsReceiveNote
    {
        return GoodsReceiveNote::create(array_merge($data, [
            // 'grnNo' => GoodsReceiveNote::generateGrnNo(),
            'createdBy' => auth()->id(),
            'receivedBy' => auth()->id(),
            'status' => 'draft'
        ]));
    }

    public function createFromPo(PurchaseOrder $po, array $data): GoodsReceiveNote
    {
        return DB::transaction(function () use ($po, $data) {
            return GoodsReceiveNote::create(array_merge($data, [
                'poId' => $po->id,
                'vendorId' => $po->vendorId,
                'companyId' => $po->companyId,
                'sectorId' => $po->sectorId,
                // 'grnNo' => GoodsReceiveNote::generateGrnNo(),
                'receivedBy' => $data['receivedBy'] ?? auth()->id(),
                'createdBy' => auth()->id(),
                'status' => 'draft'
            ]));
        });
    }

    public function update(GoodsReceiveNote $grn, array $data): GoodsReceiveNote
    {
        $grn->update(array_merge($data, [
            'updatedBy' => Auth::id(),
        ]));

        return $grn->fresh();
    }

public function addItem(GoodsReceiveNote $grn, array $data): GrnItem
{
    return DB::transaction(function () use ($grn, $data) {
        $unitPrice = $data['unitPrice'] ?? 0;
        $receivedQty = $data['receivedQty'] ?? 0;
        
        $amount = $unitPrice * $receivedQty;
        $taxRate = $data['taxRate'] ?? 0;
        $taxAmount = $amount * ($taxRate / 100);
        $totalAmount = $amount + $taxAmount;

        $itemData = array_merge($data, [
            'amount' => $amount,
            'taxAmount' => $taxAmount,
            'totalAmount' => $totalAmount,
            'status' => $data['status'] ?? 'received',
        ]);

        $item = $grn->items()->create($itemData);

        $grn->calculateTotals();

        return $item;
    });
}



    //  public function addItem(GoodsReceiveNote $grn, array $data): GrnItem
    // {
    //     return DB::transaction(function () use ($grn, $data) {
    //         $item = $grn->items()->create($data);
    //         $grn->calculateTotals();
    //         return $item;
    //     });
    // }

    /**
     * Correction-only update for an existing GRN line. Deliberately does
     * NOT accept poItemId/productId/orderedQty/receivedQty/unitPrice/
     * uomId — those are structural fields set when the line was received;
     * blindly re-saving a full item payload (e.g. from an older caller)
     * must never blank them out. Mirrors QcService::correctChunkLog()'s
     * whitelist-only merge pattern.
     *
     * If acceptedQty changes on a line that already has stock posted, the
     * delta is posted to stock/ledger here too — a correction that only
     * rewrites the GRN row while leaving actual stock/ledger untouched
     * would silently drift from what's really on the shelf.
     *
     * "Already has stock posted" is answered by querying StockLedger
     * directly (net inQty − outQty for this exact grn+item's sourceKey
     * prefix) rather than trusting grn.stockPostedAt / item.stockPostedQty
     * — both of those can be unset even when a ledger entry genuinely
     * exists (older code paths, seeded/migrated data), which is exactly
     * why earlier corrections were silently skipped. The ledger itself is
     * the only thing that can't lie about what's actually posted.
     */
    public function updateItem(GoodsReceiveNote $grn, GrnItem $item, array $data): GrnItem
    {
        return DB::transaction(function () use ($grn, $item, $data) {
            $mutable = ['acceptedQty', 'rejectedQty', 'batchNo', 'expiryDate', 'remarks'];

            $updates = [];
            foreach ($mutable as $key) {
                if (array_key_exists($key, $data)) {
                    $updates[$key] = $data[$key];
                }
            }

            // baseQuantity is a cached copy of acceptedQty × conversionFactor,
            // set once at chunk creation. If acceptedQty is corrected here
            // and this cache isn't refreshed alongside it, anything reading
            // baseQuantity later (including postStock(), fixed separately)
            // would still see the pre-correction amount.
            if (array_key_exists('acceptedQty', $updates)) {
                $conversionFactor = (float) ($item->conversionFactor ?: 1);
                $updates['baseQuantity'] = round((float) $updates['acceptedQty'] * $conversionFactor, 4);
            }
            

            if (array_key_exists('acceptedQty', $updates)) {
                $updates['baseQuantity'] = round((float) $updates['acceptedQty'] * $conversionFactor, 4);
                $updates['adjustedQty']  = $updates['acceptedQty'];
                $updates['pendingQcQty'] = 0; // QC is finished on chunk GRNs
            }

            $postedQty = $this->postedStockQtyForItem($grn, $item);

            if ($updates !== []) {
                $item->update($updates);
                $item->refresh();
            }

            if (array_key_exists('acceptedQty', $updates) && $postedQty > 0.0001) {
                $this->postItemQtyCorrection(
                    $grn,
                    $item,
                    $postedQty,
                    (float) $item->acceptedQty,
                    Auth::id(),
                );
            }

            if (array_key_exists('rejectedQty', $updates)) {
                $this->syncQcFailedItem($grn, $item, (float) $item->rejectedQty, Auth::id());
            }

            $grn->calculateTotals();

            return $item->fresh();
        });
    }

    /**
     * Keep the QC Failed Items table — and the QC_FAILED stock pool it's
     * backed by — in sync with a rejectedQty correction made from the
     * GRN side.
     *
     * QcFailedItemService::materializeFromChunk() reads
     * QcChunkLog::failedQtyDelta (not anything passed in here) and only
     * ever creates a QcFailedItem once — calling it again after a
     * correction does nothing. And patching QcFailedItem.failedQty
     * directly, on its own, only rewrites the table row: the actual
     * QC_FAILED stock pool and StockLedger stay exactly where the
     * original QC posting left them. Both would leave the same kind of
     * paper/shelf mismatch we already fixed for acceptedQty — so this
     * posts the delta the same way postItemQtyCorrection() does, just
     * against the QC_FAILED pool instead of the available pool.
     *
     * Only applies to GRN rows that came from a QC chunk (qcChunkLogId
     * set) — a plain non-QC GRN line has no chunk log to attach a QC
     * Failed Item to.
     */
    private function syncQcFailedItem(GoodsReceiveNote $grn, GrnItem $item, float $newRejectedQty, ?int $userId): void
    {
        if (!$grn->qcChunkLogId) {
            return;
        }

        $chunkLog = QcChunkLog::find($grn->qcChunkLogId);
        if (!$chunkLog) {
            return;
        }

        $qcFailedItem = QcFailedItem::query()->where('qcChunkLogId', $chunkLog->id)->first();

        if (!$qcFailedItem) {
            if ($newRejectedQty <= 0.0001) {
                return;
            }

            // No QC Failed Item exists yet for this chunk — reuse
            // materializeFromChunk() to create it (and post its initial
            // QC_FAILED stock entry) by syncing the log's failedQtyDelta
            // to the corrected amount first, since that's what it reads.
            $chunkLog->update(['failedQtyDelta' => $newRejectedQty]);
            app(QcFailedItemService::class)->materializeFromChunk($chunkLog->fresh());
            return;
        }

        if ($qcFailedItem->status !== QcFailedItem::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'rejectedQty' => [
                    'This line\'s QC failed item has already progressed past pending (e.g. a vendor return) and can no longer be corrected from here.',
                ],
            ]);
        }

        $previousFailedQty = (float) $qcFailedItem->failedQty;
        $delta = round($newRejectedQty - $previousFailedQty, 4);

        if (abs($delta) < 0.0001) {
            return;
        }

        $sourceKey = sprintf('qc_failed:chunk:%d:correction:%s', $chunkLog->id, now()->format('YmdHisv'));

        if ($delta > 0) {
            $this->stockService->addStock([
                'productId' => $qcFailedItem->productId,
                'sectorId' => $qcFailedItem->sectorId,
                'companyId' => $qcFailedItem->companyId,
                'batchNo' => $qcFailedItem->batchNo,
                'lotNo' => $qcFailedItem->lotNo,
                'serialNo' => $qcFailedItem->serialNo,
                'expiryDate' => $qcFailedItem->expiryDate,
                'quantity' => $delta,
                'uomId' => $qcFailedItem->uomId,
                'unitCost' => $qcFailedItem->unitCost,
                'stockPool' => Stock::POOL_QC_FAILED,
                'stockCondition' => Stock::CONDITION_GOOD,
                'status' => 'in_qc',
                'referenceNo' => $grn->grnNo,
                'sourceKey' => $sourceKey,
                'transactionType' => 'qc_failed_in',
                'documentType' => QcFailedItem::class,
                'documentId' => $qcFailedItem->id,
                'vendorId' => $qcFailedItem->vendorId,
                'remarks' => 'Correction via GRN chunk edit',
                'createdBy' => $userId,
            ]);
        } else {
            $stock = Stock::query()
                ->where('productId', $qcFailedItem->productId)
                ->where('sectorId', $qcFailedItem->sectorId)
                ->where('companyId', $qcFailedItem->companyId)
                ->where('batchNo', $qcFailedItem->batchNo)
                ->where('lotNo', $qcFailedItem->lotNo)
                ->where('stockPool', Stock::POOL_QC_FAILED)
                ->first();

            if (!$stock) {
                throw ValidationException::withMessages([
                    'rejectedQty' => [
                        'Cannot reduce rejected quantity — the QC-failed stock batch is no longer on hand.',
                    ],
                ]);
            }

            $this->stockService->removeStock([
                'stockId' => $stock->id,
                'quantity' => abs($delta),
                'uomId' => $qcFailedItem->uomId,
                'unitCost' => $qcFailedItem->unitCost,
                'referenceNo' => $grn->grnNo,
                'sourceKey' => $sourceKey,
                'transactionType' => 'qc_failed_out',
                'documentType' => QcFailedItem::class,
                'documentId' => $qcFailedItem->id,
                'remarks' => 'Correction via GRN chunk edit',
                'createdBy' => $userId,
            ]);
        }

        $qcFailedItem->update([
            'failedQty' => $newRejectedQty,
            'updatedBy' => $userId,
        ]);
    }

    /**
     * Net quantity actually posted to stock for this grn+item, read
     * straight from StockLedger rather than any cached flag/column.
     * Matches every entry postStock()/postItemQtyCorrection() have ever
     * written for this item — the original posting (sourceKey suffix
     * ":adjust-post") plus any prior corrections (":correction:...").
     */
    private function postedStockQtyForItem(GoodsReceiveNote $grn, GrnItem $item): float
    {
        $row = StockLedger::query()
            ->where('sourceKey', 'like', sprintf('grn:%d:item:%d:%%', $grn->id, $item->id))
            ->selectRaw('COALESCE(SUM("inQty"), 0) - COALESCE(SUM("outQty"), 0) as net')
            ->first();

        $net = (float) ($row->net ?? 0);

        if (abs($net) > 0.0001) {
            return $net;
        }

        // Fallback for entries that predate the sourceKey convention —
        // match on the document link + product/batch instead.
        $fallback = StockLedger::query()
            ->where('documentType', GoodsReceiveNote::class)
            ->where('documentId', $grn->id)
            ->where('productId', $item->productId)
            ->when($item->batchNo, fn ($q) => $q->where('batchNo', $item->batchNo))
            ->when($item->lotNo, fn ($q) => $q->where('lotNo', $item->lotNo))
            ->selectRaw('COALESCE(SUM("inQty"), 0) - COALESCE(SUM("outQty"), 0) as net')
            ->first();

        return (float) ($fallback->net ?? 0);
    }

    /**
     * Post the delta between what was actually posted to stock
     * (stockPostedQty) and a corrected acceptedQty. Positive delta adds
     * stock (grn_adjust_in); negative delta removes it (grn_adjust_out) —
     * removeStock() will throw if there isn't enough available stock left
     * to take back (e.g. it's already been issued out), which is the
     * correct behaviour: the correction should fail loudly rather than
     * post a negative/impossible adjustment.
     */
    private function postItemQtyCorrection(
        GoodsReceiveNote $grn,
        GrnItem $item,
        float $previousPostedQty,
        float $newAcceptedQty,
        ?int $userId,
    ): void {
        $delta = round($newAcceptedQty - $previousPostedQty, 4);

        if (abs($delta) < 0.0001) {
            return;
        }

        $sourceKey = sprintf(
            'grn:%d:item:%d:correction:%s',
            $grn->id,
            $item->id,
            now()->format('YmdHisv'),
        );

        if ($delta > 0) {
            $this->stockService->addStock([
                'productId' => $item->productId,
                'sectorId' => $grn->sectorId,
                'companyId' => $grn->companyId,
                'batchNo' => $item->batchNo,
                'lotNo' => $item->lotNo,
                'serialNo' => $item->serialNo,
                'manufactureDate' => $item->manufactureDate,
                'expiryDate' => $item->expiryDate,
                'quantity' => $delta,
                'baseQuantity' => $delta,
                'uomId' => $item->uomId,
                'unitCost' => $item->unitPrice,
                'referenceNo' => $grn->grnNo,
                'sourceKey' => $sourceKey,
                'transactionType' => 'grn_adjust_in',
                'documentType' => GoodsReceiveNote::class,
                'documentId' => $grn->id,
                'vendorId' => $grn->vendorId,
                'remarks' => 'Correction via GRN chunk edit',
                'createdBy' => $userId,
            ]);
        } else {
            $stock = Stock::query()
                ->where('productId', $item->productId)
                ->where('sectorId', $grn->sectorId)
                ->where('companyId', $grn->companyId)
                ->where('batchNo', $item->batchNo)
                ->where('lotNo', $item->lotNo)
                ->first();

            if (!$stock) {
                throw ValidationException::withMessages([
                    'acceptedQty' => [
                        'Cannot reduce accepted quantity — the stock batch this GRN posted is no longer on hand.',
                    ],
                ]);
            }

            $this->stockService->removeStock([
                'stockId' => $stock->id,
                'quantity' => abs($delta),
                'uomId' => $item->uomId,
                'unitCost' => $item->unitPrice,
                'referenceNo' => $grn->grnNo,
                'sourceKey' => $sourceKey,
                'transactionType' => 'grn_adjust_out',
                'documentType' => GoodsReceiveNote::class,
                'documentId' => $grn->id,
                'remarks' => 'Correction via GRN chunk edit',
                'createdBy' => $userId,
            ]);
        }

        $item->update(['stockPostedQty' => $newAcceptedQty]);
    }

    public function removeItem(GoodsReceiveNote $grn, GrnItem $item): void
    {
        DB::transaction(function () use ($grn, $item) {
            $item->delete();
            $grn->calculateTotals();
        });
    }

    public function verify(GoodsReceiveNote $grn, int $userId): GoodsReceiveNote
    {
        $grn->verify($userId);
        return $grn;
    }

    /**
     * The user-facing "GRN" for the QC-chunk flow is really the parent —
     * each delivery/chunk becomes its own draft child underneath it (see
     * createOrAppendChunkFromQcChunk). Hitting "Complete" on that GRN
     * should finish whatever is still outstanding without re-touching
     * chunks that were already completed and posted earlier. This is the
     * entry point for that: it completes every draft child (each one
     * posts only its own delta and creates its own warranty via
     * complete()) and leaves already-completed children alone.
     */
    public function completeParent(GoodsReceiveNote $parent, ?int $userId = null): GoodsReceiveNote
    {
        return DB::transaction(function () use ($parent, $userId) {
            $parent->loadMissing('chunks');

            $pending = $parent->chunks->whereIn('status', ['draft', 'received']);

            if ($pending->isEmpty()) {
                throw ValidationException::withMessages([
                    'grn' => ['There is no pending chunk to complete on this GRN.'],
                ]);
            }

            foreach ($pending as $chunk) {
                $this->complete($chunk, $userId);
            }

            $parent->recomputeFromChunks();
            $this->purchaseOrderService->syncReceivingState($parent->purchaseOrder);

            return $parent->fresh(['items.product', 'chunks.items', 'purchaseOrder', 'vendor']);
        });
    }

   public function complete(
    GoodsReceiveNote $grn,
    ?int $userId = null
): GoodsReceiveNote {
    $completedGrn = DB::transaction(function () use ($grn, $userId) {

        $userId ??= auth()->id();

        // QC-required GRNs must go through adjustFromQc() first.
        if (
            $grn->requiresQc
            && !in_array(
                $grn->status,
                ['received', 'completed'],
                true
            )
        ) {
            throw ValidationException::withMessages([
                'grn' => [
                    'GRN completion requires QC adjustment to be completed first.'
                ],
            ]);
        }

        $grn->loadMissing('items');

        /*
        |--------------------------------------------------------------------------
        | Post stock if not already posted
        |--------------------------------------------------------------------------
        */
        if (!$grn->stockPostedAt) {

            $this->postStock(
                $grn,
                $userId,
                'Auto-posted on GRN completion'
            );

            $grn->update([
                'stockPostedBy' => $userId,
                'stockPostedAt' => now(),
            ]);
        }

        /*
        |--------------------------------------------------------------------------
        | Update PO received qty
        |--------------------------------------------------------------------------
        */
        $grn->updatePoReceivedQuantities();

        /*
        |--------------------------------------------------------------------------
        | Complete GRN
        |--------------------------------------------------------------------------
        */
        $grn->complete();

        /*
        |--------------------------------------------------------------------------
        | Warranty
        |--------------------------------------------------------------------------
        */
        $this->autoCreateWarranties($grn);

        /*
        |--------------------------------------------------------------------------
        | QC inspection receive
        |--------------------------------------------------------------------------
        */
        $this->maybeReceiveQcInspection(
            $grn,
            $userId
        );

        /*
        |--------------------------------------------------------------------------
        | Return committed GRN
        |--------------------------------------------------------------------------
        */
        return $grn->fresh([
            'items.product',
            'purchaseOrder',
            'vendor',
        ]);
    });


    
    $labourResult = app(
        \App\Services\LabourBillAutoPoster::class
    )->postNow(
        'GRN',
        $completedGrn
    );


    /*
    |--------------------------------------------------------------------------
    | Add labour posting result to API response
    |--------------------------------------------------------------------------
    */
    $completedGrn->setAttribute(
        'labourBillPosting',
        $labourResult
    );


    return $completedGrn;
}

    /**
     * If this chunk GRN came from a QC decision (qcChunkLogId set), and the
     * inspection it belongs to has finished QC (status 'completed') AND every
     * other chunk GRN spawned from that same inspection has also completed
     * (stock posted), auto-transition the inspection to 'received'. An
     * inspection can produce several chunk GRNs over multiple recordResults()
     * calls, so this only fires once the last one lands — firing on the first
     * chunk would mark the inspection received while later chunks are still
     * sitting uncompleted.
     */
    private function maybeReceiveQcInspection(GoodsReceiveNote $grn, ?int $userId): void
    {
        if (!$grn->qcChunkLogId) {
            return;
        }

        $chunkLog = QcChunkLog::find($grn->qcChunkLogId);
        if (!$chunkLog) {
            return;
        }

        $inspection = QcInspection::find($chunkLog->inspectionId)?->fresh();
        if (!$inspection || $inspection->status !== 'completed') {
            return;
        }

        $siblingChunkLogIds = QcChunkLog::query()
            ->where('inspectionId', $inspection->id)
            ->pluck('id');

        $allChunksComplete = GoodsReceiveNote::query()
            ->whereIn('qcChunkLogId', $siblingChunkLogIds)
            ->where('status', '!=', 'completed')
            ->doesntExist();

        if ($allChunksComplete) {
            $this->qcService->receive($inspection, $userId ?: ($inspection->inspectedBy ?: $inspection->createdBy));
        }
    }

    /**
     * Idempotent per-item stock posting (guarded by the same sourceKey
     * convention used everywhere else in this file), shared by complete()
     * and adjustFromQc(). Falls back acceptedQty to the full receivedQty
     * when nothing has set it yet — i.e. a plain GRN completed straight
     * from draft, which never ran through an accept/reject adjustment step.
     */
    private function postStock(GoodsReceiveNote $grn, ?int $userId, string $remarks): void
    {
        foreach ($grn->items as $item) {
            $acceptedQty = (float) $item->acceptedQty;
            $rejectedQty = (float) $item->rejectedQty;

            // Only fall back to the full receivedQty when this item never went
            // through an accept/reject decision at all (plain, non-QC GRN
            // completed straight from draft). If rejectedQty is already set —
            // e.g. a QC-failed chunk where acceptedQty=0 is the correct,
            // deliberate value — acceptedQty=0 means "reject it", not "nobody
            // decided yet", and must NOT be overwritten.
            if ($acceptedQty <= 0 && $rejectedQty <= 0 && (float) $item->receivedQty > 0) {
                $acceptedQty = (float) $item->receivedQty;
                $item->update(['acceptedQty' => $acceptedQty]);
            }

            if ($acceptedQty <= 0) {
                continue;
            }

            $postQty = round($acceptedQty * (float) ($item->conversionFactor ?: 1), 4);

            $sourceKey = sprintf('grn:%d:item:%d:adjust-post', $grn->id, $item->id);
            $exists = StockLedger::query()->where('sourceKey', $sourceKey)->exists();

            if (!$exists) {
                try {
                    $this->stockService->addStock([
                        'productId' => $item->productId,
                        'sectorId' => $grn->sectorId,
                        'companyId' => $grn->companyId,
                        'batchNo' => $item->batchNo,
                        'lotNo' => $item->lotNo,
                        'serialNo' => $item->serialNo,
                        'manufactureDate' => $item->manufactureDate,
                        'expiryDate' => $item->expiryDate,
                        'quantity' => $postQty,
                        'baseQuantity' => $postQty,
                        'uomId' => $item->uomId,
                        'unitCost' => $item->unitPrice,
                        'referenceNo' => $grn->grnNo,
                        'sourceKey' => $sourceKey,
                        'transactionType' => 'grn_adjust_in',
                        'documentType' => GoodsReceiveNote::class,
                        'documentId' => $grn->id,
                        'vendorId' => $grn->vendorId,
                        'remarks' => $remarks,
                        'createdBy' => $userId,
                    ]);
                } catch (QueryException $exception) {
                    if ($exception->getCode() !== '23505') {
                        throw $exception;
                    }
                }
            }

            $item->update(['stockPostedQty' => $acceptedQty]);
        }
    }

    private function autoCreateWarranties(GoodsReceiveNote $grn): void
    {
        foreach ($grn->items as $item) {
            // Avoid an extra query per item for $item->grn — we already
            // have the parent in hand.
            $item->setRelation('grn', $grn);
            $this->warrantyService->autoCreateForGrnItem($item);
        }
    }

    public function adjustFromQc(GoodsReceiveNote $grn, array $data, int $userId): GoodsReceiveNote
    {
        return DB::transaction(function () use ($grn, $data, $userId) {
            $grn->loadMissing(['items.product', 'qcInspections']);

            if (!in_array($grn->status, ['draft', 'received'], true)) {
                throw ValidationException::withMessages([
                    'grn' => ['Only draft/received GRNs can be adjusted.'],
                ]);
            }

            $openQcExists = $grn->qcInspections()->where('status', '!=', 'completed')->exists();
            if ($openQcExists) {
                throw ValidationException::withMessages([
                    'grn' => ['All QC inspections must be completed before GRN adjustment.'],
                ]);
            }

            $adjustments = collect($data['items'] ?? [])->keyBy(fn ($item) => (int) $item['grnItemId']);
            if ($adjustments->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => ['At least one GRN item adjustment is required.'],
                ]);
            }

            foreach ($grn->items as $item) {
                $payload = $adjustments->get((int) $item->id);
                if (!$payload) {
                    continue;
                }

                $acceptedQty = (float) ($payload['acceptedQty'] ?? 0);
                $rejectedQty = (float) ($payload['rejectedQty'] ?? 0);
                $receivedQty = (float) $item->receivedQty;

                if ($acceptedQty < 0 || $rejectedQty < 0 || ($acceptedQty + $rejectedQty) - $receivedQty > 0.0001) {
                    throw ValidationException::withMessages([
                        'items' => ["Invalid accepted/rejected quantity for GRN item {$item->id}."],
                    ]);
                }

                $item->update([
                    'acceptedQty' => $acceptedQty,
                    'rejectedQty' => $rejectedQty,
                    'pendingQcQty' => max(0, $receivedQty - ($acceptedQty + $rejectedQty)),
                    'adjustedQty' => $acceptedQty,
                    'status' => $this->resolveItemStatus($acceptedQty, $rejectedQty, $receivedQty),
                    'rejectionReason' => $payload['rejectionReason'] ?? $item->rejectionReason,
                    'remarks' => $payload['remarks'] ?? $item->remarks,
                ]);
            }

            $grn->calculateTotals();

            $grn->update([
                'verifiedBy' => $userId,
                'verifiedAt' => now(),
                'adjustedBy' => $userId,
                'adjustedAt' => now(),
            ]);

            $this->postStock($grn, $userId, 'Auto-posted from GRN adjustment');

            $grn->updatePoReceivedQuantities();
            $grn->update([
                'status' => 'completed',
                'stockPostedBy' => $userId,
                'stockPostedAt' => now(),
            ]);

            $this->autoCreateWarranties($grn);

            // Auto-post the unload labour bill to Accounts (runs after commit).
            app(\App\Services\LabourBillAutoPoster::class)->queue('GRN', $grn);

            return $grn->fresh(['items.product', 'purchaseOrder', 'vendor']);
        });
    }

    /**
     * Reconciler: ensure every completed qc_chunk_logs row for this PO has a
     * matching chunk GRN under a single parent.
     *
     * In the new chunk-GRN topology the real path runs via
     * createOrAppendChunkFromQcChunk inside QcService::recordResults. This
     * method exists as a catch-up for legacy chunks recorded before the
     * hook was wired in, and as an explicit entry point for the FE if it
     * ever needs to force the reconcile.
     */
    // public function createFromQcOutcome(
    //     PurchaseOrder $po,
    //     int $userId,
    //     ?int $sectorId = null,
    //     array $itemOverrides = []
    // ): GoodsReceiveNote {
    //     return DB::transaction(function () use ($po, $userId, $sectorId, $itemOverrides) {
    //         $po->loadMissing(['items.product', 'vendor']);

    //         $inspectionQuery = QcInspection::query()
    //             ->where('poId', $po->id)
    //             ->where('status', 'completed')
    //             ->whereIn('result', ['passed', 'waived']);

    //         if ($sectorId !== null) {
    //             $inspectionQuery->where('sectorId', $sectorId);
    //         }

    //         $completedInspections = $inspectionQuery->get();

    //         if ($completedInspections->isEmpty()) {
    //             throw ValidationException::withMessages([
    //                 'poId' => ['No passed/waived QC inspections found for this PO.'],
    //             ]);
    //         }

    //         $overridesByPoItem = collect($itemOverrides)
    //             ->filter(fn ($entry) => isset($entry['poItemId']))
    //             ->keyBy(fn ($entry) => (int) $entry['poItemId']);

    //         // Validate overrides against the cumulative passed qty (the cap
    //         // the legacy callers relied on).
    //         foreach ($overridesByPoItem as $poItemId => $entry) {
    //             $passedSum = (float) $completedInspections
    //                 ->where('poItemId', $poItemId)
    //                 ->sum('passedQty');
    //             $overrideAccepted = (float) ($entry['acceptedQty'] ?? 0);
    //             if ($overrideAccepted - $passedSum > 0.0001) {
    //                 throw ValidationException::withMessages([
    //                     "items.{$poItemId}.acceptedQty" => [
    //                         "Accepted qty cannot exceed passed QC qty ({$passedSum}).",
    //                     ],
    //                 ]);
    //             }
    //         }

    //         $inspectionIds = $completedInspections->pluck('id')->all();

    //         $pendingChunkLogs = QcChunkLog::query()
    //             ->whereIn('inspectionId', $inspectionIds)
    //             ->whereDoesntHave('grn')
    //             ->orderBy('id')
    //             ->get();

    //         $parent = null;
    //         foreach ($pendingChunkLogs as $chunkLog) {
    //             $parent = $this->createOrAppendChunkFromQcChunk($chunkLog);
    //         }

    //         if (!$parent) {
    //             // No pending chunks — find an existing parent for this PO/sector.
    //             $parent = GoodsReceiveNote::query()
    //                 ->where('poId', $po->id)
    //                 ->when($sectorId !== null, fn ($q) => $q->where('sectorId', $sectorId))
    //                 ->parents()
    //                 ->latest('id')
    //                 ->first();

    //             if (!$parent) {
    //                 throw ValidationException::withMessages([
    //                     'poId' => ['No chunk GRNs exist for this PO yet — record QC results first.'],
    //                 ]);
    //             }
    //         }

    //         $parent->loadMissing('chunks');
    //         $parent->recomputeFromChunks();

    //         // Apply override caps to the chunk GRN items (idempotent — only
    //         // shrinks acceptedQty, never grows it).
    //         if ($overridesByPoItem->isNotEmpty()) {
    //             $this->applyAcceptedQtyOverrides($parent, $overridesByPoItem, $userId);
    //             $parent->refresh();
    //             $parent->recomputeFromChunks();
    //         }

    //         $expiryByPoItem = collect($itemOverrides)
    //             ->filter(fn ($entry) => isset($entry['poItemId']) && !empty($entry['expiryDate']))
    //             ->keyBy(fn ($entry) => (int) $entry['poItemId'])
    //             ->map(fn ($entry) => $entry['expiryDate']);

    //         if ($expiryByPoItem->isNotEmpty()) {
    //             $this->applyExpiryOverrides($parent, $expiryByPoItem);
    //             $parent->refresh();
    //             $parent->recomputeFromChunks();
    //         }

    //         $this->purchaseOrderService->syncReceivingState($po);

    //         return $parent->fresh(['chunks.items', 'purchaseOrder', 'vendor']);
    //     });
    // }



public function createFromQcOutcome(
    PurchaseOrder $po,
    int $userId,
    ?int $sectorId = null,
    array $itemOverrides = [],
    array $data = []
): GoodsReceiveNote {
    return DB::transaction(function () use ($po, $userId, $sectorId, $itemOverrides, $data) {
        // Load relationships including delivery schedules to read item specific sectors
        $po->loadMissing(['items.product', 'vendor', 'deliverySchedules']);

        // 1. Find all inspection IDs that have pending chunks waiting for a GRN.
        // Must still require the inspection itself to be 'completed' — otherwise
        // an inspection that's still pending, in_qc, or cancelled but happens to
        // have an orphaned chunk log slips past the status/result filter below
        // via the orWhereIn() and shows up as GRN-eligible when it isn't.
        $inspectionsWithPendingChunks = \App\Models\QcChunkLog::query()
            ->whereHas('inspection', function ($q) use ($po) {
                $q->where('poId', $po->id)
                  ->where('status', 'completed');
            })
            ->whereDoesntHave('grn')
            ->pluck('inspectionId')
            ->unique()
            ->all();

        // 2. Build base query without locking down a destructive global header sector where() scope
        $inspectionQuery = QcInspection::query()
            ->where('poId', $po->id)
            ->where(function ($q) use ($inspectionsWithPendingChunks) {
                $q->where(function ($sub) {
                    $sub->where('status', 'completed')
                        ->whereIn('result', [
                            'passed', 'waived', 'partial',
                            'fully_pass', 'partial_pass', 'pass_with_deduct', 'pass_with_reject',
                        ]);
                });

                if (!empty($inspectionsWithPendingChunks)) {
                    $q->orWhereIn('id', $inspectionsWithPendingChunks);
                }
            });

        $completedInspections = $inspectionQuery->get();

        if ($completedInspections->isEmpty()) {
            throw ValidationException::withMessages([
                'poId' => ["No passed/waived/partial or active chunk QC inspections found for PO ID: {$po->id}."],
            ]);
        }

        $overridesByPoItem = collect($itemOverrides)
            ->filter(fn ($entry) => isset($entry['poItemId']))
            ->keyBy(fn ($entry) => (int) $entry['poItemId']);

        // Validate quantities across chunks
        foreach ($overridesByPoItem as $poItemId => $entry) {
            $passedSum = (float) \App\Models\QcChunkLog::whereHas('inspection', function ($q) use ($po, $poItemId) {
                    $q->where('poId', $po->id)->where('poItemId', $poItemId);
                })
                ->sum('passedQtyDelta');

            if ($passedSum <= 0) {
                $passedSum = (float) $completedInspections
                    ->where('poItemId', $poItemId)
                    ->sum('passedQty');
            }

            $overrideAccepted = (float) ($entry['acceptedQty'] ?? 0);
            if ($overrideAccepted - $passedSum > 0.0001) {
                throw ValidationException::withMessages([
                    "items.{$poItemId}.acceptedQty" => [
                        "Accepted qty cannot exceed passed QC qty ({$passedSum}).",
                    ],
                ]);
            }
        }

        $inspectionIds = $completedInspections->pluck('id')->all();

        // Fetch the pending chunk records
        $pendingChunkLogs = \App\Models\QcChunkLog::query()
            ->whereIn('inspectionId', $inspectionIds)
            ->whereDoesntHave('grn')
            ->orderBy('id')
            ->get();

        $parent = null;
        $touchedChunkLogIds = [];

        // The unload bill entered on the form (e.g. "labour bill for this
        // GRN") is ONE total for the whole unload event, not per chunk. If
        // multiple QC chunks get GRN'd together here, writing that same total
        // onto every chunk's own unloadBill (see createOrAppendChunkFromQcChunk)
        // would double/triple count it once the parent rolls the children's
        // bills back up. Prorate it across chunks by each chunk's share of
        // the total accepted qty being processed in this call instead.
        $totalUnloadBill = (float) ($data['unloadBill'] ?? 0);
        $totalAcceptedQtyForBill = (float) $pendingChunkLogs->sum(
            fn ($log) => max(0.0, (float) $log->passedQtyDelta)
        );

        foreach ($pendingChunkLogs as $chunkLog) {
            // Find specific schedule sectors bound directly to this item row
            $inspection = $chunkLog->inspection;
            $targetPoItemId = $inspection ? $inspection->poItemId : null;

            $matchingSchedule = $po->deliverySchedules->first(function ($sched) use ($targetPoItemId) {
                return (int) $sched->poItemId === (int) $targetPoItemId;
            });

            // Target Sector Priority Flow: the QC inspection's OWN recorded
            // sector is authoritative — it's the sector this specific chunk
            // was actually inspected/delivered in. A PO item can have delivery
            // schedules split across MULTIPLE sectors (multi-sector delivery),
            // so `$po->deliverySchedules->first(...)` matching only on
            // poItemId is ambiguous — it silently grabs whichever schedule row
            // happens to be first for that item, not the one for the sector
            // this chunk belongs to. That previously caused every chunk's
            // stock to post to the PO's first-scheduled sector regardless of
            // which sector the QC/GRN was actually done in. Only fall back to
            // the schedule/PO-header sector when the inspection itself has no
            // sector recorded.
            $resolvedLineSectorId = $inspection?->sectorId
                ?? $sectorId
                ?? $matchingSchedule?->sectorId
                ?? $po->sectorId;

            // Give this chunk its prorated share of the total unload bill
            // rather than the full amount.
            $chunkData = $data;
            $chunkPassedDelta = max(0.0, (float) $chunkLog->passedQtyDelta);
            $chunkData['unloadBill'] = $totalAcceptedQtyForBill > 0
                ? round($totalUnloadBill * ($chunkPassedDelta / $totalAcceptedQtyForBill), 2)
                : 0.0;

            // Pass resolved fine-grained line sector down into processing
            $parent = $this->createOrAppendChunkFromQcChunk($chunkLog, (int) $resolvedLineSectorId, $chunkData);
            $touchedChunkLogIds[] = $chunkLog->id;
        }

        if (!$parent) {
            // Locate an appropriate historical parent context record 
            $parent = GoodsReceiveNote::query()
                ->where('poId', $po->id)
                ->when($sectorId !== null, fn ($q) => $q->where('sectorId', $sectorId))
                ->parents()
                ->latest('id')
                ->first();

            if (!$parent) {
                $parent = GoodsReceiveNote::query()
                    ->where('poId', $po->id)
                    ->parents()
                    ->latest('id')
                    ->first();
            }

            if (!$parent) {
                throw ValidationException::withMessages([
                    'poId' => ['No chunk GRNs exist for this PO yet — record QC results first.'],
                ]);
            }
        }

        $parent->loadMissing('chunks');
        $parent->recomputeFromChunks();

        if ($overridesByPoItem->isNotEmpty()) {
            $this->applyAcceptedQtyOverrides($parent, $overridesByPoItem, $userId, $touchedChunkLogIds);
            $parent->refresh();
            $parent->recomputeFromChunks();
        }

        $expiryByPoItem = collect($itemOverrides)
            ->filter(fn ($entry) => isset($entry['poItemId']) && !empty($entry['expiryDate']))
            ->keyBy(fn ($entry) => (int) $entry['poItemId'])
            ->map(fn ($entry) => $entry['expiryDate']);

        if ($expiryByPoItem->isNotEmpty()) {
            $this->applyExpiryOverrides($parent, $expiryByPoItem);
            $parent->refresh();
            $parent->recomputeFromChunks();
        }

        $this->purchaseOrderService->syncReceivingState($po);

        return $parent->fresh(['chunks.items', 'purchaseOrder', 'vendor']);
    });
}
    /**
     * Auto-create (or no-op) a chunk GRN for a qc_chunk_logs row.
     *
     * Idempotent on the qcChunkLogId UNIQUE constraint — if a chunk GRN
     * already exists for the log row, the existing parent is returned
     * and no new write happens. Otherwise:
     *   1. firstOrCreate the parent GRN for (poId, sectorId, vendorId, companyId).
     *   2. Create the child GRN with parentGrnId / qcChunkLogId / chunkSequence.
     *   3. Insert a grn_items row derived from the chunk log + inspection.
     *   4. Post stock for the chunk through StockService.
     *   5. Roll the chunk totals back into the parent.
     *
     * Returns the parent GRN so the caller can see aggregated totals.
     */
  public function createOrAppendChunkFromQcChunk(QcChunkLog $log, ?int $overrideSectorId = null, array $data = []): GoodsReceiveNote
{
    return DB::transaction(function () use ($log, $overrideSectorId, $data) {
        $existingChunk = GoodsReceiveNote::query()
            ->where('qcChunkLogId', $log->id)
            ->first();

        if ($existingChunk) {
            $parent = $existingChunk->parent()->withTrashed()->first();
            $log->loadMissing(['inspection']);
            if ((float) $log->failedQtyDelta > 0) {
                app(QcFailedItemService::class)->materializeFromChunk($log->fresh());
            }
            if ($log->inspection && $parent) {
                $grnItemId = $existingChunk->items()->value('id');
                $log->inspection->update([
                    'grnId'     => $parent->id,
                    'grnItemId' => $grnItemId ?: $log->inspection->grnItemId,
                ]);
            }
            if ($parent) {
                $parent->recomputeFromChunks();
                if ($parent->purchaseOrder) {
                    $this->purchaseOrderService->syncReceivingState($parent->purchaseOrder);
                }
                return $parent;
            }
            return $existingChunk;
        }

        $log->loadMissing([
            'inspection.purchaseOrder',
            'inspection.purchaseOrderItem.product',  
        ]);        
        $inspection = $log->inspection;
        if (!$inspection) {
            throw new \RuntimeException("QcChunkLog #{$log->id} has no inspection.");
        }
        $po = $inspection->purchaseOrder;
        if (!$po) {
            throw new \RuntimeException("Inspection #{$inspection->id} has no purchase order.");
        }

        $recorderId = (int) ($log->recordedBy ?? $inspection->createdBy ?? $po->createdBy ?? 0);

        // Use the explicitly passed sector (from the user-selected delivery sector),
        // falling back to the inspection's stored sector only when no override is given.
        $sectorIdToUse = $overrideSectorId ?? $inspection->sectorId;

        $parent = GoodsReceiveNote::query()
            ->where('poId', $inspection->poId)
            ->where('sectorId', $sectorIdToUse)
            ->where('vendorId', $po->vendorId)
            ->where('companyId', $inspection->companyId)
            ->whereNull('parentGrnId')
            ->first();

        if (!$parent) {
            $parent = GoodsReceiveNote::create([
                'poId'       => $inspection->poId,
                'vendorId'   => $po->vendorId,
                'companyId'  => $inspection->companyId,
                'sectorId'   => $sectorIdToUse,
                // 'grnNo'   => GoodsReceiveNote::generateGrnNo(),
                'grnDate'    => $log->recordedAt
                    ? $log->recordedAt->toDateString()
                    : now()->toDateString(),
                'receivedBy' => $recorderId ?: 1,
                'createdBy'  => $recorderId ?: 1,
                'status'     => 'received',
                'requiresQc' => true,
                // unloadBy/unloadById/unloadBill are NOT set here anymore —
                // each chunk carries its own unload event (see $child
                // below), and this parent's unloadBill is a rolled-up
                // total of all its chunks' bills, computed in
                // recomputeFromChunks().
            ]);
            
        }

        $nextSequence = (int) GoodsReceiveNote::query()
            ->where('parentGrnId', $parent->id)
            ->max('chunkSequence') + 1;

        $passedDelta = max(0.0, (float) $log->passedQtyDelta);
        $failedDelta = max(0.0, (float) $log->failedQtyDelta);
        $receivedQty = $passedDelta + $failedDelta;

        $child = GoodsReceiveNote::create([
            'parentGrnId'   => $parent->id,
            'qcChunkLogId'  => $log->id,
            'chunkSequence' => $nextSequence,
            'poId'          => $parent->poId,
            'vendorId'      => $parent->vendorId,
            'companyId'     => $parent->companyId,
            'sectorId'      => $parent->sectorId,
            'grnNo'         => $parent->grnNo . '-C' . $nextSequence,
            'grnDate'       => $log->recordedAt
                ? $log->recordedAt->toDateString()
                : now()->toDateString(),
            'receivedBy'    => $recorderId ?: $parent->receivedBy,
            'createdBy'     => $recorderId ?: $parent->createdBy,
            'status'        => 'received',
            'requiresQc'    => false,
            'adjustedAt'    => now(),
            'adjustedBy'    => $recorderId ?: $parent->receivedBy,
            // This chunk is its own unload/delivery event, so it keeps its
            // own unload party + bill. The parent's unloadBill is the sum
            // across all chunks (see recomputeFromChunks()).
            'unloadBy'      => $data['unloadBy'] ?? null,
            'unloadById'    => $data['unloadById'] ?? null,
            'unloadBill'    => (float) ($data['unloadBill'] ?? 0),
        ]);

        $poItem = $inspection->purchaseOrderItem;

        $itemStatus = $this->resolveItemStatus($passedDelta, $failedDelta, $receivedQty);

        $item = $child->items()->create([
            'poItemId'              => $inspection->poItemId,
            'productId'             => $inspection->productId,
            'orderedQty'            => (float) ($poItem->quantity ?? $receivedQty),
            'previouslyReceivedQty' => (float) ($poItem->receivedQty ?? 0),
            'receivedQty'           => $receivedQty,
            'acceptedQty'           => $passedDelta,
            'rejectedQty'           => $failedDelta,
            'pendingQcQty'          => 0,
            'adjustedQty'           => $passedDelta,
            'stockPostedQty'        => 0,
            'uomId'                 => $poItem->uomId 
                                        ?? $inspection->uomId 
                                        ?? $poItem->product?->unitId 
                                        ?? \App\Models\Product::find($inspection->productId)?->unitId 
                                        ?? null,
            'conversionFactor'      => (float) ($poItem->conversionFactor ?? $inspection->conversionFactor ?? 1),
            'baseQuantity'          => (float) ($passedDelta * (float) ($poItem->conversionFactor ?? $inspection->conversionFactor ?? 1)),
            'unitPrice'             => (float) ($poItem->unitPrice ?? 0),
            'totalAmount'           => (float) ($poItem->unitPrice ?? 0) * $receivedQty,
            'batchNo'               => $log->batchNo ?? $inspection->batchNo,
            'lotNo'                 => $log->lotNo ?? $inspection->lotNo,
            'serialNo'              => $log->serialNo ?? null,
            'manufactureDate'       => $inspection->manufactureDate,
            'expiryDate'            => $log->expiryDate ?? $inspection->expiryDate,
            'status'                => $itemStatus,
        ]);

        // Per-serial registry: serials captured on the QC chunk are registered
        // at GRN-item creation (stock landing happens on GRN completion).
        if ($inspection->productId && !empty($log->serialNo)) {
            app(ProductSerialService::class)->register((int) $inspection->productId, (string) $log->serialNo, [
                'companyId' => $child->companyId,
                'sectorId' => $child->sectorId,
                'batchNo' => $log->batchNo ?? $inspection->batchNo,
                'lotNo' => $log->lotNo ?? $inspection->lotNo,
            ]);
        }

        // NOTE: this chunk GRN is created in 'received' status now (see
        // above) and is editable until someone explicitly calls complete()
        // on it — that single call posts this chunk's stock delta and
        // creates the warranty. Nothing here posts stock or creates a
        // warranty anymore.

        if ($failedDelta > 0) {
            app(QcFailedItemService::class)->materializeFromChunk($log->fresh());
        }

        $inspection->update([
            'grnId'     => $parent->id,
            'grnItemId' => $item->id,
        ]);

        $parent->recomputeFromChunks();

        $this->purchaseOrderService->syncReceivingState($po);

        return $parent->fresh();
    });
}

    /**
     * Shrink chunk GRN item acceptedQty to a per-poItem cap.
     *
     * Used by the legacy createFromQcOutcome reconciler when the FE passes
     * an itemOverrides array. Never grows acceptedQty; only redistributes
     * if the cumulative across chunks exceeds the cap.
     */
    /**
     * Apply user-edited expiry dates to chunk GRN items and synced stock rows.
     *
     * Does not mutate frozen qc_inspections.expiryDate — only grn_items and
     * stock tied to the chunk GRN ledger entries.
     */
    private function applyExpiryOverrides(GoodsReceiveNote $parent, Collection $expiryByPoItem): void
    {
        if ($expiryByPoItem->isEmpty()) {
            return;
        }

        $parent->loadMissing('chunks.items');

        foreach ($parent->chunks as $chunk) {
            foreach ($chunk->items as $item) {
                $poItemId = (int) $item->poItemId;
                if (!$expiryByPoItem->has($poItemId)) {
                    continue;
                }

                $expiryDate = $expiryByPoItem->get($poItemId);
                $item->update(['expiryDate' => $expiryDate]);

                if ((float) $item->stockPostedQty <= 0) {
                    continue;
                }

                $hasChunkLedger = StockLedger::query()
                    ->where('documentType', GoodsReceiveNote::class)
                    ->where('documentId', $chunk->id)
                    ->exists();

                if (!$hasChunkLedger) {
                    continue;
                }

                Stock::query()
                    ->where('productId', $item->productId)
                    ->where('sectorId', $chunk->sectorId)
                    ->where('batchNo', $item->batchNo)
                    ->where('lotNo', $item->lotNo)
                    ->update(['expiryDate' => $expiryDate]);
            }
        }
    }

    private function applyAcceptedQtyOverrides(GoodsReceiveNote $parent, Collection $overridesByPoItem, int $userId, array $touchedChunkLogIds = []): void
    {
        $parent->loadMissing('chunks.items');

        // Only shrink items belonging to the chunk(s) created/appended in
        // THIS call. An override cap is a per-submission decision about how
        // much of the newly-arrived chunk to accept right now — it must
        // never reach back into chunks from earlier, already-finalized GRN
        // submissions. Iterating $parent->chunks unscoped previously clawed
        // back correctly-accepted historical qty every time a later,
        // unrelated chunk for the same PO line used a smaller cap.

         if (empty($touchedChunkLogIds)) {
                    return;
            }
        $eligibleChunks = empty($touchedChunkLogIds)
            ? $parent->chunks
            : $parent->chunks->whereIn('qcChunkLogId', $touchedChunkLogIds);

             $parent->loadMissing('chunks.items');
            $eligibleChunks = $parent->chunks->whereIn('qcChunkLogId', $touchedChunkLogIds);

        foreach ($overridesByPoItem as $poItemId => $entry) {
            $cap = (float) ($entry['acceptedQty'] ?? 0);
            $remaining = $cap;

            // Apply caps in chunk sequence order.
            foreach ($eligibleChunks->sortBy('chunkSequence') as $chunk) {
                foreach ($chunk->items as $item) {
                    if ((int) $item->poItemId !== (int) $poItemId) {
                        continue;
                    }
                    $allowed = max(0.0, min((float) $item->acceptedQty, $remaining));
                    $delta = (float) $item->acceptedQty - $allowed;
                    if ($delta > 0.0001) {
                        // Not accepting this much right now is not the same
                        // as QC rejecting it — the goods still passed QC.
                        // Keep it recoverable as pendingQcQty (available to
                        // receive in a future GRN) instead of recording it
                        // as rejectedQty, which is reserved for genuine
                        // QC-failed qty (failedQtyDelta).
                        $item->update([
                            'acceptedQty'  => $allowed,
                            'pendingQcQty' => (float) $item->pendingQcQty + $delta,
                            'adjustedQty'  => $allowed,
                            'status'       => $this->resolveItemStatus($allowed, (float) $item->rejectedQty, (float) $item->receivedQty),
                        ]);
                    }
                    $remaining = max(0.0, $remaining - $allowed);
                }
            }
        }
    }

    private function resolveItemStatus(float $acceptedQty, float $rejectedQty, float $receivedQty): string
    {
        if ($acceptedQty >= $receivedQty && $rejectedQty <= 0.0001) {
            return 'qc_passed';
        }
        if ($rejectedQty >= $receivedQty && $acceptedQty <= 0.0001) {
            return 'qc_failed';
        }

        return 'partial_pass';
    }
    public function getPendingGrns()
    {
        return GoodsReceiveNote::where('status', '!=', 'completed')->get();
    }
}