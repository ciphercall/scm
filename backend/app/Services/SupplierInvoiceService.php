<?php

namespace App\Services;

use App\Models\SupplierInvoice;
use App\Models\SupplierInvoiceItem;
use App\Models\GoodsReceiveNote;
use App\Models\User;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class SupplierInvoiceService
{
    public function __construct(
        private PaymentDateService $paymentDateService,
        private ApprovalCapabilityService $approvalCapabilityService,
    ) {
    }

    /**
     * Create a new supplier invoice with items
     */
    public function create(array $data): SupplierInvoice
    {
        return DB::transaction(function () use ($data) {
            // Generate invoice number if not provided
            $invoiceNo = $data['invoiceNo'] ?? $this->generateInvoiceNumber();

            // When a PO is attached, its cost/discount fields become the
            // defaults for this invoice's own (editable) copies of the same
            // fields — only applied when the request didn't already supply
            // an explicit value, so a user override always wins.
            $po = !empty($data['poId'])
                ? \App\Models\PurchaseOrder::find($data['poId'])
                : null;

            // Create the invoice
            $invoice = SupplierInvoice::create([
                'invoiceNo' => $invoiceNo,
                'vendorInvoiceNo' => $data['vendorInvoiceNo'] 
                    ?? $this->generateVendorInvoiceNumber($data['vendorId']),
                'vendorId' => $data['vendorId'],
                'companyId' => $data['companyId'],
                'poId' => $data['poId'] ?? null,
                'grnId' => $data['grnId'] ?? null,
                'invoiceDate' => $data['invoiceDate'],
                'dueDate' => $data['dueDate'],
                'currency' => $data['currency'] ?? 'BDT',
                'exchangeRate' => $data['exchangeRate'] ?? 1,
                'taxRate' => array_key_exists('taxRate', $data) ? $data['taxRate'] : null,
                'roundAmount' => array_key_exists('roundAmount', $data) ? $data['roundAmount'] : null,
                'freightCharges' => array_key_exists('freightCharges', $data)
                    ? $data['freightCharges'] : ($po->freightCharges ?? 0),
                'otherCharges' => array_key_exists('otherCharges', $data)
                    ? $data['otherCharges'] : ($po->otherCharges ?? 0),
                'deliveryExpense' => array_key_exists('deliveryExpense', $data)
                    ? $data['deliveryExpense'] : ($po->deliveryExpense ?? 0),
                'additionalExpense' => array_key_exists('additionalExpense', $data)
                    ? $data['additionalExpense'] : ($po->additionalExpense ?? 0),
                'additionalExpenseReason' => array_key_exists('additionalExpenseReason', $data)
                    ? $data['additionalExpenseReason'] : ($po->additionalExpenseReason ?? null),
                'poDiscountPercent' => array_key_exists('poDiscountPercent', $data)
                    ? $data['poDiscountPercent'] : ($po->discountPercent ?? 0),
                'poDiscountAmount' => array_key_exists('poDiscountAmount', $data)
                    ? $data['poDiscountAmount'] : ($po->discountAmount ?? 0),
                'unloadBill' => array_key_exists('unloadBill', $data) ? $data['unloadBill'] : 0,
                'paymentType' => $data['paymentType'] ?? null,
                'paymentStatus' => $data['paymentStatus'] ?? 'due',
                'accountHead' => $data['accountHead'] ?? null,
                'paymentHead' => $data['paymentHead'] ?? null,
                'createdBy' => $data['createdBy'],
                'status' => 'draft',
            ]);
            
            // Create invoice items
            if (isset($data['items']) && is_array($data['items'])) {
                $rows = [];
                foreach ($data['items'] as $item) {
                    $normalizedUom = app(UnitConversionService::class)->normalizeLineItem(
    $item,
    isset($item['productId']) ? (int) $item['productId'] : null,
    (int) $invoice->companyId,
    (int) $invoice->vendorId,
    'purchase'
);
$item = array_merge($item, $normalizedUom);
                    // $item = app(UnitConversionService::class)->normalizeLineItem(
                    //     $item,
                    //     isset($item['productId']) ? (int) $item['productId'] : null,
                    //     isset($invoice->companyId) ? (int) $invoice->companyId : (isset($data['companyId']) ? (int) $data['companyId'] : null),
                    //     isset($invoice->vendorId) ? (int) $invoice->vendorId : (isset($data['vendorId']) ? (int) $data['vendorId'] : null),
                    //     'purchase'
                    // );
                    $rows[] = [
                        'productId'              => $item['productId'],
                        'poItemId'               => $item['poItemId'] ?? null,
                        'grnItemId'              => $item['grnItemId'] ?? null,
                        'quantity'               => $item['quantity'],
                        'addQty'                 => $item['addQty'] ?? 0,
                        'deductQty'              => $this->resolveItemDeductQty($item),
                        'uomId'                  => $item['uomId'] ?? null,
                        'conversionFactor'       => (float) ($item['conversionFactor'] ?? 1),
                        'baseQuantity'           => (float) ($item['baseQuantity'] ?? ((float) $item['quantity'] * (float) ($item['conversionFactor'] ?? 1))),
                        'unitPrice'              => $item['unitPrice'],
                        'discount'               => $item['discount'] ?? 0,
                        'discountPercent'        => $item['discountPercent'] ?? 0,
                        'taxRate'                => $item['taxRate'] ?? 0,
                        'roundAmount'            => $item['roundAmount'] ?? 0,
                        'remarks'                => $item['remarks'] ?? null,
                        'deductionType'          => $item['deductionType'] ?? null,
                        'deductionQtyFlat'       => $item['deductionQtyFlat'] ?? null,
                        'deductionQtyPercentage' => $item['deductionQtyPercentage'] ?? null,
                        'isRawMaterial'          => $item['isRawMaterial'] ?? false,
                    ];
                }
                if (!empty($rows)) {
                    $invoice->items()->createMany($rows);
                }
            }
            
            // Load items to calculate totals
            $invoice->load('items');
            $invoice->calculateTotals();
            $this->recalcPoSiblingTotals($invoice);
            
            return $invoice;
        });
    }
    
    /**
     * Create invoice from Goods Receive Note
     */
    // Billing basis per Payment type:
    //  - challan_wise: challan qty recorded at receiving (per chunk) is the
    //    billing basis, so the sum across selected chunks equals the sum of
    //    challanQty across those chunks (each chunk already becomes its own
    //    aggregation bucket in createFromGrns()).
    //  - scale_wise / manual / null: unchanged — accepted/adjusted/
    //    stock-posted/received qty, in that priority order. "Manual"
    //    defaults to this same resolution; items remain editable
    //    afterward via itemOverrides regardless of payment type.
    private function resolveGrnInvoiceQty(object $grnItem, ?float $chunkChallanQty = null, ?string $paymentType = null): float
    {
        $candidates = $paymentType === 'challan_wise'
            ? [
                $chunkChallanQty,
                $grnItem->acceptedQty ?? null,
                $grnItem->adjustedQty ?? null,
                $grnItem->stockPostedQty ?? null,
                $grnItem->receivedQty ?? null,
            ]
            : [
                $grnItem->acceptedQty ?? null,
                $grnItem->adjustedQty ?? null,
                $grnItem->stockPostedQty ?? null,
                $grnItem->receivedQty ?? null,
            ];

        $normalized = array_values(array_filter(array_map(
            static fn ($value) => is_numeric($value) ? (float) $value : null,
            $candidates
        ), static fn ($value) => $value !== null));

        foreach ($normalized as $value) {
            if ($value > 0) {
                return $value;
            }
        }

        return $normalized[0] ?? 0.0;
    }

    /**
     * Back-compat wrapper. Treats a single GRN as a single-chunk merge.
     */
    public function createFromGrn(GoodsReceiveNote $grn, array $data): SupplierInvoice
    {
        if ($grn->parentGrnId !== null) {
            $parent = $grn->parent()->firstOrFail();
            return $this->createFromGrns($parent, [$grn->id], $data);
        }

        $grn->loadMissing('chunks');
        if ($grn->chunks->isNotEmpty()) {
            return $this->createFromGrns(
                $grn,
                $grn->chunks->pluck('id')->all(),
                $data
            );
        }

        return $this->createFromGrns($grn, [$grn->id], $data);
    }

    /**
     * Merge one or more chunk GRNs into a single supplier invoice.
     */
    public function createFromGrns(GoodsReceiveNote $parentGrn, array $childGrnIds, array $data): SupplierInvoice
    {
        return DB::transaction(function () use ($parentGrn, $childGrnIds, $data) {
            if ($parentGrn->parentGrnId !== null) {
                throw ValidationException::withMessages([
                    'parentGrnId' => ['Provided GRN is a chunk; pass its parent GRN id.'],
                ]);
            }

            $childGrnIds = array_values(array_unique(array_map('intval', $childGrnIds)));
            if (empty($childGrnIds)) {
                throw ValidationException::withMessages([
                    'chunkGrnIds' => ['At least one chunk GRN is required.'],
                ]);
            }
            $overridesByGrnItemId = collect($data['itemOverrides'] ?? [])->keyBy('grnItemId');

            $candidates = GoodsReceiveNote::query()
                ->with('items')
                ->whereIn('id', $childGrnIds)
                ->get()
                ->keyBy('id');

            foreach ($childGrnIds as $childId) {
                $chunk = $candidates->get($childId);
                if (!$chunk) {
                    throw ValidationException::withMessages([
                        'chunkGrnIds' => ["Chunk GRN #{$childId} not found."],
                    ]);
                }

                $isItself = (int) $chunk->id === (int) $parentGrn->id;
                $isChildOfParent = (int) $chunk->parentGrnId === (int) $parentGrn->id;
                if (!$isItself && !$isChildOfParent) {
                    throw ValidationException::withMessages([
                        'chunkGrnIds' => ["Chunk GRN #{$childId} does not belong to parent #{$parentGrn->id}."],
                    ]);
                }

                if ($chunk->status !== 'completed') {
                    throw ValidationException::withMessages([
                        'chunkGrnIds' => ["Chunk GRN #{$childId} is not completed yet (status={$chunk->status})."],
                    ]);
                }

                // NOTE: chunks may now be invoiced more than once (partial
                // invoicing). We no longer block reuse of a chunk outright —
                // instead, resolveGrnInvoiceQty() below is reduced by
                // whatever has already been invoiced per GRN item, so a
                // chunk with nothing left to bill simply contributes 0.
            }

            $chunkLogsByGrnId = \App\Models\QcChunkLog::query()
                ->whereIn('id',
                    GoodsReceiveNote::whereIn('id', $childGrnIds)
                        ->whereNotNull('qcChunkLogId')
                        ->pluck('qcChunkLogId')
                )
                ->with(['inspection.details.parameter'])
                ->get()
                ->keyBy('id');

            $chunkLogByGrnId = GoodsReceiveNote::whereIn('id', $childGrnIds)
                ->whereNotNull('qcChunkLogId')
                ->pluck('qcChunkLogId', 'id');

$aggregated = [];
$totalUnloadBill = (float) ($parentGrn->unloadBill ?? 0); // once, not per chunk
$paymentType = $data['paymentType'] ?? null;

foreach ($childGrnIds as $childId) {
    $chunk = $candidates->get($childId);

    $chunkLogId = $chunkLogByGrnId->get($childId);
    $chunkLog   = $chunkLogId ? $chunkLogsByGrnId->get($chunkLogId) : null;
    $chunkChallanQty = $chunkLog && is_numeric($chunkLog->challanQty ?? null)
        ? (float) $chunkLog->challanQty
        : null;

    // QC deduction rules (moisture / fungus / packaging ...) for this chunk
    $chunkDeductionLines = $this->extractQcDeductionLines($chunkLog);

    foreach ($chunk->items as $grnItem) {
        $qty = $this->resolveGrnInvoiceQty($grnItem, $chunkChallanQty, $paymentType);
        if ($qty <= 0) continue;

        $alreadyInvoiced = (float) SupplierInvoiceItem::query()
            ->where('grnItemId', $grnItem->id)
            ->sum('quantity');

        $qty = round($qty - $alreadyInvoiced, 4);
        if ($qty <= 0) continue; // nothing left to bill for this GRN item

        $key = sprintf('%d|%d|%s',
            (int) $grnItem->productId,
            (int) ($grnItem->poItemId ?? 0),
            (string) $grnItem->unitPrice
        );

        // Resolve every QC deduction line into one flat qty for this item.
        // Skipped when part of the item was already invoiced, so a flat
        // deduction is never charged twice across partial invoices.
        $deduction = [];
        if (!empty($chunkDeductionLines) && $alreadyInvoiced <= 0) {
            $flatTotal = 0.0;
            foreach ($chunkDeductionLines as $line) {
                $flatTotal += $line['type'] === 'percentage'
                    ? ($line['pct'] / 100) * $qty
                    : $line['flat'];
            }
            $flatTotal = round($flatTotal, 4);
            if ($flatTotal > 0) {
                $deduction = [
                    'deductionType'          => 'flat',
                    'deductionQtyFlat'       => $flatTotal,
                    'deductionQtyPercentage' => null,
                    '_pctRate'               => null,
                    'deductQty'              => $flatTotal,
                    'isRawMaterial'          => true,
                ];
            }
        }

        $override = $overridesByGrnItemId->get($grnItem->id) ?? [];
        if ($override && (($override['deductionType'] ?? null) !== null || (float) ($override['deductQty'] ?? 0) > 0)) {
            $deduction = [
                'deductionType'          => $override['deductionType'] ?? null,
                'deductionQtyPercentage' => $override['deductionQtyPercentage'] ?? null,
                '_pctRate'               => $override['deductionQtyPercentage'] ?? null,
                'deductQty'              => ($override['deductionType'] ?? null) === 'flat'
                    ? (float) ($override['deductionQtyFlat'] ?? $override['deductQty'] ?? 0)
                    : 0.0,
                'isRawMaterial'          => $deduction['isRawMaterial'] ?? false,
            ];
        }

        if (!isset($aggregated[$key])) {
            $aggregated[$key] = [
                'productId'              => $grnItem->productId,
                'poItemId'               => $grnItem->poItemId,
                'grnItemId'              => $grnItem->id,
                'quantity'               => 0.0,
                'grnQty'                 => 0.0,
                'deductQty'              => 0.0,
                'uomId'                  => $grnItem->uomId,
                'conversionFactor'       => (float) ($grnItem->conversionFactor ?? 1),
                'baseQuantity'           => (float) ($grnItem->baseQuantity ?? ($qty * (float) ($grnItem->conversionFactor ?? 1))),
                'unitPrice'              => (float) ($override['unitPrice'] ?? $grnItem->unitPrice),
                'discount'               => (float) ($override['discount'] ?? 0),
                'discountPercent'        => (float) ($override['discountPercent'] ?? 0),
                'taxRate'                => (float) ($override['taxRate'] ?? 0),
                'roundAmount'            => (float) ($override['roundAmount'] ?? 0),
                'remarks'                => $override['remarks'] ?? $grnItem->remarks ?? null,
                'deductionType'          => $deduction['deductionType'] ?? null,
                'deductionQtyFlat'       => null,
                'deductionQtyPercentage' => $deduction['deductionQtyPercentage'] ?? null,
                'isRawMaterial'          => $deduction['isRawMaterial'] ?? false,
                '_pctRate'               => $deduction['_pctRate'] ?? null,
            ];
        }

        $aggregated[$key]['quantity'] += (float) $qty;
        $aggregated[$key]['grnQty']   += (float) $qty;

        // Flat: accumulate deduction directly
        if (($deduction['deductionType'] ?? null) === 'flat') {
            $aggregated[$key]['deductQty']        += (float) ($deduction['deductQty'] ?? 0);
            $aggregated[$key]['deductionQtyFlat']  = $aggregated[$key]['deductQty'];
        }

        // Percentage: just store the rate; flat equivalent computed in pass 2
        if (($deduction['deductionType'] ?? null) === 'percentage') {
            $aggregated[$key]['_pctRate'] = $deduction['_pctRate'] ?? null;
        }
    }
}

if (empty($aggregated)) {
    throw ValidationException::withMessages([
        'chunkGrnIds' => ['Selected chunk GRNs have no billable quantities to invoice (they may already be fully invoiced).'],
    ]);
}

// PO-level discount and expenses (freight, other charges, delivery
// expense, additional expense, PO discount %/amount) are charged once
// per PO — not once per chunk-invoice. A PO with multiple GRN chunks
// generates multiple supplier invoices over time, so these fields must
// only be applied on the LAST chunk-invoice; otherwise every
// chunk-invoice would re-apply the same freight/discount and the vendor
// would be billed for it repeatedly. "Last" means: after this invoice's
// items are billed, no billable quantity remains across ANY of the
// parent GRN's completed chunks (selected here or not).
$billedInThisInvoiceByGrnItem = [];
foreach ($aggregated as $row) {
    $billedInThisInvoiceByGrnItem[$row['grnItemId']] =
        ($billedInThisInvoiceByGrnItem[$row['grnItemId']] ?? 0.0) + (float) $row['quantity'];
}

$allChunksForParent = GoodsReceiveNote::query()
    ->with('items')
    ->where(function ($q) use ($parentGrn) {
        $q->where('id', $parentGrn->id)
          ->orWhere('parentGrnId', $parentGrn->id);
    })
    ->where('status', 'completed')
    ->get();

$allChunkLogsById = \App\Models\QcChunkLog::query()
    ->whereIn('id', $allChunksForParent->pluck('qcChunkLogId')->filter()->all())
    ->get()
    ->keyBy('id');

$remainingAfterThisInvoice = 0.0;
foreach ($allChunksForParent as $chunk) {
    $chunkLog = $chunk->qcChunkLogId ? $allChunkLogsById->get($chunk->qcChunkLogId) : null;
    $chunkChallanQty = $chunkLog && is_numeric($chunkLog->challanQty ?? null)
        ? (float) $chunkLog->challanQty
        : null;

    foreach ($chunk->items as $grnItem) {
        $qty = $this->resolveGrnInvoiceQty($grnItem, $chunkChallanQty, $paymentType);
        if ($qty <= 0) continue;

        $alreadyInvoiced = (float) SupplierInvoiceItem::query()
            ->where('grnItemId', $grnItem->id)
            ->sum('quantity');

        $billingNow = $billedInThisInvoiceByGrnItem[$grnItem->id] ?? 0.0;

        $remaining = round($qty - $alreadyInvoiced - $billingNow, 4);
        if ($remaining > 0) {
            $remainingAfterThisInvoice += $remaining;
        }
    }
}

$isLastChunkInvoice = $remainingAfterThisInvoice <= 0.0001;

// The client (or a caller bypassing the client, e.g. edit mode) can
// still force these off explicitly with includePoAdjustments:false —
// mirroring includeUnloadBill's override pattern below. It can never
// force them ON for a non-last chunk-invoice; that would reintroduce
// the double-billing this check exists to prevent.
$applyPoAdjustments = $isLastChunkInvoice
    && !(array_key_exists('includePoAdjustments', $data) && !$data['includePoAdjustments']);

// PASS 2 — apply percentage against total accumulated quantity
foreach ($aggregated as $key => &$row) {
    if ($row['deductionType'] === 'percentage' && $row['_pctRate'] !== null) {
        $flat                    = round(($row['_pctRate'] / 100) * $row['quantity'], 4);
        $row['deductQty']        = $flat;
        $row['deductionQtyFlat'] = $flat;
    }
    unset($row['_pctRate']); // remove temp field before DB insert
}
unset($row); // break reference after foreach &$row
            $invoiceNo = $data['invoiceNo'] ?? $this->generateInvoiceNumber();

            // PO's cost/discount fields become this invoice's editable
            // defaults; an explicit value in $data always overrides them.
            $po = $parentGrn->poId
                ? \App\Models\PurchaseOrder::find($parentGrn->poId)
                : null;

            $invoice = SupplierInvoice::create([
                'invoiceNo'      => $invoiceNo,
                'vendorInvoiceNo'=> $data['vendorInvoiceNo'] ?? $this->generateVendorInvoiceNumber($parentGrn->vendorId),
                // The GRN's vendor/company are the defaults, but an explicit
                // client selection (e.g. the user changed Company in the
                // create-invoice form) always wins.
                'vendorId'       => array_key_exists('vendorId', $data) && $data['vendorId']
                    ? (int) $data['vendorId']
                    : $parentGrn->vendorId,
                'companyId'      => array_key_exists('companyId', $data) && $data['companyId']
                    ? (int) $data['companyId']
                    : $parentGrn->companyId,
                'poId'           => $parentGrn->poId,
                'grnId'          => $parentGrn->id,
                'parentGrnId'    => $parentGrn->id,
                'invoiceDate'    => $data['invoiceDate'] ?? now()->toDateString(),
                'dueDate'        => $data['dueDate'] ?? now()->addDays(30)->toDateString(),
                'currency'       => $data['currency'] ?? 'BDT',
                'exchangeRate'   => $data['exchangeRate'] ?? 1,
                'taxRate'        => array_key_exists('taxRate', $data) ? $data['taxRate'] : null,
                'roundAmount'    => array_key_exists('roundAmount', $data) ? $data['roundAmount'] : null,
                // Gated by $applyPoAdjustments: an explicit client value is
                // still honored either way (a user is free to zero these out
                // even on the last chunk, or edit them there), but the PO
                // fallback — and any client value at all when the client
                // didn't explicitly pass one — only applies on the last
                // chunk-invoice. On every earlier chunk-invoice these default
                // to 0 so the same freight/discount isn't billed per chunk.
                'freightCharges' => $applyPoAdjustments && array_key_exists('freightCharges', $data)
                    ? $data['freightCharges']
                    : ($applyPoAdjustments ? ($po->freightCharges ?? 0) : 0),
                'otherCharges' => $applyPoAdjustments && array_key_exists('otherCharges', $data)
                    ? $data['otherCharges']
                    : ($applyPoAdjustments ? ($po->otherCharges ?? 0) : 0),
                'deliveryExpense' => $applyPoAdjustments && array_key_exists('deliveryExpense', $data)
                    ? $data['deliveryExpense']
                    : ($applyPoAdjustments ? ($po->deliveryExpense ?? 0) : 0),
                'additionalExpense' => $applyPoAdjustments && array_key_exists('additionalExpense', $data)
                    ? $data['additionalExpense']
                    : ($applyPoAdjustments ? ($po->additionalExpense ?? 0) : 0),
                'additionalExpenseReason' => $applyPoAdjustments
                    ? (array_key_exists('additionalExpenseReason', $data) ? $data['additionalExpenseReason'] : ($po->additionalExpenseReason ?? null))
                    : null,
                'poDiscountPercent' => $applyPoAdjustments && array_key_exists('poDiscountPercent', $data)
                    ? $data['poDiscountPercent']
                    : ($applyPoAdjustments ? ($po->discountPercent ?? 0) : 0),
                'poDiscountAmount' => $applyPoAdjustments && array_key_exists('poDiscountAmount', $data)
                    ? $data['poDiscountAmount']
                    : ($applyPoAdjustments ? ($po->discountAmount ?? 0) : 0),
                'createdBy'      => $data['createdBy'] ?? auth()->id() ?? 0,
                // Defaults to the parent GRN's unload bill (existing
                // behavior), but an explicit includeUnloadBill:false from
                // the client (e.g. because a sibling chunk-invoice already
                // billed it) overrides that default to 0. NOTE: this key
                // must also be added to CreateInvoiceFromGrnRequest's
                // validation rules or it will be stripped before reaching
                // here — that file wasn't available to update.
                'unloadBill'     => (array_key_exists('includeUnloadBill', $data) && !$data['includeUnloadBill'])
                    ? 0
                    : ($totalUnloadBill > 0 ? $totalUnloadBill : ($parentGrn->unloadBill ?? 0)),
                'paymentType'    => $data['paymentType'] ?? null,
                'paymentStatus'  => $data['paymentStatus'] ?? 'due',
                'accountHead'    => $data['accountHead'] ?? null,
                'paymentHead'    => $data['paymentHead'] ?? null,
                'status'         => 'draft',
            ]);

            $invoice->items()->createMany(array_values($aggregated));

            DB::table('supplier_invoice_grns')->insert(
                collect($childGrnIds)->map(fn ($id) => [
                    'invoiceId'  => $invoice->id,
                    'grnId'      => $id,
                    'created_at' => now(),
                    'updated_at' => now(),
                ])->all()
            );

            $invoice->load('items');
            $invoice->calculateTotals();
            $this->recalcPoSiblingTotals($invoice);

            return $invoice;
        });
    }

    /**
     * Update an existing supplier invoice along with its items
     */
    public function update(SupplierInvoice $invoice, array $data): SupplierInvoice
    {
        if (!in_array($invoice->status, ['draft', 'pending_verification', 'mismatch', 'three_way_match_pending','verified'], true)) {
            throw new \RuntimeException("Invoices in '{$invoice->status}' status cannot be updated.");
        }

        return DB::transaction(function () use ($invoice, $data) {
            $invoice->update([
                'vendorInvoiceNo' => $data['vendorInvoiceNo'] ?? $invoice->vendorInvoiceNo,
                // Previously missing entirely — update() never touched
                // companyId/vendorId, so an invoice kept whatever
                // company/vendor it was created with (typically the
                // originating GRN's) no matter what the form submitted.
                'companyId'       => array_key_exists('companyId', $data) && $data['companyId']
                    ? (int) $data['companyId']
                    : $invoice->companyId,
                'vendorId'        => array_key_exists('vendorId', $data) && $data['vendorId']
                    ? (int) $data['vendorId']
                    : $invoice->vendorId,
                'invoiceDate'     => $data['invoiceDate'] ?? $invoice->invoiceDate,
                'dueDate'         => $data['dueDate'] ?? $invoice->dueDate,
                'currency'        => $data['currency'] ?? $invoice->currency,
                'exchangeRate'    => $data['exchangeRate'] ?? $invoice->exchangeRate,
                'taxRate'         => array_key_exists('taxRate', $data) ? $data['taxRate'] : $invoice->taxRate,
                'roundAmount'     => array_key_exists('roundAmount', $data) ? $data['roundAmount'] : $invoice->roundAmount,
                'paymentType'     => array_key_exists('paymentType', $data) ? $data['paymentType'] : $invoice->paymentType,
                'paymentStatus'   => array_key_exists('paymentStatus', $data) ? $data['paymentStatus'] : $invoice->paymentStatus,
                'accountHead'     => array_key_exists('accountHead', $data) ? $data['accountHead'] : $invoice->accountHead,
                'paymentHead'     => array_key_exists('paymentHead', $data) ? $data['paymentHead'] : $invoice->paymentHead,
                'note'            => $data['note'] ?? $invoice->note,
                'freightCharges' => array_key_exists('freightCharges', $data) ? $data['freightCharges'] : $invoice->freightCharges,
                'otherCharges' => array_key_exists('otherCharges', $data) ? $data['otherCharges'] : $invoice->otherCharges,
                'deliveryExpense' => array_key_exists('deliveryExpense', $data) ? $data['deliveryExpense'] : $invoice->deliveryExpense,
                'additionalExpense' => array_key_exists('additionalExpense', $data) ? $data['additionalExpense'] : $invoice->additionalExpense,
                'additionalExpenseReason' => array_key_exists('additionalExpenseReason', $data) ? $data['additionalExpenseReason'] : $invoice->additionalExpenseReason,
                'poDiscountPercent' => array_key_exists('poDiscountPercent', $data) ? $data['poDiscountPercent'] : $invoice->poDiscountPercent,
                'poDiscountAmount' => array_key_exists('poDiscountAmount', $data) ? $data['poDiscountAmount'] : $invoice->poDiscountAmount,
                // Previously missing entirely — unloadBill could only ever
                // be set once, at createFromGrns() time, and could never be
                // changed (added, removed, or corrected) via update().
                'unloadBill' => array_key_exists('unloadBill', $data) ? $data['unloadBill'] : $invoice->unloadBill,
                'updatedBy'       => Auth::id(),
            ]);

            if (isset($data['items']) && is_array($data['items'])) {
                $invoice->items()->delete();

                $rows = [];
                foreach ($data['items'] as $item) {
                    // $item = app(UnitConversionService::class)->normalizeLineItem(
                    //     $item,
                    //     isset($item['productId']) ? (int) $item['productId'] : null,
                    //     (int) $invoice->companyId,
                    //     (int) $invoice->vendorId,
                    //     'purchase'
                    // );
                    $normalizedUom = app(UnitConversionService::class)->normalizeLineItem(
                        $item,
                        isset($item['productId']) ? (int) $item['productId'] : null,
                        (int) $invoice->companyId,
                        (int) $invoice->vendorId,
                        'purchase'
                    );
                    $item = array_merge($item, $normalizedUom);
                    $rows[] = [
                        'productId'              => $item['productId'],
                        'poItemId'               => $item['poItemId'] ?? null,
                        'grnItemId'              => $item['grnItemId'] ?? null,
                        'quantity'               => $item['quantity'],
                        'addQty'                 => $item['addQty'] ?? 0,        
                        'deductQty'              => $this->resolveItemDeductQty($item),
                        'uomId'                  => $item['uomId'] ?? null,
                        'conversionFactor'       => (float) ($item['conversionFactor'] ?? 1),
                        'baseQuantity'           => (float) ($item['baseQuantity'] ?? ((float) $item['quantity'] * (float) ($item['conversionFactor'] ?? 1))),
                        'unitPrice'              => $item['unitPrice'],
                        'discount'               => $item['discount'] ?? 0,
                        'discountPercent'        => $item['discountPercent'] ?? 0,
                        'taxRate'                => $item['taxRate'] ?? 0,
                        'roundAmount'            => $item['roundAmount'] ?? 0,
                        'remarks'                => $item['remarks'] ?? null,
                        'deductionType'          => $item['deductionType'] ?? null,
                        'deductionQtyFlat'       => $item['deductionQtyFlat'] ?? null,
                        'deductionQtyPercentage' => $item['deductionQtyPercentage'] ?? null,
                        'isRawMaterial'          => $item['isRawMaterial'] ?? false,
                    ];
                }

                if (!empty($rows)) {
                    $invoice->items()->createMany($rows);
                }
            }

            $invoice->load('items');
            $invoice->calculateTotals();
            $this->recalcPoSiblingTotals($invoice);

            return $invoice;
        });
    }

    /**
     * PO-level discount % is charged once (on the "last" chunk-invoice for
     * a PO) but computed against the combined net line total of EVERY
     * invoice tied to that PO (see SupplierInvoice::calculateTotals()'s
     * $poWideLinesNet). That combined figure is only as fresh as whatever
     * subtotal/discountAmount each sibling invoice currently has saved —
     * so editing (or creating) ANY invoice for a PO must re-run
     * calculateTotals() on every OTHER invoice sharing that poId too,
     * otherwise the invoice actually holding the PO discount keeps using
     * a stale combined total from before the edit and the discount ends
     * up effectively applied against its own subtotal alone instead of
     * the whole PO. calculateTotals() only reads persisted columns off
     * siblings (no recursion back into this method), so this is safe to
     * call unconditionally whenever an invoice with a poId changes.
     */
    private function recalcPoSiblingTotals(SupplierInvoice $invoice): void
    {
        if (empty($invoice->poId)) {
            return;
        }

        SupplierInvoice::query()
            ->where('poId', $invoice->poId)
            ->where('id', '!=', $invoice->id)
            ->get()
            ->each(function (SupplierInvoice $sibling) {
                $sibling->load('items');
                $sibling->calculateTotals();
            });
    }

    /**
     * Flatten QC parameterResults into deduction lines.
     * Supports the nested shape  parameterResults[].deductions[]  and the
     * legacy shape with deductionType/deductionQtyFlat on the parameter itself.
     */
    private function extractQcDeductionLines($chunkLog): array
    {
        if (!$chunkLog) return [];

        $params = json_decode(json_encode($chunkLog->parameterResults), true);
        if (!is_array($params)) return [];

        $lines = [];
        foreach ($params as $param) {
            if (!is_array($param)) continue;
            $nested  = $param['deductions'] ?? null;
            $entries = (is_array($nested) && count($nested))
                ? $nested
                : (!empty($param['deductionType']) ? [$param] : []);

            foreach ($entries as $d) {
                $type = $d['deductionType'] ?? null;
                if (empty($type)) continue;
                // Packaging deductions are excluded — only moisture / fungus
                // (QC quality) deductions reduce the billable qty.
                if (($d['source'] ?? null) === 'packaging') continue;

                $pct  = (float) ($d['deductionQtyPercentage'] ?? 0);
                $flat = (float) ($d['deductionQtyFlat'] ?? 0);
                if (($type === 'percentage' ? $pct : $flat) <= 0) continue;

                $lines[] = [
                    'type'  => $type === 'percentage' ? 'percentage' : 'flat',
                    'pct'   => $pct,
                    'flat'  => $flat,
                    'label' => ($d['source'] ?? null) === 'packaging'
                        ? 'Packaging'
                        : ($param['parameterName'] ?? 'QC deduction'),
                ];
            }
        }
        return $lines;
    }

    private function resolveItemDeductQty(array $item): float
{
    $type = $item['deductionType'] ?? null;
    $qty  = (float) ($item['quantity'] ?? 0);

    if ($type === 'flat') {
        return (float) ($item['deductionQtyFlat'] ?? $item['deductQty'] ?? 0);
    }

    if ($type === 'percentage') {
        $rate = (float) ($item['deductionQtyPercentage'] ?? 0);
        return round(($rate / 100) * $qty, 4);
    }

    // No deduction type — trust whatever deductQty was sent
    return (float) ($item['deductQty'] ?? 0);
}
    
    /**
     * Generate a unique invoice number
     */
    private function generateInvoiceNumber(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "INV-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = SupplierInvoice::withTrashed()
                ->where('invoiceNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->invoiceNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
        });
    }

    
    /**
     * Verify the invoice
     */
    public function verify(SupplierInvoice $invoice, int $userId): SupplierInvoice
    {
        if (!in_array($invoice->status, ['draft', 'pending_verification'], true)) {
            throw new RuntimeException('Only draft invoices can be verified.');
        }

        $invoice->update([
            'status' => 'verified',
            'verifiedBy' => $userId,
            'verifiedAt' => now(),
        ]);

        return $invoice->fresh(['items.product', 'vendor', 'purchaseOrder', 'grn', 'payableSchedule']);
    }
    
    /**
     * Approve the invoice
     */
    public function approve(SupplierInvoice $invoice, int $userId): SupplierInvoice
    {
        $matchEnabled = (bool) config('scm_workflow.supplier_invoice_three_way_match_enabled', false);
        $allowedStatuses = $matchEnabled
            ? ['matched']
            : ['matched', 'verified', 'mismatch', 'three_way_match_pending'];

        if (!in_array($invoice->status, $allowedStatuses, true)) {
            throw new RuntimeException(
                $matchEnabled
                    ? 'Only matched invoices can be approved.'
                    : 'Only matched, verified, mismatch, or three-way-match-pending invoices can be approved.',
            );
        }

        return DB::transaction(function () use ($invoice, $userId) {
            $invoice->update([
                'status' => 'approved',
                'approvedBy' => $userId,
                'approvedAt' => now(),
            ]);

            // PCNS: the outbox row commits with the approval (and rolls back
            // with it when the Sales ledger posting in the same transaction fails).
            $eventKey = \App\Pcns\Events::key('supplier_invoice.approved');
            if (\App\Pcns\Outbox::enabled($eventKey)) {
                $record = \App\Pcns\Events::supplierInvoice($invoice->id);
                if ($record) {
                    \App\Pcns\Outbox::emit($eventKey, $record);
                }
            }

            return $invoice->fresh(['items.product', 'vendor', 'purchaseOrder', 'grn', 'payableSchedule']);
        });
    }

    /**
     * Cancel the invoice. Allowed any time before it has been approved —
     * once approved (or beyond: scheduled/partially paid/fully paid), it
     * can no longer be cancelled from here.
     */
    public function cancel(SupplierInvoice $invoice, int $userId): SupplierInvoice
    {
        $nonCancellableStatuses = [
            'approved', 'scheduled_for_payment', 'partially_paid', 'fully_paid', 'cancelled',
        ];

        if (in_array($invoice->status, $nonCancellableStatuses, true)) {
            throw new RuntimeException(
                'This invoice can no longer be cancelled once it has been approved.',
            );
        }

        $invoice->update([
            'status' => 'cancelled',
            'updatedBy' => $userId,
        ]);

        return $invoice->fresh(['items.product', 'vendor', 'purchaseOrder', 'grn', 'payableSchedule']);
    }

    /**
     * Delete the invoice. Only draft invoices — anything past draft has
     * already entered the verification/approval workflow and should be
     * cancelled instead of removed.
     */
    public function delete(SupplierInvoice $invoice): void
    {
        if ($invoice->status !== 'draft') {
            throw new RuntimeException('Only draft invoices can be deleted. Cancel it instead.');
        }

        DB::transaction(function () use ($invoice) {
            $invoice->items()->delete();
            $invoice->delete();
        });
    }

    public function scheduleForPayment(SupplierInvoice $invoice): SupplierInvoice
    {
        if (!in_array($invoice->status, ['approved', 'scheduled_for_payment'], true)) {
            throw new RuntimeException('Only approved invoices can be scheduled for payment.');
        }

        $invoice->loadMissing('grn', 'payableSchedule');

        $schedule = $this->paymentDateService->createOrUpdateSchedule($invoice);
        $schedule->update([
            'plannedPaymentDate' => $schedule->plannedPaymentDate ?? $schedule->calculatedDueDate,
            'status' => 'approved',
        ]);

        $invoice->update(['status' => 'scheduled_for_payment']);

        return $invoice->fresh(['items.product', 'vendor', 'purchaseOrder', 'grn', 'payableSchedule', 'paymentPriority']);
    }

    public function recordPayment(SupplierInvoice $invoice, array $data, ?int $userId = null): SupplierInvoice
    {
        if (!in_array($invoice->status, ['scheduled_for_payment', 'partially_paid'], true)) {
            throw new RuntimeException('Only scheduled or partially paid invoices can record payments.');
        }

        $amount = round((float) ($data['amount'] ?? 0), 2);

        if ($userId !== null) {
            $approver = User::query()->find($userId);
            $resolvedCapability = $approver
                ? $this->approvalCapabilityService->resolveUserCapability(
                    $approver,
                    ApprovalCapabilityService::VENDOR_PAYMENT_APPROVAL_LIMIT,
                    (int) $invoice->companyId,
                )
                : null;

            if ($approver && !((bool) ($approver->isSuperAdmin ?? false)) && !$resolvedCapability) {
                throw ValidationException::withMessages([
                    'amount' => ['No active vendor payment approval capability is configured for this company on your account.'],
                ]);
            }

            $limit = $resolvedCapability['isBypassed'] ?? false
                ? null
                : ($resolvedCapability['value'] ?? null);

            if ($approver && $limit !== null && $amount - (float) $limit > 0.0001) {
                throw ValidationException::withMessages([
                    'amount' => [sprintf(
                        'This payment exceeds your vendor payment approval limit of %.2f.',
                        (float) $limit
                    )],
                ]);
            }
        }

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => ['Payment amount must be greater than zero.'],
            ]);
        }

        if ($amount - (float) $invoice->balanceAmount > 0.0001) {
            throw ValidationException::withMessages([
                'amount' => ['Payment amount cannot exceed the remaining balance.'],
            ]);
        }

        $paidAmount = round((float) $invoice->paidAmount + $amount, 2);
        $balanceAmount = round(
            (float) $invoice->grandTotal
            - $paidAmount
            - (float) $invoice->advanceAdjusted
            - (float) $invoice->creditNoteAdjusted
            + (float) $invoice->debitNoteAmount,
            2
        );

        if (abs($balanceAmount) < 0.01) {
            $balanceAmount = 0.0;
        }

        $invoice->forceFill([
            'paidAmount' => $paidAmount,
            'balanceAmount' => $balanceAmount,
        ])->save();

        $invoice->refresh();
        $invoice->load('payableSchedule', 'paymentPriority');

        $fullyPaid = (float) $invoice->balanceAmount <= 0.009;
        $status = $fullyPaid ? 'fully_paid' : 'partially_paid';

        $invoice->update(['status' => $status]);

        if ($invoice->payableSchedule) {
            $invoice->payableSchedule->update([
                'status' => $fullyPaid ? 'paid' : 'approved',
                'plannedPaymentDate' => $invoice->payableSchedule->plannedPaymentDate ?? $invoice->payableSchedule->calculatedDueDate,
            ]);
        }

        if ($fullyPaid && $invoice->paymentPriority) {
            $invoice->paymentPriority->update([
                'manualPriority' => null,
                'isPinned' => false,
                'prioritySource' => 'auto',
                'reason' => null,
                'effectiveFrom' => null,
                'effectiveTo' => null,
                'isActive' => false,
                'setAt' => now(),
            ]);
        }

        return $invoice->fresh(['items.product', 'vendor', 'purchaseOrder', 'grn', 'payableSchedule', 'paymentPriority']);
    }

    public function postToAccounting(SupplierInvoice $invoice, int $userId): SupplierInvoice
    {
        if ((bool) $invoice->isPosted) {
            throw new RuntimeException('This invoice is already posted to accounting.');
        }

        if (!in_array($invoice->status, ['approved', 'scheduled_for_payment', 'partially_paid', 'fully_paid'], true)) {
            throw new RuntimeException('Only approved or payable invoices can be posted to accounting.');
        }

        $invoice->update([
            'isPosted' => true,
            'postedAt' => now(),
            'postedBy' => $userId,
        ]);

        return $invoice->fresh(['items.product', 'vendor', 'purchaseOrder', 'grn', 'payableSchedule', 'paymentPriority']);
    }

    public static function generateInvoiceNo(): string
    {
        $latestId = self::max('id') ?? 0;
        $nextId = $latestId + 1;
        return 'INV' . date('y') . str_pad($nextId, 5, '0', STR_PAD_LEFT);
    }

    private function generateVendorInvoiceNumber(int $vendorId): string
    {
        $year = now()->format('y');   
        $month = now()->format('m');  
        $prefix = "VIN-{$year}{$month}{$vendorId}";

        $last = SupplierInvoice::withTrashed()
            ->where('vendorId', $vendorId)
            ->where('vendorInvoiceNo', 'like', "{$prefix}%")
            ->lockForUpdate()
            ->orderByDesc('vendorInvoiceNo')
            ->first();

        $sequence = $last
            ? intval(substr($last->vendorInvoiceNo, strlen($prefix))) + 1
            : 1;

        return $prefix . str_pad($sequence, 2, '0', STR_PAD_LEFT);
    }
}