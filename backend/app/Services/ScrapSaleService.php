<?php

namespace App\Services;

use App\Models\AccountLedgerName;
use App\Models\BankList;
use App\Models\Company;
use App\Models\Product;
use App\Models\QuarantineEntry;
use App\Models\ScrapSale;
use App\Models\ScrapSaleItem;
use App\Models\ScrapSaleReturnItem;
use App\Models\Stock;
use App\Models\Transaction;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ScrapSaleService
{
    public function __construct(
        private AccountsDebitService $accountDebitService,
        private AccountsCreditService $accountCreditService,
        private StockReturnDestinationService $returnDestinationService,
    ) {}

    /**
     * Create a scrap sale with items.
     */
    public function create(array $data): ScrapSale
    {
        return DB::transaction(function () use ($data) {
            $items = $data['items'] ?? [];
            $buyerPayload = $this->resolveBuyerPayload($data);

            if (count($items) === 0) {
                throw ValidationException::withMessages([
                    'items' => ['At least one item is required.'],
                ]);
            }

            $company = Company::findOrFail($data['companyId']);
            
            $quarantineEntryIds = $data['quarantineEntryIds'] ?? [];

            if (!is_array($quarantineEntryIds)) {
                $quarantineEntryIds = [$quarantineEntryIds];
            }

            $quarantineEntryIds = collect($quarantineEntryIds)
                ->filter(fn ($id) => $id !== null && $id !== '')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();

            $saleTotalAmount = round((float) $data['saleTotalAmount'], 2);    

            $sale = ScrapSale::query()->create([
                'saleNo'             => $this->generateSaleNo(),
                'companyId'          => $data['companyId'],
                'disposalId'         => $data['disposalId'] ?? null,
                 // Primary quarantine entry
                'quarantineEntryId'  => $quarantineEntryIds[0] ?? null,

                // All selected quarantine entries
                'quarantineEntryIds' => $quarantineEntryIds ?: null,
                'buyerId'            => $buyerPayload['buyerId'],
                'buyerName'          => $buyerPayload['buyerName'],
                'buyerContact'       => $buyerPayload['buyerContact'],
                'wastageDealerId'    => $buyerPayload['wastageDealerId'],
                'wastageDealerCode'  => $buyerPayload['wastageDealerCode'],
                'saleDate'           => $data['saleDate'] ?? now()->toDateString(),
                'description'        => $data['description'] ?? null,
                'remarks'            => $data['remarks'] ?? null,
                'status'             => 'draft',
                'paymentStatus'      => 'pending',
                'saleTotalAmount' => $saleTotalAmount,
                'receivedAmount'     => 0,
                'pendingAmount'      => 0,
                'createdBy'          => $data['createdBy'],
            ]);

            foreach ($items as $itemData) {
                $quantity  = (float) ($itemData['quantity'] ?? 0);
                $unitPrice = (float) ($itemData['unitPrice'] ?? 0);

                if ($quantity <= 0) {
                    throw ValidationException::withMessages([
                        'quantity' => ['Each item must have a quantity greater than zero.'],
                    ]);
                }

                $sale->items()->create([
                    'disposalItemId' => $itemData['disposalItemId'] ?? null,
                    'productId'      => $itemData['productId'],
                    'quantity'       => $quantity,
                    'uomId'          => app(UomResolverService::class)->resolveUomId(
                        $itemData['uomId'] ?? null,
                        $itemData['uom'] ?? null,
                        (int) $itemData['productId'],
                        (int) $sale->companyId
                    ),
                    'conversionFactor' => (float) ($itemData['conversionFactor'] ?? 1),
                    'baseQuantity'   => (float) (($itemData['quantity'] ?? 0) * (float) ($itemData['conversionFactor'] ?? 1)),
                    'unitPrice'      => $unitPrice,
                    'totalAmount'    => $quantity * $unitPrice,
                    'batchNo'        => $itemData['batchNo'] ?? null,
                    'remarks'        => $itemData['remarks'] ?? null,
                ]);
            }

            $sale->calculateTotals();

           return $sale->fresh(['items.product', 'items.unit', 'buyer', 'company']);

        });
    }

    /**
     * Create a scrap sale from quarantine items decided as "scrap".
     */
    public function createFromQuarantine(QuarantineEntry $entry, array $data): ScrapSale
    {
        $scrapItems = $entry->items()->where('decision', 'scrap')->get();

        if ($scrapItems->isEmpty()) {
            throw ValidationException::withMessages([
                'quarantine' => ['No items in this quarantine entry are marked for scrap.'],
            ]);
        }

        $items = $scrapItems->map(function ($qi) {
            return [
                'productId' => $qi->productId,
                'quantity'  => (float) $qi->decisionQty,
                'uomId'     => $qi->uomId,
                'conversionFactor' => (float) ($qi->conversionFactor ?? 1),
                'baseQuantity' => (float) ((float) $qi->decisionQty * (float) ($qi->conversionFactor ?? 1)),
                'unitPrice' => 0, // Operator sets scrap unit price
                'batchNo'   => $qi->batchNo,
            ];
        })->all();

        return $this->create(array_merge($data, [
            'companyId'         => $entry->companyId,
            'quarantineEntryId' => $entry->id,
             'quarantineEntryIds' => [$entry->id],
            'items'             => $items,
        ]));
    }

    public function update(ScrapSale $sale, array $data): ScrapSale
    {
        $this->ensureDraft($sale, 'Only draft scrap sales can be updated.');

        $buyerPayload = $this->resolveBuyerPayload($data, $sale);
        $quarantineEntryIds = $data['quarantineEntryIds'] ?? [];

        if (!is_array($quarantineEntryIds)) {
            $quarantineEntryIds = [$quarantineEntryIds];
        }

        $quarantineEntryIds = collect($quarantineEntryIds)
            ->filter(fn ($id) => $id !== null && $id !== '')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();

        $saleTotalAmount = round((float) ($data['saleTotalAmount'] ?? $sale->saleTotalAmount ?? $sale->totalAmount), 2);

        $sale->update(array_merge(
            collect($data)->only(['companyId', 'saleDate', 'description', 'remarks'])->all(),
            $buyerPayload,
            [
                'quarantineEntryId'  => $quarantineEntryIds[0] ?? null,
                'quarantineEntryIds' => $quarantineEntryIds ?: null,
                'saleTotalAmount'    => $saleTotalAmount,
                'pendingAmount'      => max(0, $saleTotalAmount - (float) $sale->receivedAmount),
            ]
        ));

         return $sale->fresh(['items.product', 'items.unit', 'buyer', 'quarantineEntry.sector', 'company']);
    }

    public function delete(ScrapSale $sale): bool
    {
        $this->ensureDraft($sale, 'Only draft scrap sales can be deleted.');

        return $sale->delete();
    }

    /* ---------- item management ---------- */

    public function addItem(ScrapSale $sale, array $data): ScrapSaleItem
    {
        $this->ensureDraft($sale, 'Items can only be added to draft scrap sales.');

        $quantity  = (float) ($data['quantity'] ?? 0);
        $unitPrice = (float) ($data['unitPrice'] ?? 0);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        $item = $sale->items()->create([
            'disposalItemId' => $data['disposalItemId'] ?? null,
            'productId'      => $data['productId'],
            'quantity'       => $quantity,
            'uomId'          => app(UomResolverService::class)->resolveUomId(
                $data['uomId'] ?? null,
                $data['uom'] ?? null,
                (int) $data['productId'],
                (int) $sale->companyId
            ),
            'conversionFactor' => (float) ($data['conversionFactor'] ?? 1),
            'baseQuantity'   => (float) (($data['quantity'] ?? 0) * (float) ($data['conversionFactor'] ?? 1)),
            'unitPrice'      => $unitPrice,
            'totalAmount'    => $quantity * $unitPrice,
            'batchNo'        => $data['batchNo'] ?? null,
            'remarks'        => $data['remarks'] ?? null,
        ]);

        $sale->calculateTotals();

        return $item->fresh(['product', 'unit']);  
    }

    public function updateItem(ScrapSale $sale, ScrapSaleItem $item, array $data): ScrapSaleItem
    {
        $this->ensureDraft($sale, 'Items can only be updated on draft scrap sales.');

        $quantity  = (float) ($data['quantity'] ?? $item->quantity);
        $unitPrice = (float) ($data['unitPrice'] ?? $item->unitPrice);

        $item->update([
            'productId'  => $data['productId'] ?? $item->productId,
            'quantity'   => $quantity,
            'uomId'      => app(UomResolverService::class)->resolveUomId(
                $data['uomId'] ?? null,
                $data['uom'] ?? null,
                (int) ($data['productId'] ?? $item->productId),
                (int) $sale->companyId
            ) ?? $item->uomId,
            'conversionFactor' => (float) ($data['conversionFactor'] ?? $item->conversionFactor ?? 1),
            'baseQuantity' => (float) (($data['quantity'] ?? $item->quantity ?? 0) * (float) ($data['conversionFactor'] ?? $item->conversionFactor ?? 1)),
            'unitPrice'  => $unitPrice,
            'totalAmount'=> $quantity * $unitPrice,
            'batchNo'    => $data['batchNo'] ?? $item->batchNo,
            'remarks'    => $data['remarks'] ?? $item->remarks,
        ]);

        $sale->calculateTotals();

       return $item->fresh(['product', 'unit']);  
    }

    public function removeItem(ScrapSale $sale, ScrapSaleItem $item): bool
    {
        $this->ensureDraft($sale, 'Items can only be removed from draft scrap sales.');

        $deleted = $item->delete();

        if ($deleted) {
            $sale->calculateTotals();
        }

        return $deleted;
    }

    /* ---------- workflow actions ---------- */

    public function confirm(ScrapSale $sale): ScrapSale
    {
        $this->ensureDraft($sale, 'Only draft scrap sales can be confirmed.');

        if ($sale->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one item before confirming.'],
            ]);
        }

        $sale->update(['status' => 'confirmed']);

        // Post to the sales (SCM Accounts) wastage dealer ledger right away so the UI can
        // report the outcome. Best-effort: a sales-side failure never rolls back the confirm;
        // it is retried in the background instead (same pattern as the vendor/invoice sync).
        try {
            $sync = app(\App\Services\ScrapSaleSalesSyncService::class)->synced($sale->fresh());

            if (!($sync['ok'] ?? false) && !($sync['skipped'] ?? false)) {
                \App\Jobs\SyncScrapSaleToSalesJob::dispatch((int) $sale->id, 2)
                    ->delay(now()->addSeconds(\App\Jobs\SyncScrapSaleToSalesJob::RETRY_DELAY_SECONDS));
            }
        } catch (\Throwable $exception) {
            // Never let the sales sync break a confirm that already succeeded locally.
            \Illuminate\Support\Facades\Log::warning('Scrap sale confirm: sales sync threw', [
                'scrap_sale_id' => $sale->id,
                'error' => $exception->getMessage(),
            ]);

            $sync = [
                'ok' => false,
                'skipped' => false,
                'message' => 'Sales sync failed: ' . $exception->getMessage(),
                'ledger_id' => null,
            ];
        }

        $fresh = $sale->fresh(['items.product', 'buyer']);
        $fresh->setAttribute('sales_sync', $sync);

        return $fresh;
    }

    public function markDelivered(ScrapSale $sale): ScrapSale
    {
        if ($sale->status !== 'confirmed') {
            throw ValidationException::withMessages([
                'status' => ['Only confirmed scrap sales can be marked as delivered.'],
            ]);
        }

        return DB::transaction(function () use ($sale) {
            // Re-check under a row lock so a double click can never deduct twice.
            $sale = ScrapSale::query()->lockForUpdate()->findOrFail($sale->id);

            if ($sale->status !== 'confirmed') {
                throw ValidationException::withMessages([
                    'status' => ['Only confirmed scrap sales can be marked as delivered.'],
                ]);
            }

            $this->deductQuarantineStock($sale);
            // Same DB transaction: no delivered sale with active tracked serials.
            app(QuarantineSerialFlowService::class)->scrapDelivered($sale->fresh('items'));

            $sale->update(['status' => 'delivered']);

            return $sale->fresh(['items.product', 'buyer']);
        });
    }

    /**
     * Take the sold quantity out of the quarantine pool (FIFO by stock id).
     *
     * A scrap sale can span several quarantine entries from different sectors. Each sale line carries
     * "From QRN-xxxx" in its remarks, so the line is taken from that entry's sector (source sector
     * first, then the entry's quarantine sector). Lines without that marker fall back to every sector
     * on the sale. Throws if any line cannot be fully covered, which rolls back the whole delivery.
     */
    private function deductQuarantineStock(ScrapSale $sale): void
    {
        $entryIds = collect($sale->quarantineEntryIds ?? [])
            ->push($sale->quarantineEntryId)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        $entries = QuarantineEntry::query()
            ->whereIn('id', $entryIds)
            ->get(['id', 'entryNo', 'companyId', 'sectorId', 'quarantineSectorId']);

        if ($entries->isEmpty()) {
            throw ValidationException::withMessages([
                'status' => ['A quarantine entry must be linked to deduct quarantine stock.'],
            ]);
        }

        $entriesByNo = $entries->keyBy('entryNo');

        // Every sector this sale touches: last-resort search area when a line's own entry sector has no stock.
        $saleSectorIds = $entries
            ->flatMap(fn ($entry) => [$entry->sectorId, $entry->quarantineSectorId])
            ->filter()->map(fn ($id) => (int) $id)->unique()->values();

        foreach ($sale->items()->with('product:id,productName')->get() as $item) {
            $conversionFactor = (float) ($item->conversionFactor ?: 1);
            if ($conversionFactor <= 0) {
                $conversionFactor = 1;
            }

            $remainingBase = (float) $item->quantity * $conversionFactor;

            if ($remainingBase <= 0.0001) {
                continue;
            }

            $lineEntry = preg_match('/QRN-[A-Za-z0-9]+/', (string) $item->remarks, $m)
                ? $entriesByNo->get($m[0])
                : null;

            $matchEntries = $lineEntry ? collect([$lineEntry]) : $entries;

            $primarySectorIds = $matchEntries->pluck('sectorId')
                ->filter()->map(fn ($id) => (int) $id)->unique()->values();

            $candidateSectorIds = $matchEntries
                ->flatMap(fn ($entry) => [$entry->sectorId, $entry->quarantineSectorId])
                ->filter()->map(fn ($id) => (int) $id)->unique()->values();

            if ($candidateSectorIds->isEmpty()) {
                throw ValidationException::withMessages([
                    'status' => ['A source sector must be available to deduct quarantine stock.'],
                ]);
            }

            $freeQty = fn (Stock $stock) => $this->freeQuarantineQty($stock);

            $stocks = $this->lockQuarantineRows(
                $candidateSectorIds,
                $primarySectorIds,
                $saleSectorIds,
                (int) $item->productId,
                $item->batchNo,
                $remainingBase
            );

            $availableTotal = (float) $stocks->sum($freeQty);

            if ($availableTotal + 0.0001 < $remainingBase) {
                $name = $item->product?->productName ?? "item #{$item->id}";

                throw ValidationException::withMessages([
                    'status' => ["Not enough quarantined stock to deliver {$name}. Available: {$availableTotal}, required: {$remainingBase}. "
                        . $this->quarantineShortageDetail((int) $item->productId, $candidateSectorIds, $item->batchNo)],
                ]);
            }

            foreach ($stocks as $stock) {
                if ($remainingBase <= 0.0001) {
                    break;
                }

                $take = min($remainingBase, $freeQty($stock));

                if ($take <= 0) {
                    continue;
                }

                $this->consumeQuarantineRow($stock, $take, $sale);

                $remainingBase -= $take;
            }
        }
    }

    /**
     * Take `$qty` out of one locked quarantine-pool row and write the matching ledger row.
     */
    private function consumeQuarantineRow(Stock $stock, float $qty, ScrapSale $sale): void
    {
        $unitCost = (float) ($stock->unitCost ?? 0);
        $quantityBefore = (float) $stock->quantity;

        $valueMoved = $qty * $unitCost;

        $bookPerUnit = $quantityBefore > 0
            ? (float) ($stock->bookValue ?? $stock->totalValue) / $quantityBefore
            : $unitCost;

        $bookMoved = $bookPerUnit * $qty;

        $stock->quantity = max(0, $quantityBefore - $qty);
        $stock->totalValue = max(0, (float) $stock->totalValue - $valueMoved);

        if ($stock->bookValue !== null) {
            $stock->bookValue = max(0, (float) $stock->bookValue - $bookMoved);
        }

        $stock->lastMovementAt = now();
        $stock->lastMovementType = 'recheck_out';
        $stock->save();

        // Pool-aware ledger write: a quarantine-pool row does not move the live running balance.
        app(StockLedgerService::class)->recordTransaction([
            'referenceNo'     => $sale->saleNo,
            'transactionType' => 'recheck_out',
            'productId'       => $stock->productId,
            'sectorId'        => $stock->sectorId,
            'companyId'       => $stock->companyId,
            'stockId'         => $stock->id,
            'stockPool'       => Stock::POOL_QUARANTINE,
            'transactionDate' => now(),
            'inQty'           => 0,
            'outQty'          => $qty,
            'unitCost'        => $unitCost,
            'batchNo'         => $stock->batchNo,
            'lotNo'           => $stock->lotNo,
            'serialNo'        => $stock->serialNo,
            'documentType'    => ScrapSale::class,
            'documentId'      => $sale->id,
        ]);
    }

    /** Quarantine-pool rows keep their quantity in `quantity`; the `availableQty` column is 0 for them. */
    private function freeQuarantineQty(Stock $stock): float
    {
        return max(0.0, (float) $stock->quantity - (float) $stock->reservedQty);
    }

    /**
     * Lock the quarantine-pool rows that can cover `$needBase`, oldest first.
     * Tier 1: the given sectors (primary/source sectors first). Tier 2, only if tier 1 is short:
     * any other sector of the same company(ies). Matches the batch when one is given.
     */
    private function lockQuarantineRows(
        Collection $sectorIds,
        Collection $primarySectorIds,
        Collection $fallbackSectorIds,
        int $productId,
        ?string $batchNo,
        float $needBase
    ): Collection {
        // No company filter on purpose: stock rows do not reliably carry the same company as the sale or
        // the quarantine entry. A quarantine row is identified by product + sector + pool (+ batch).
        $rows = fn () => Stock::query()
            ->where('productId', $productId)
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->where('quantity', '>', 0)
            ->orderBy('id');

        // The batch on an entry/sale line is a preference: quarantine rows are often batchless or carry a
        // different batch number, so exact-batch rows are used first and other batches only top up.
        $batchRank = fn (Stock $stock) => ($batchNo && (string) $stock->batchNo === (string) $batchNo) ? 0 : 1;

        // 1) the line's own entry sector(s), source sector first
        $stocks = $rows()
            ->whereIn('sectorId', $sectorIds)
            ->lockForUpdate()
            ->get()
            ->sortBy(fn (Stock $stock) => [
                $batchRank($stock),
                $primarySectorIds->contains((int) $stock->sectorId) ? 0 : 1,
                $stock->id,
            ])
            ->values();

        // 2) still short: the other sectors this sale touches
        if ((float) $stocks->sum(fn (Stock $stock) => $this->freeQuarantineQty($stock)) + 0.0001 < $needBase) {
            $others = $rows()
                ->whereIn('sectorId', $fallbackSectorIds)
                ->whereNotIn('id', $stocks->pluck('id'))
                ->lockForUpdate()
                ->get()
                ->sortBy(fn (Stock $stock) => [$batchRank($stock), $stock->id])
                ->values();

            $stocks = $stocks->concat($others)->values();
        }

        return $stocks;
    }

    private function saleSectorIds(ScrapSale $sale): Collection
    {
        return QuarantineEntry::query()
            ->whereIn('id', $this->entryIdsFor($sale))
            ->get(['id', 'sectorId', 'quarantineSectorId'])
            ->flatMap(fn ($entry) => [$entry->sectorId, $entry->quarantineSectorId])
            ->filter()->map(fn ($id) => (int) $id)->unique()->values();
    }

    /** Where quarantined stock for a product actually sits, to make company/sector/batch mismatches obvious. */
    private function quarantineShortageDetail(int $productId, Collection $sectorIds, ?string $batchNo): string
    {
        $found = Stock::query()
            ->where('productId', $productId)
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->where('quantity', '>', 0)
            ->get(['id', 'companyId', 'sectorId', 'batchNo', 'quantity'])
            ->map(fn (Stock $row) => "stock #{$row->id} (company {$row->companyId}, sector {$row->sectorId}, batch "
                . ($row->batchNo ?: '-') . ", qty {$row->quantity})")
            ->implode('; ');

        return 'Looked in sector(s) ' . ($sectorIds->implode('/') ?: '-') . ($batchNo ? ", preferred batch {$batchNo}" : '')
            . '. Quarantined stock found for this product: ' . ($found ?: 'none') . '.';
    }

    private function entryIdsFor(ScrapSale $sale): Collection
    {
        return collect($sale->quarantineEntryIds ?? [])
            ->push($sale->quarantineEntryId)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();
    }

    /**
     * Record payment and post the accounting entry through Transaction rows.
     */
    public function recordPayment(ScrapSale $sale, float $amount, int $userId, array $paymentData = []): ScrapSale
    {
        if (!in_array($sale->status, ['confirmed', 'delivered'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Payment can only be recorded on confirmed or delivered sales.'],
            ]);
        }

        if ($amount <= 0) {
            throw ValidationException::withMessages([
                'amount' => ['Payment amount must be greater than zero.'],
            ]);
        }

        // $remainingAmount = max(0, (float) $sale->totalAmount - (float) $sale->receivedAmount);
        // if ($remainingAmount > 0 && $amount - $remainingAmount > 0.0001) {
        //     throw ValidationException::withMessages([
        //         'amountReceived' => ['Payment amount cannot exceed the remaining balance.'],
        //     ]);
        // }

        $payableAmount   = (float) ($sale->saleTotalAmount ?? $sale->totalAmount);
        $remainingAmount = max(0, $payableAmount - (float) $sale->receivedAmount);

        if ($remainingAmount <= 0.0001) {
            throw ValidationException::withMessages([
                'amountReceived' => ['This sale has no remaining balance.'],
            ]);
        }

        if ($amount - $remainingAmount > 0.0001) {
            throw ValidationException::withMessages([
                'amountReceived' => ['Payment amount cannot exceed the remaining balance (' . number_format($remainingAmount, 2) . ').'],
            ]);
        }

        $paymentMethod = strtolower((string) ($paymentData['paymentMethod'] ?? 'cash'));
        $paymentDate = (string) ($paymentData['paymentDate'] ?? now()->toDateString());
        $paymentReference = $paymentData['paymentReference'] ?? null;
        $bankId = isset($paymentData['bankId']) && $paymentData['bankId'] !== '' ? (int) $paymentData['bankId'] : null;
        $revenueLedgerId = isset($paymentData['revenueLedgerId']) && $paymentData['revenueLedgerId'] !== '' ? (int) $paymentData['revenueLedgerId'] : null;

        return DB::transaction(function () use ($sale, $amount, $userId, $paymentMethod, $paymentDate, $paymentReference, $bankId, $revenueLedgerId) {
            $paymentLedger = $this->resolvePaymentLedger($sale, $paymentMethod, $bankId);
            $revenueLedger = $this->resolveRevenueLedger($sale, $revenueLedgerId);

            $newReceived = (float) $sale->receivedAmount + $amount;
            $totalAmount = (float) ($sale->saleTotalAmount ?? $sale->totalAmount);
            $pending     = max(0, $totalAmount - $newReceived);

            $voucherNo = $this->generatePaymentVoucherNo($sale);
            $voucherType = 'ScrapSalePayment';
            $note = $this->buildPaymentNote($sale, $paymentMethod, $paymentReference);

            $this->accountDebitService->setDebitData(
                chartOfHeadId: (int) $paymentLedger->id,
                companyId: (int) $sale->companyId,
                voucherNo: $voucherNo,
                voucherType: $voucherType,
                voucherDate: $paymentDate,
                note: $note,
                debit: $amount,
                createdBy: $userId,
            );

            $this->accountCreditService->setCreditData(
                chartOfHeadId: (int) $revenueLedger->id,
                companyId: (int) $sale->companyId,
                voucherNo: $voucherNo,
                voucherType: $voucherType,
                voucherDate: $paymentDate,
                note: $note,
                credit: $amount,
                createdBy: $userId,
            );

            $paymentLedger->increment('current_balance', $amount);
            $revenueLedger->decrement('current_balance', $amount);

            $paymentStatus = 'partial';
            if ($newReceived >= $totalAmount) {
                $paymentStatus = 'paid';
            }

            $sale->update([
                'receivedAmount' => $newReceived,
                'pendingAmount'  => $pending,
                'paymentStatus'  => $paymentStatus,
                'status'         => $paymentStatus === 'paid' ? 'paid' : $sale->status,
            ]);

            return $sale->fresh(['items.product', 'buyer']);
        });
    }

    /**
     * Cancel a scrap sale.
     *
     * $returnToSource = false: just cancel. Nothing is deducted before delivery, so the quarantined
     *   units simply stay in quarantine.
     * $returnToSource = true: cancel and send every not-yet-returned scrap unit of the linked
     *   quarantine entries back to its source sector's available stock.
     */
    public function cancel(ScrapSale $sale, bool $returnToSource = false, ?int $userId = null): ScrapSale
    {
        $this->assertCancellable($sale);

        return DB::transaction(function () use ($sale, $returnToSource, $userId) {
            $sale = ScrapSale::query()->lockForUpdate()->findOrFail($sale->id);
            $this->assertCancellable($sale);

            $returned = false;

            if ($returnToSource) {
                // The sale is dead, so nothing on it is going to be sold: return everything.
                $plan = $this->getReturnableItems($sale, true)->map(fn ($line) => [
                    'line'      => $line,
                    'returnQty' => $line['returnableQty'],
                    'payload'   => [],
                ]);

                $returned = $plan->isNotEmpty();

                $this->releaseReturnLines($sale, $plan, [
                    'returnDestination' => 'source_sector',
                    'mainSectorId'      => null,
                ], (int) ($userId ?? auth()->id()));
            }

            // Cancel & return ends as "returned" (its entries stay out of the create form's picker);
            // a plain cancel ends as "cancelled" (its entries become available again).
            $sale->update(['status' => $returned ? 'returned' : 'cancelled']);

            return $sale->fresh(['items.product', 'buyer', 'returnItems.returnSector']);
        });
    }

    private function assertCancellable(ScrapSale $sale): void
    {
        $blocked = [
            'cancelled'         => 'This scrap sale is already cancelled.',
            'paid'              => 'Paid scrap sales cannot be cancelled.',
            'returned'          => 'Scrap sales that were returned to stock cannot be cancelled.',
            'returned_to_stock' => 'Scrap sales that were returned to stock cannot be cancelled.',
            'delivered'         => 'Delivered scrap sales cannot be cancelled because the stock has already left quarantine.',
        ];

        if (isset($blocked[$sale->status])) {
            throw ValidationException::withMessages(['status' => [$blocked[$sale->status]]]);
        }
    }

    /**
     * Return the scrap units this sale is NOT selling back to stock.
     * Returnable = scrap-decided quantity on the linked quarantine entries
     *              - quantity on this sale's lines - quantity already returned.
     * The sale's own lines are left untouched.
     *
     * Payload: returnDestination, mainSectorId,
     * items[] = [quarantineItemId, returnQty, remarks, ...per-line destination]
     * (omit items to return everything returnable). See getReturnableItems() for the lines.
     */
    public function returnToStock(ScrapSale $sale, array $payload, int $userId): ScrapSale
    {
        $this->assertReturnable($sale);

        $defaults = [
            'returnDestination' => $payload['returnDestination'] ?? 'source_sector',
            'mainSectorId'      => $payload['mainSectorId'] ?? null,
        ];

        return DB::transaction(function () use ($sale, $payload, $defaults, $userId) {
            $sale = ScrapSale::query()->lockForUpdate()->findOrFail($sale->id);
            $this->assertReturnable($sale);

            $lines = $this->getReturnableItems($sale)->keyBy('quarantineItemId');

            if ($lines->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => ['Nothing to return: every scrap unit on the linked quarantine entries is already on this sale, already returned, or no longer in quarantine stock.'],
                ]);
            }

            $requested = collect($payload['items'] ?? [])
                ->keyBy(fn ($line) => (int) ($line['quarantineItemId'] ?? 0));

            $plan = collect();

            if ($requested->isEmpty()) {
                foreach ($lines as $line) {
                    $plan->push(['line' => $line, 'returnQty' => $line['returnableQty'], 'payload' => []]);
                }
            } else {
                foreach ($requested as $quarantineItemId => $request) {
                    $line = $lines->get($quarantineItemId);

                    if (!$line) {
                        throw ValidationException::withMessages([
                            'items' => ["Quarantine line #{$quarantineItemId} has nothing left to return."],
                        ]);
                    }

                    $returnQty = (float) ($request['returnQty'] ?? 0);

                    if ($returnQty <= 0) {
                        continue;
                    }

                    if ($returnQty - (float) $line['returnableQty'] > 0.0001) {
                        throw ValidationException::withMessages([
                            'returnQty' => ["Return quantity for {$line['productName']} exceeds the returnable quantity ({$line['returnableQty']})."],
                        ]);
                    }

                    $plan->push(['line' => $line, 'returnQty' => $returnQty, 'payload' => (array) $request]);
                }
            }

            if ($plan->isEmpty()) {
                throw ValidationException::withMessages([
                    'items' => ['Enter a return quantity greater than zero for at least one line.'],
                ]);
            }

            $this->releaseReturnLines($sale, $plan, $defaults, $userId);

            $fresh = $sale->fresh(['items.product', 'items.unit', 'buyer', 'company', 'returnItems.returnSector']);
            $fresh->setAttribute('returnableItems', $this->getReturnableItems($fresh)->values());

            return $fresh;
        });
    }

    /**
     * Lines that can still go back to stock for this sale (one per quarantine entry line).
     * `$ignoreSold` = true counts the sale's own lines as returnable too (used when cancelling).
     */
    public function getReturnableItems(ScrapSale $sale, bool $ignoreSold = false): Collection
    {
        $entries = QuarantineEntry::query()
            ->whereIn('id', $this->entryIdsFor($sale))
            ->with(['items' => fn ($q) => $q->where('decision', 'scrap')])
            ->orderBy('id')
            ->get();

        $sold = $ignoreSold
            ? collect()
            : $sale->items()->get()
                ->groupBy('productId')
                ->map(fn ($rows) => (float) $rows->sum(
                    fn ($item) => (float) $item->quantity * (float) ($item->conversionFactor ?: 1)
                ));

        $returned = ScrapSaleReturnItem::query()
            ->where('scrapSaleId', $sale->id)
            ->get()
            ->groupBy('productId')
            ->map(fn ($rows) => (float) $rows->sum('baseReturnQty'));

        $chunks = [];

        foreach ($entries as $entry) {
            foreach ($entry->items as $quarantineItem) {
                $factor = (float) ($quarantineItem->conversionFactor ?: 1);
                if ($factor <= 0) {
                    $factor = 1;
                }

                $quantity = (float) ($quarantineItem->decisionQty ?? $quarantineItem->quantity ?? 0);
                $base     = $quantity * $factor;

                if ($base <= 0.0001) {
                    continue;
                }

                $chunks[] = [
                    'entry'     => $entry,
                    'item'      => $quarantineItem,
                    'productId' => (int) $quarantineItem->productId,
                    'factor'    => $factor,
                    'quantity'  => $quantity,
                    'base'      => $base,
                    'remaining' => $base,
                ];
            }
        }

        // Sold and already-returned units use up the quarantine lines first-come, first-served per product.
        foreach (collect($chunks)->pluck('productId')->unique() as $productId) {
            $used = (float) ($sold[$productId] ?? 0) + (float) ($returned[$productId] ?? 0);

            foreach ($chunks as $i => $chunk) {
                if ($used <= 0) {
                    break;
                }

                if ($chunk['productId'] !== $productId) {
                    continue;
                }

                $take = min($used, $chunks[$i]['remaining']);
                $chunks[$i]['remaining'] -= $take;
                $used -= $take;
            }
        }

        // A unit can only go back if it is still in the quarantine pool of a sector this sale touches.
        // Cap each line by what is actually there, so we never offer (or try) an impossible return.
        $poolLeft = Stock::query()
            ->whereIn('productId', collect($chunks)->pluck('productId')->unique())
            ->where('stockPool', Stock::POOL_QUARANTINE)
            ->where('quantity', '>', 0)
            ->whereIn('sectorId', $this->saleSectorIds($sale))
            ->get(['productId', 'quantity', 'reservedQty'])
            ->groupBy('productId')
            ->map(fn ($rows) => (float) $rows->sum(fn ($row) => $this->freeQuarantineQty($row)))
            ->all();

        // Lines this sale has not delivered yet will still be taken out of quarantine on delivery.
        if (!$ignoreSold && in_array($sale->status, ['draft', 'confirmed'], true)) {
            foreach ($sold as $productId => $soldBase) {
                $poolLeft[$productId] = max(0.0, (float) ($poolLeft[$productId] ?? 0) - (float) $soldBase);
            }
        }

        foreach ($chunks as $i => $chunk) {
            $cap = min($chunk['remaining'], (float) ($poolLeft[$chunk['productId']] ?? 0));
            $poolLeft[$chunk['productId']] = (float) ($poolLeft[$chunk['productId']] ?? 0) - $cap;
            $chunks[$i]['returnable'] = max(0.0, $cap);
        }

        $names = Product::query()
            ->whereIn('id', collect($chunks)->pluck('productId')->unique())
            ->pluck('productName', 'id');

        return collect($chunks)
            ->filter(fn ($chunk) => $chunk['returnable'] > 0.0001)
            ->map(function ($chunk) use ($names) {
                $returnable = round($chunk['returnable'] / $chunk['factor'], 4);

                return [
                    'quarantineItemId'   => (int) $chunk['item']->id,
                    'quarantineEntryId'  => (int) $chunk['entry']->id,
                    'quarantineEntryNo'  => $chunk['entry']->entryNo,
                    'companyId'          => (int) $chunk['entry']->companyId,
                    'sourceSectorId'     => (int) $chunk['entry']->sectorId,
                    'quarantineSectorId' => $chunk['entry']->quarantineSectorId ? (int) $chunk['entry']->quarantineSectorId : null,
                    'productId'          => $chunk['productId'],
                    'productName'        => $names[$chunk['productId']] ?? "Product #{$chunk['productId']}",
                    'batchNo'            => $chunk['item']->batchNo,
                    'uomId'              => $chunk['item']->uomId,
                    'conversionFactor'   => $chunk['factor'],
                    'quarantineQty'      => $chunk['quantity'],
                    'usedQty'            => round(($chunk['base'] - $chunk['remaining']) / $chunk['factor'], 4),
                    'returnableQty'      => $returnable,
                    'maxQty'             => $returnable,
                    'baseReturnableQty'  => $chunk['returnable'],
                    // Units that are on paper unsold/unreturned but no longer in quarantine stock.
                    'missingQty'         => round(($chunk['remaining'] - $chunk['returnable']) / $chunk['factor'], 4),
                ];
            })
            ->values();
    }

    /**
     * Move the planned quantities out of the quarantine pool back to available stock and log them.
     * `$plan` rows: ['line' => getReturnableItems() line, 'returnQty' => qty in the line's UOM, 'payload' => per-line overrides].
     */
    private function releaseReturnLines(ScrapSale $sale, Collection $plan, array $defaults, int $userId): void
    {
        $saleSectorIds = $this->saleSectorIds($sale);

        foreach ($plan as $row) {
            $line        = $row['line'];
            $linePayload = $row['payload'] ?? [];
            $factor      = (float) $line['conversionFactor'];

            $remainingBase = (float) $row['returnQty'] * $factor;

            if ($remainingBase <= 0.0001) {
                continue;
            }

            $lineSectorIds = collect([$line['sourceSectorId'], $line['quarantineSectorId']])
                ->filter()->map(fn ($id) => (int) $id)->unique()->values();

            $stocks = $this->lockQuarantineRows(
                $lineSectorIds,
                collect([(int) $line['sourceSectorId']]),
                $saleSectorIds,
                (int) $line['productId'],
                $line['batchNo'],
                $remainingBase
            );

            $availableTotal = (float) $stocks->sum(fn (Stock $stock) => $this->freeQuarantineQty($stock));

            if ($availableTotal + 0.0001 < $remainingBase) {
                throw ValidationException::withMessages([
                    'returnQty' => ["Not enough quarantined stock to return {$line['productName']}. Available: {$availableTotal}, required: {$remainingBase}. "
                        . $this->quarantineShortageDetail((int) $line['productId'], $lineSectorIds, $line['batchNo'])],
                ]);
            }

            $saleItemId = $sale->items()->where('productId', $line['productId'])->value('id');

            foreach ($stocks as $stock) {
                if ($remainingBase <= 0.0001) {
                    break;
                }

                $take = min($remainingBase, $this->freeQuarantineQty($stock));

                if ($take <= 0) {
                    continue;
                }

                $resolved = $this->returnDestinationService->resolveLineDestination(
                    (int) $stock->sectorId,
                    $defaults,
                    $linePayload
                );

                $this->returnDestinationService->releaseFromPoolToAvailable(
                    $stock,
                    $take,
                    $resolved['returnSectorId'],
                    $stock->stockCondition ?? Stock::CONDITION_GOOD,
                    [
                        'referenceNo'  => $sale->saleNo,
                        'documentType' => ScrapSale::class,
                        'documentId'   => $sale->id,
                    ]
                );

                ScrapSaleReturnItem::query()->create([
                    'scrapSaleId'       => $sale->id,
                    'scrapSaleItemId'   => $saleItemId,
                    'productId'         => $line['productId'],
                    'batchNo'           => $line['batchNo'],
                    'uomId'             => $line['uomId'],
                    'returnQty'         => $take / $factor,
                    'baseReturnQty'     => $take,
                    'returnSectorId'    => $resolved['returnSectorId'],
                    'returnDestination' => $resolved['returnDestination'],
                    'stockCondition'    => $stock->stockCondition ?? Stock::CONDITION_GOOD,
                    'returnedBy'        => $userId,
                    'returnedAt'        => now(),
                    'remarks'           => $linePayload['remarks'] ?? null,
                ]);

                $remainingBase -= $take;
            }
        }
    }

    public function getReturnHistory(ScrapSale $sale)
    {
        return ScrapSaleReturnItem::query()
            ->where('scrapSaleId', $sale->id)
            ->with(['product', 'returnSector', 'returnedByUser'])
            ->orderByDesc('returnedAt')
            ->get();
    }

    private function assertReturnable(ScrapSale $sale): void
    {
        if (!in_array($sale->status, ['draft', 'confirmed'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only draft or confirmed scrap sales can return items to stock.'],
            ]);
        }
    }

    private function resolvePaymentLedger(ScrapSale $sale, string $paymentMethod, ?int $bankId): AccountLedgerName
    {
        if ($bankId !== null) {
            $bank = BankList::query()->find($bankId);

            if (!$bank || $bank->status !== 'active') {
                throw ValidationException::withMessages([
                    'bankId' => ['Select an active receiving account before recording payment.'],
                ]);
            }

            if ($bank->companyId !== null && (int) $bank->companyId !== (int) $sale->companyId) {
                throw ValidationException::withMessages([
                    'bankId' => ['Selected receiving account does not belong to this company.'],
                ]);
            }

            return $this->resolveBankLedger($bank, $sale);
        }

        $banks = $this->getReceivingBankCandidates($sale);

        if (in_array($paymentMethod, ['bank', 'cheque'], true) && $banks->count() !== 1) {
            throw ValidationException::withMessages([
                'bankId' => ['Select a receiving account before recording a bank or cheque payment.'],
            ]);
        }

        $cashBanks = $banks->filter(fn (BankList $bank) => $this->isTruthyFlag($bank->isCash));
        if ($cashBanks->count() === 1) {
            return $this->resolveBankLedger($cashBanks->first(), $sale);
        }

        if ($banks->count() === 1) {
            return $this->resolveBankLedger($banks->first(), $sale);
        }

        throw ValidationException::withMessages([
            'bankId' => ['Select a receiving account before recording payment.'],
        ]);
    }

    private function resolveBankLedger(BankList $bank, ScrapSale $sale): AccountLedgerName
    {
        $ledger = AccountLedgerName::query()
            ->where('partyType', 'B')
            ->where('partyId', $bank->id)
            ->where('is_active', true)
            ->where('is_posting_allowed', true)
            ->where(function ($query) use ($sale, $bank) {
                $query->whereNull('company_id');

                if ($sale->companyId) {
                    $query->orWhere('company_id', $sale->companyId);
                }

                if ($bank->companyId) {
                    $query->orWhere('company_id', $bank->companyId);
                }
            })
            ->orderByRaw('CASE WHEN company_id = ? THEN 0 ELSE 1 END', [$sale->companyId])
            ->first();

        if (!$ledger) {
            throw ValidationException::withMessages([
                'bankId' => ['Selected receiving account does not have an active posting ledger.'],
            ]);
        }

        return $ledger;
    }

    private function getReceivingBankCandidates(ScrapSale $sale): Collection
    {
        return BankList::query()
            ->where('status', 'active')
            ->where(function ($query) use ($sale) {
                $query->whereNull('companyId');

                if ($sale->companyId) {
                    $query->orWhere('companyId', $sale->companyId);
                }
            })
            ->orderByRaw('CASE WHEN "companyId" = ? THEN 0 ELSE 1 END', [$sale->companyId])
            ->get();
    }

    private function resolveRevenueLedger(ScrapSale $sale, ?int $revenueLedgerId): AccountLedgerName
    {
        if ($revenueLedgerId !== null) {
            $ledger = AccountLedgerName::query()->find($revenueLedgerId);

            if (!$ledger || !$this->isEligibleRevenueLedger($ledger, $sale)) {
                throw ValidationException::withMessages([
                    'revenueLedgerId' => ['Select an active posting revenue ledger for this company.'],
                ]);
            }

            return $ledger;
        }

        $candidates = $this->getRevenueLedgerCandidates($sale);
        $preferred = $candidates->filter(function (AccountLedgerName $ledger) {
            $haystack = strtolower(trim(($ledger->name ?? '') . ' ' . ($ledger->description ?? '')));

            return str_contains($haystack, 'scrap')
                || str_contains($haystack, 'sale')
                || str_contains($haystack, 'revenue')
                || str_contains($haystack, 'income');
        });

        if ($preferred->count() === 1) {
            return $preferred->first();
        }

        if ($candidates->count() === 1) {
            return $candidates->first();
        }

        throw ValidationException::withMessages([
            'revenueLedgerId' => ['Select a revenue ledger before recording payment.'],
        ]);
    }

    private function getRevenueLedgerCandidates(ScrapSale $sale): Collection
    {
        return AccountLedgerName::query()
            ->where('is_active', true)
            ->where('is_posting_allowed', true)
            ->where(function ($query) {
                $query->where('classId', 3)
                    ->orWhere(function ($innerQuery) {
                        $innerQuery->whereNull('classId')
                            ->where('nature', 'Credit');
                    });
            })
            ->where(function ($query) {
                $query->whereNull('partyType')
                    ->orWhereNotIn('partyType', ['B', 'D']);
            })
            ->where(function ($query) use ($sale) {
                $query->whereNull('company_id');

                if ($sale->companyId) {
                    $query->orWhere('company_id', $sale->companyId);
                }
            })
            ->orderByRaw('CASE WHEN company_id = ? THEN 0 ELSE 1 END', [$sale->companyId])
            ->orderBy('name')
            ->get();
    }

    private function isEligibleRevenueLedger(AccountLedgerName $ledger, ScrapSale $sale): bool
    {
        if (!$ledger->is_active || !$ledger->is_posting_allowed) {
            return false;
        }

        if ($ledger->company_id !== null && (int) $ledger->company_id !== (int) $sale->companyId) {
            return false;
        }

        if (in_array($ledger->partyType, ['B', 'D'], true)) {
            return false;
        }

        if ($ledger->classId !== null) {
            return (int) $ledger->classId === 3;
        }

        return $ledger->nature === 'Credit';
    }

    private function buildPaymentNote(ScrapSale $sale, string $paymentMethod, ?string $paymentReference): string
    {
        $buyerName = $sale->buyer?->buyerName ?? $sale->buyerName ?? 'Unregistered buyer';
        $note = sprintf('Scrap sale payment for %s from %s via %s', $sale->saleNo, $buyerName, strtoupper($paymentMethod));

        if ($paymentReference) {
            $note .= sprintf(' (Ref: %s)', $paymentReference);
        }

        return $note;
    }

    private function generatePaymentVoucherNo(ScrapSale $sale): string
    {
        $prefix = $sale->saleNo . '-PAY-';
        $nextSequence = Transaction::query()
            ->where('voucherType', 'ScrapSalePayment')
            ->where('voucherNo', 'like', $prefix . '%')
            ->pluck('voucherNo')
            ->unique()
            ->count() + 1;

        return sprintf('%s%02d', $prefix, $nextSequence);
    }

    private function isTruthyFlag(mixed $value): bool
    {
        return in_array(strtolower((string) $value), ['1', 'true', 'yes', 'y'], true);
    }

    private function resolveBuyerPayload(array $data, ?ScrapSale $sale = null): array
    {
        $dealerId = array_key_exists('wastageDealerId', $data)
            ? $data['wastageDealerId']
            : $sale?->wastageDealerId;
        $buyerName = array_key_exists('buyerName', $data)
            ? trim((string) ($data['buyerName'] ?? ''))
            : trim((string) ($sale?->buyerName ?? ''));
        $buyerContact = array_key_exists('buyerContact', $data)
            ? trim((string) ($data['buyerContact'] ?? ''))
            : trim((string) ($sale?->buyerContact ?? ''));

        // Registered buyer = wastage dealer from the transport system. The dealer is not a
        // local row, so we keep its id/code plus a name/contact snapshot on the sale.
        if (!empty($dealerId)) {
            if ($buyerName === '') {
                throw ValidationException::withMessages([
                    'buyerName' => ['Wastage dealer name is missing. Please re-select the dealer.'],
                ]);
            }

            $dealerCode = array_key_exists('wastageDealerCode', $data)
                ? trim((string) ($data['wastageDealerCode'] ?? ''))
                : trim((string) ($sale?->wastageDealerCode ?? ''));

            return [
                'buyerId'           => null,
                'wastageDealerId'   => (int) $dealerId,
                'wastageDealerCode' => $dealerCode !== '' ? $dealerCode : null,
                'buyerName'         => $buyerName,
                'buyerContact'      => $buyerContact !== '' ? $buyerContact : null,
            ];
        }

        // Legacy: registered scrap_buyers record (existing sales only).
        $buyerId = $data['scrapBuyerId'] ?? $data['buyerId']
            ?? (array_key_exists('wastageDealerId', $data) ? null : $sale?->buyerId);

        if (!empty($buyerId)) {
            return [
                'buyerId'           => (int) $buyerId,
                'wastageDealerId'   => null,
                'wastageDealerCode' => null,
                'buyerName'         => null,
                'buyerContact'      => null,
            ];
        }

        if ($buyerName === '') {
            throw ValidationException::withMessages([
                'buyerName' => ['Select a wastage dealer or enter a buyer name before saving the scrap sale.'],
            ]);
        }

        return [
            'buyerId'           => null,
            'wastageDealerId'   => null,
            'wastageDealerCode' => null,
            'buyerName'         => $buyerName,
            'buyerContact'      => $buyerContact !== '' ? $buyerContact : null,
        ];
    }

    /* ---------- private helpers ---------- */

    public function generateSaleNo(): string
    {
        return DB::transaction(function () {
            $year = now()->format('y');
            $month = now()->format('m');
            $prefix = "SCS-{$year}{$month}";
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $last = ScrapSale::withTrashed()
                ->where('saleNo', 'like', "{$prefix}%")
                ->orderByDesc('id')
                ->lockForUpdate()
                ->first();

            $nextSequence = $last
                ? ((int) substr($last->saleNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }

    private function ensureDraft(ScrapSale $sale, string $message): void
    {
        if ($sale->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }
}