<?php

namespace App\Services;

use App\Models\{
    GrnItem,
    PurchaseOrder,
    PurchaseOrderItem,
    PoDeliverySchedule,
    VendorQuotation,
    VendorQuotationItem,
    PurchaseRequisition,
    PurchaseRequisitionItem,
    Company
};
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use App\Traits\SendsSMS;

class PurchaseOrderService
{
    use SendsSMS;

    /* ========== Create ========== */

    // public function create(array $data): PurchaseOrder
    // {
    //     return DB::transaction(function () use ($data) {
    //         $itemsData = $data['items'] ?? [];
    //         unset($data['items']);
    //         $schedules = $data['deliverySchedules'] ?? [];
    //         unset($data['deliverySchedules']);

    //         // Generate sequential PO No matching company details
    //         $data['poNo'] = $this->generatePoNo(
    //             \App\Models\Company::findOrFail($data['companyId'] ?? $data['company_id'] ?? null)
    //         );

    //         if (isset($data['prId'])) {
    //             $data['prId'] = (int) $data['prId'];
    //         }
    //         if (isset($data['quotationId'])) {
    //             $data['quotationId'] = (int) $data['quotationId'];
    //         }

    //         // Mass assign model header row details safely
    //         $po = PurchaseOrder::create($data);

    //         // Create line items
    //         $this->syncItems($po, $itemsData);

    //         // Persist delivery schedules (single or multi)
    //         $this->syncDeliverySchedules($po, $schedules);

    //         // Refresh calculations and trigger process pipeline updates
    //         $po->load('items');
    //         $po->calculateTotals();
            
    //         // Pluck using the corrected camelCase key 'prItemId'
    //         $this->syncPurchaseRequisitionProgressForItems($po->items->pluck('prItemId'));

    //         return $po;
    //     });
    // }

    /* ========== Create ========== */

    public function create(array $data): PurchaseOrder
    {
        return DB::transaction(function () use ($data) {
            $itemsData = $data['items'] ?? [];
            unset($data['items']);
            $schedules = $data['deliverySchedules'] ?? [];
            unset($data['deliverySchedules']);

            // Find the company details
            $companyId = $data['companyId'] ?? $data['company_id'] ?? null;
            $company = \App\Models\Company::findOrFail($companyId);

            // Generate sequential PO No matching company details
            $data['poNo'] = $this->generatePoNo($company);

            // FIX: If sectorId is missing, query the Sector table for this company
            if (empty($data['sectorId']) && empty($data['sector_id'])) {
                // Find the first approved sector belonging to this company id
                // Update \App\Models\Sector to your actual Sector model class path if different
                $fallbackSector = \App\Models\Sector::where('companyId', $companyId) // or 'company_id' based on DB column
                    ->where('status', 'approved')
                    ->first();

                if ($fallbackSector) {
                    $data['sectorId'] = $fallbackSector->id;
                } else {
                    // Throw validation error if absolutely no sectors are set up for this company
                    throw ValidationException::withMessages([
                        'sectorId' => ["No active sectors found configured under '{$company->nameEn}'. Please provide a valid sectorId."],
                    ]);
                }
            }

            if (isset($data['prId'])) {
                $data['prId'] = (int) $data['prId'];
            }
            if (isset($data['quotationId'])) {
                $data['quotationId'] = (int) $data['quotationId'];
            }

            // Mass assign model header row details safely
            $po = PurchaseOrder::create($data);

            // Create line items
            $this->syncItems($po, $itemsData);

            // Persist delivery schedules (single or multi)
            $this->syncDeliverySchedules($po, $schedules);

            // Refresh calculations and trigger process pipeline updates
            $po->load('items');
            $po->calculateTotals();
            
            $this->syncPurchaseRequisitionProgressForItems($po->items->pluck('prItemId'));

            return $po;
        });
    }

    public function createFromQuotation(VendorQuotation $quotation, array $extra = []): PurchaseOrder
    {
        return DB::transaction(function () use ($quotation, $extra) {
            $quotation->loadMissing('rfq.purchaseRequisition', 'purchaseRequisition', 'items.rfqItem.prItem', 'items.prItem');

            if (! in_array($quotation->status, ['selected', 'approved'], true)) {
                throw ValidationException::withMessages([
                    'quotationId' => ['Only selected or approved quotations can be converted into purchase orders.'],
                ]);
            }

            if (PurchaseOrder::query()
                ->where('quotationId', $quotation->id)
                ->where('status', '!=', 'cancelled')
                ->exists()) {
                throw ValidationException::withMessages([
                    'quotationId' => ['A purchase order already exists for the selected quotation.'],
                ]);
            }

            if ($quotation->items->isEmpty()) {
                throw ValidationException::withMessages([
                    'quotationId' => ['The selected quotation has no items to convert into a purchase order.'],
                ]);
            }

            $awardedItems = $quotation->items->filter(fn (VendorQuotationItem $i) => (bool) ($i->isAwarded ?? true))->values();
            if ($awardedItems->isEmpty()) {
                throw ValidationException::withMessages([
                    'quotationId' => ['The selected quotation has no awarded lines to convert into a purchase order.'],
                ]);
            }

            $lineOverrides = collect($extra['items'] ?? [])
                ->filter(fn ($row) => is_array($row))
                ->keyBy(fn (array $row) => (int) ($row['quotationItemId'] ?? 0))
                ->filter(fn ($row, $key) => $key > 0);

            foreach ($lineOverrides->keys() as $qItemId) {
                $allowed = $awardedItems->contains(fn (VendorQuotationItem $i) => (int) $i->id === (int) $qItemId);
                if (! $allowed) {
                    throw ValidationException::withMessages([
                        'items' => ['Overrides may only reference awarded quotation lines.'],
                    ]);
                }
            }

            unset($extra['items']);
            $schedules = $extra['deliverySchedules'] ?? [];
            unset($extra['deliverySchedules']);

            $data = array_merge(
                PurchaseOrder::prepareFromQuotation($quotation),
                $extra,
                [
                    'poDate' => $extra['poDate'] ?? now()->toDateString(),
                    'expectedDeliveryDate' => $extra['expectedDeliveryDate'] ?? now()->addDays($quotation->deliveryDays ?? 0)->toDateString(),
                ]
            );

            $company = \App\Models\Company::findOrFail($data['companyId']);

            $data['poNo'] = $this->generatePoNo($company);

            $po = PurchaseOrder::create($data);

            foreach ($awardedItems as $item) {
                $override = $lineOverrides->get((int) $item->id);
                $payload = $this->buildPurchaseOrderItemFromQuotationLine($quotation, $item, $override);
                $payload['focType'] = $override['focType'] ?? null;

                $payload = $this->normalizeFocItem($po, $payload);

                $po->items()->create($payload);
            }

            $this->syncDeliverySchedules($po, $schedules);

            $po->load('items');
            $po->calculateTotals();
            $this->syncPurchaseRequisitionProgressForItems($po->items->pluck('prItemId'));
            $quotation->rfq?->update(['status' => 'po_created']);

            return $po;
        });
    }


    private function normalizeFocItem(
    PurchaseOrder $po,
    array $item
): array {
    $isFoc = (bool) $po->isFoc;

    $focType = $isFoc
        ? ($item['focType'] ?? null)
        : null;

    if (
        $isFoc &&
        !in_array(
            $focType,
            PurchaseOrderItem::FOC_TYPES,
            true
        )
    ) {
        throw ValidationException::withMessages([
            'focType' => [
                'FOC type must be Gift, Sample, Bonus or Trial.',
            ],
        ]);
    }

    $rawPrice = $item['unitPrice'] ?? null;

    if (!is_numeric($rawPrice)) {
        throw ValidationException::withMessages([
            'unitPrice' => [
                'A valid unit price is required.',
            ],
        ]);
    }

    $unitPrice = (float) $rawPrice;

    // FOC price must be exactly zero.
    if ($isFoc && $unitPrice !== 0.0) {
        throw ValidationException::withMessages([
            'unitPrice' => [
                'FOC item unit price must be exactly zero.',
            ],
        ]);
    }

    // Regular purchase price must be positive.
    if (!$isFoc && $unitPrice <= 0) {
        throw ValidationException::withMessages([
            'unitPrice' => [
                'Unit price must be greater than zero.',
            ],
        ]);
    }

    $item['focType'] = $focType;
    $item['unitPrice'] = $isFoc ? 0 : $unitPrice;

    return $item;
}

    /**
     * @param  array<string, mixed>|null  $override
     * @return array<string, mixed>
     */
    protected function buildPurchaseOrderItemFromQuotationLine(
        VendorQuotation $quotation,
        VendorQuotationItem $item,
        ?array $override = null
    ): array {
        $override = $override ?? [];

        $awardedQty = $item->awardedQty !== null ? (float) $item->awardedQty : null;
        $quantity = (float) ($override['quantity'] ?? ($awardedQty ?? $item->quantity));
        $unitPrice = (float) ($override['unitPrice'] ?? $item->unitPrice);
        $discount = (float) ($override['discount'] ?? $item->discount ?? 0);
        $discountPercent = (float) ($override['discountPercent'] ?? $item->discountPercent ?? 0);
        $taxRate = (float) ($override['taxRate'] ?? $item->taxRate ?? 0);
        $vatRate = (float) ($override['vatRate'] ?? $item->vatRate ?? 0);
        $grossAmount = $quantity * $unitPrice;

        if ($discount <= 0 && $discountPercent > 0) {
            $discount = $grossAmount * ($discountPercent / 100);
        }

        $amount = max($grossAmount - $discount, 0);
        $taxAmount = $amount * ($taxRate / 100);
        $vatAmount = $amount * ($vatRate / 100);

        return [
            'productId' => (int) ($override['productId'] ?? $item->productId),
            'prItemId' => $item->prItemId ?: $item->rfqItem?->prItemId,
            'quotationItemId' => $item->id,
            'quantity' => $quantity,
            'uomId' => $override['uomId'] ?? $item->uomId,
            'unitPrice' => $unitPrice,
            'discount' => $discount,
            'discountPercent' => $discountPercent,
            'taxRate' => $taxRate,
            'taxAmount' => $taxAmount,
            'vatRate' => $vatRate,
            'vatAmount' => $vatAmount,
            'amount' => $amount,
            'totalAmount' => $amount + $taxAmount + $vatAmount,
            'brandId' => $item->brandId ?? null,
            'origin' => $item->origin ?? null,
            'specifications' => $item->specifications ?? null,
            'warrantyDays' => $override['warrantyDays'] ?? $item->warrantyDays ?? null,
            'warrantyTerms' => $override['warrantyTerms'] ?? $item->warrantyTerms ?? null,
            'packagingType' => $override['packagingType'] ?? $item->packagingType ?? null,
            'withPackaging' => array_key_exists('withPackaging', $override) ? (bool) $override['withPackaging'] : (bool) ($item->withPackaging ?? false),
            'transportInclude' => array_key_exists('transportInclude', $override) ? (bool) $override['transportInclude'] : (bool) ($item->transportInclude ?? false),
            'remarks' => $override['remarks'] ?? $item->remarks ?? null,
            'expectedDeliveryDate' => $quotation->expectedDeliveryDate ?? null,
            'leadTimeDays' => $item->leadTimeDays ?? null,
        ];
    }

    public function createFromPr(PurchaseRequisition $pr, int $vendorId, array $extra = []): PurchaseOrder
    {
        return DB::transaction(function () use ($pr, $vendorId, $extra) {
            $pr->loadMissing('items');

            if (! in_array($pr->status, ['approved', 'rfq_created', 'partially_ordered'], true)) {
                throw ValidationException::withMessages([
                    'prId' => ['The selected purchase requisition is not ready for purchase-order creation.'],
                ]);
            }

            $pendingItems = $pr->items->filter(function (PurchaseRequisitionItem $item) {
                return (float) ($item->pendingQty ?? $item->quantity ?? 0) > 0.0001;
            })->values();

            if ($pendingItems->isEmpty()) {
                throw ValidationException::withMessages([
                    'prId' => ['The selected purchase requisition has no remaining quantity to order.'],
                ]);
            }

            $schedules = $extra['deliverySchedules'] ?? [];
            unset($extra['deliverySchedules']);

            $data = array_merge(
                PurchaseOrder::prepareFromPr($pr, $vendorId),
                $extra,
                [
                    'vendorId' => $vendorId,
                    'poDate' => $extra['poDate'] ?? now()->toDateString(),
                    'expectedDeliveryDate' => $extra['expectedDeliveryDate'] ?? optional($pr->requiredDate)->toDateString(),
                    'prId' => $pr->id,
                ]
            );
            
            $company = \App\Models\Company::findOrFail($data['companyId']);
            $data['poNo'] = $this->generatePoNo($company);
            
            $po = PurchaseOrder::create($data);

            foreach ($pendingItems as $item) {
                $quantity = (float) ($item->pendingQty ?? $item->quantity);

                if ($quantity <= 0) {
                    continue;
                }

                $unitPrice = (float) ($item->estimatedPrice ?? $item->estimatedUnitPrice ?? 0);
                $amount = (float) ($item->amount ?? ($quantity * $unitPrice));
                $taxAmount = (float) ($item->taxAmount ?? 0);

                $vatRate = (float) ($item->vatRate ?? 0);
                $vatAmount = (float) ($amount * ($vatRate / 100));

                $po->items()->create([
                    'productId' => $item->productId,
                    'prItemId' => $item->id,
                    'quantity' => $quantity,
                    'uomId' => $item->uomId ?? app(UomResolverService::class)->resolveUomId(null, $item->uom ?? null, $item->productId),
                    'unitPrice' => $unitPrice,
                    'discount' => 0,
                    'discountPercent' => 0,
                    'taxRate' => $item->taxRate ?? 0,
                    'taxAmount' => $taxAmount,
                    'amount' => $amount,
                    'vatRate' => $vatRate,
                    'vatAmount' => $vatAmount,
                    'totalAmount' => (float) (
                        $item->totalAmount ??
                        ($amount + $taxAmount + $vatAmount)
                    ),
                    'specifications' => $item->specifications ?? null,
                    'warrantyDays' => $item->warrantyDays ?? null,
                    'warrantyTerms' => $item->warrantyTerms ?? null,
                    'packagingType' => $item->packagingType ?? null,
                    'withPackaging' => (bool) ($item->withPackaging ?? false),
                    'transportInclude' => (bool) ($item->transportInclude ?? false),
                    'remarks' => $item->remarks ?? null,
                ]);
            }

            $this->syncDeliverySchedules($po, $schedules);

            $po->load('items');
            $po->calculateTotals();
            $this->syncPurchaseRequisitionProgressForItems($po->items->pluck('prItemId'));

            return $po;
        });
    }

    // public function update(PurchaseOrder $po, array $data): PurchaseOrder
    // {
    //     if (! $po->canEdit()) {
    //         throw ValidationException::withMessages([
    //             'status' => ['Only draft or pending-approval purchase orders can be updated.'],
    //         ]);
    //     }

    //     return DB::transaction(function () use ($po, $data) {
    //         $itemsData = $data['items'] ?? null;
    //         $schedules = $data['deliverySchedules'] ?? [];
    //         unset($data['deliverySchedules']);
    //         $affectedPrItemIds = $po->items()->pluck('prItemId');

    //         if (is_array($itemsData)) {
    //             $affectedPrItemIds = $affectedPrItemIds
    //                 ->merge(collect($itemsData)->pluck('prItemId'));
    //         }

    //         unset($data['items']);

    //         $po->update($data);

    //         if (is_array($itemsData)) {
    //             $this->syncItems($po, $itemsData);
    //         }
    //         $this->syncDeliverySchedules($po, $schedules);

    //         $po->load('items');
    //         $po->calculateTotals();
    //         $this->syncPurchaseRequisitionProgressForItems($affectedPrItemIds);

    //         return $po;
    //     });
    // }

    public function update(PurchaseOrder $po, array $data): PurchaseOrder
{
    if (! $po->canEdit()) {
        throw ValidationException::withMessages([
            'status' => ['Only draft or pending-approval purchase orders can be updated.'],
        ]);
    }

    return DB::transaction(function () use ($po, $data) {
        $itemsData = $data['items'] ?? null;
        $schedules = $data['deliverySchedules'] ?? [];
        unset($data['deliverySchedules']);
        
        $affectedPrItemIds = $po->items()->pluck('prItemId');

        if (is_array($itemsData)) {
            $affectedPrItemIds = $affectedPrItemIds
                ->merge(collect($itemsData)->pluck('prItemId'));
            
            // Fix: Clear dependent constraints BEFORE deleting purchase_order_items
            $po->deliverySchedules()->delete();
        }

        unset($data['items']);

        $data['updatedBy'] = $data['updatedBy'] ?? auth()->id();
        $po->update($data);

        if (is_array($itemsData)) {
            $this->syncItems($po, $itemsData);
        }
        
        // Pass schedules here. Since we deleted them above if items were updated,
        // we tweak syncDeliverySchedules to skip its internal delete step if already handled,
        // or let it execute safely since the line items now exist again.
        $this->syncDeliverySchedules($po, $schedules);

        $po->load('items');
        $po->calculateTotals();
        $this->syncPurchaseRequisitionProgressForItems($affectedPrItemIds);

        return $po;
    });
}

    public function delete(PurchaseOrder $po): bool
    {
        return $po->delete();
    }

    /* ========== Items ========== */

    public function addItem(PurchaseOrder $po, array $data): PurchaseOrderItem
    {
        if (! $po->canEdit()) {
            throw ValidationException::withMessages([
                'status' => ['Only draft or pending-approval purchase orders can be modified item-by-item.'],
            ]);
        }

        $data = $this->normalizeFocItem($po, $data);

        $item = $po->items()->create($data);
        $item->calculateAmount();
        $po->calculateTotals();
        $this->syncPurchaseRequisitionProgressForItems([$item->prItemId]);
        return $item;
    }

    public function updateItem(PurchaseOrderItem $item, array $data): PurchaseOrderItem
    {
        if (! $item->purchaseOrder->canEdit()) {
            throw ValidationException::withMessages([
                'status' => ['Only draft or pending-approval purchase orders can be modified item-by-item.'],
            ]);
        }

        $affectedPrItemIds = collect([$item->prItemId, $data['prItemId'] ?? null]);
       $normalized = $this->normalizeFocItem(
            $item->purchaseOrder,
            array_merge(
                $item->only(['focType', 'unitPrice']),
                $data
            )
        );

        $item->update($normalized);
        $item->calculateAmount();
        $item->purchaseOrder->calculateTotals();
        $this->syncPurchaseRequisitionProgressForItems($affectedPrItemIds);
        return $item;
    }

    public function removeItem(PurchaseOrderItem $item): bool
    {
        if (! $item->purchaseOrder->canEdit()) {
            throw ValidationException::withMessages([
                'status' => ['Only draft or pending-approval purchase orders can be modified item-by-item.'],
            ]);
        }

        $po = $item->purchaseOrder;
        $prItemId = $item->prItemId;
        $deleted = $item->delete();
        $po->calculateTotals();
        $this->syncPurchaseRequisitionProgressForItems([$prItemId]);
        return $deleted;
    }

    protected function syncItems(PurchaseOrder $po, array $itemsData): void
    {
        $po->items()->delete();

        // Source-of-truth guard: a PR-sourced line that some OTHER purchase
        // order has already fully consumed carries no remaining orderable
        // quantity. The create/edit form is supposed to lock and exclude
        // these client-side, but never trust the client alone for this -
        // re-derive "remaining" here the same way createFromPr() already
        // does (requested qty minus what every other non-cancelled/
        // non-rejected PO has ordered against it) and silently drop any
        // incoming line that has nothing left, instead of persisting a
        // duplicate/zero-value item for an already-fulfilled requisition
        // line.
        $prItemIds = collect($itemsData)
            ->pluck('prItemId')
            ->filter()
            ->unique()
            ->values();

        $prItemsById = $prItemIds->isEmpty()
            ? collect()
            : PurchaseRequisitionItem::query()
                ->whereIn('id', $prItemIds)
                ->get()
                ->keyBy('id');

        $orderedElsewhereByPrItemId = $prItemIds->isEmpty()
            ? collect()
            : PurchaseOrderItem::query()
                ->whereIn('prItemId', $prItemIds)
                ->where('poId', '!=', $po->id)
                ->whereHas('purchaseOrder', fn ($q) => $q->whereNotIn('status', ['cancelled', 'rejected']))
                ->select('prItemId', DB::raw('SUM(quantity) as total'))
                ->groupBy('prItemId')
                ->get()
                ->pluck('total', 'prItemId');

        foreach ($itemsData as $item) {
            $prItemId = $item['prItemId'] ?? null;

            if ($prItemId && ($prItem = $prItemsById->get((int) $prItemId))) {
                $orderedElsewhere = (float) ($orderedElsewhereByPrItemId->get((int) $prItemId) ?? 0);
                $remaining = max(0, (float) $prItem->quantity - $orderedElsewhere);

                if ($remaining <= 0.0001) {
                    // Nothing left to order against this requisition line -
                    // skip it rather than saving a duplicate/zero-value item.
                    continue;
                }
            }

            $item = $this->normalizeFocItem($po, $item);

            $quantity = (float) ($item['quantity'] ?? 0);
            $unitPrice = (float) ($item['unitPrice'] ?? 0);
            $discount = (float) ($item['discount'] ?? 0);
            $discountPercent = (float) ($item['discountPercent'] ?? 0);
            $taxRate = (float) ($item['taxRate'] ?? 0);
            $vatRate = (float) ($item['vatRate'] ?? 0);
            $subtotal = $quantity * $unitPrice;

            if ($discount <= 0 && $discountPercent > 0) {
                $discount = $subtotal * ($discountPercent / 100);
            }

            $amount = max($subtotal - $discount, 0);
            $taxAmount = $amount * ($taxRate / 100);
            $vatAmount = $amount * ($vatRate / 100);
            $totalAmount = $amount + $taxAmount + $vatAmount;

            $po->items()->create([
                'poId'             => $po->id,
                'productId'        => $item['productId'] ?? null,
                'prItemId'         => $item['prItemId'] ?? null,
                'quotationItemId'  => $item['quotationItemId'] ?? null,
                'quantity'         => $quantity,
                'pendingQty'       => $quantity,
                'uomId'            => app(UomResolverService::class)->resolveUomId(
                    $item['uomId'] ?? null,
                    $item['uom'] ?? $item['unit'] ?? null,
                    isset($item['productId']) ? (int) $item['productId'] : null
                ),
                'brand'            => $item['brand'] ?? $item['brandId'] ?? null,
                'unitPrice'        => $unitPrice,
                'discount'         => $discount,
                'discountPercent'  => $discountPercent,
                'taxRate'          => $taxRate,
                'vatRate'          => $vatRate,
                'vatAmount'        => $vatAmount,
                'taxAmount'        => $taxAmount,
                'amount'           => $amount,
                'totalAmount'      => $totalAmount,
                'specifications'   => $item['specifications'] ?? null,
                'warrantyDays'     => $item['warrantyDays'] ?? null,
                'warrantyTerms'    => $item['warrantyTerms'] ?? null,
                'packagingType'    => $item['packagingType'] ?? null,
                'withPackaging'    => array_key_exists('withPackaging', $item) ? (bool) $item['withPackaging'] : false,
                'transportInclude' => array_key_exists('transportInclude', $item) ? filter_var($item['transportInclude'], FILTER_VALIDATE_BOOLEAN) : false,
                'remarks'          => $item['remarks'] ?? null,
                'origin'           => $item['origin'] ?? null,
                'focType'          => $item['focType'],
            ]);
        }
    }

    protected function syncPurchaseRequisitionProgressForItems($prItemIds): void
    {
        $ids = collect($prItemIds)
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        if ($ids->isEmpty()) {
            return;
        }

        $prItems = PurchaseRequisitionItem::query()
            ->with('purchaseRequisition')
            ->whereIn('id', $ids)
            ->get();

        $purchaseRequisitions = collect();

        foreach ($prItems as $prItem) {
            $prItem->updateOrderedQty();

            if ($prItem->purchaseRequisition) {
                $purchaseRequisitions->push($prItem->purchaseRequisition);
            }
        }

        $purchaseRequisitions
            ->unique('id')
            ->each(function (PurchaseRequisition $purchaseRequisition): void {
                app(PurchaseRequisitionService::class)
                    ->updateOrderedProgress($purchaseRequisition->fresh());
            });
    }

    /* ========== Delivery ========== */

    public function addDeliverySchedule(PurchaseOrder $po, array $data): PoDeliverySchedule
    {
        return $po->deliverySchedules()->create($data);
    }

    /* ========== Status ========== */

    public function submit(PurchaseOrder $po): PurchaseOrder
    {
        $po->update(['status' => 'pending_approval', 'submittedBy' => auth()->id(), 'submittedAt' => now()]);
        return $po;
    }

    public function approve(PurchaseOrder $po, int $userId, ?string $comments = null): PurchaseOrder
    {
        return DB::transaction(function () use ($po, $userId) {
            $po->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);

            // PCNS: the outbox row commits with the approval.
            $eventKey = \App\Pcns\Events::key('purchase_order.approved');
            if (\App\Pcns\Outbox::enabled($eventKey)) {
                $record = \App\Pcns\Events::purchaseOrder($po->id);
                if ($record) {
                    \App\Pcns\Outbox::emit($eventKey, $record);
                }
            }

            return $po;
        });
    }

    public function reject(PurchaseOrder $po, int $userId, string $reason): PurchaseOrder
    {
        $po->update([
            'status' => 'draft',
            'rejectionReason' => $reason,
            'updatedBy' => $userId,
        ]);

        return $po;
    }

    public function send(PurchaseOrder $po): PurchaseOrder
    {
        $po->update(['status' => 'sent', 'sentBy' => auth()->id(), 'sentAt' => now()]);
        return $po;
    }

    /**
     * Send a "PO approved" SMS to the PO's vendor. Triggered manually from
     * the PO details page (button visible while status === 'approved').
     */
    public function sendApprovalSmsToVendor(PurchaseOrder $po): array
    {
        if ($po->status !== 'approved') {
            throw ValidationException::withMessages([
                'status' => ['An SMS can only be sent for an approved purchase order.'],
            ]);
        }

        $po->loadMissing(['vendor:id,display_name,legal_name,vendor_code,phone', 'company:id,nameEn']);

        $number = $this->normalizeBdMobile($po->vendor?->phone);
        if (! $number) {
            throw ValidationException::withMessages([
                'vendor' => ['This vendor has no valid mobile number (expected format 01XXXXXXXXX).'],
            ]);
        }

        $message = $this->buildPoApprovedSmsText($po);

        // --- Testing switches (set in .env, then `php artisan config:clear`) ---
        // SMS_DEMO_MODE=true  -> nothing is sent; the SMS is only written to storage/logs/laravel.log
        // SMS_TEST_NUMBER=8801XXXXXXXXX -> real SMS, but redirected to this number instead of the vendor
        if (config('services.sms.demo_mode')) {
            \Log::info('[SMS DEMO] PO approval SMS (not sent)', [
                'poId' => $po->id, 'vendorNumber' => $number, 'message' => $message,
            ]);

            return ['number' => $number, 'message' => $message, 'gateway' => 'demo-mode: not sent', 'demo' => true];
        }

        if ($testNumber = $this->normalizeBdMobile(config('services.sms.test_number'))) {
            $number = $testNumber;
        }

        try {
            $response = $this->sendSms($number, $message, config('services.sms.sender_id'));
        } catch (\Throwable $e) {
            \Log::error('PO approval SMS failed', ['poId' => $po->id, 'error' => $e->getMessage()]);
            throw ValidationException::withMessages([
                'sms' => ['SMS gateway error: ' . $e->getMessage()],
            ]);
        }

        \Log::info('PO approval SMS gateway response', ['poId' => $po->id, 'number' => $number, 'response' => $response]);

        return ['number' => $number, 'message' => $message, 'gateway' => $response, 'demo' => false];
    }

    private function buildPoApprovedSmsText(PurchaseOrder $po): string
    {
        $company  = $po->company?->nameEn ?: 'PPHL';
        $total    = number_format((float) $po->grandTotal, 2);
        $currency = $po->currency ?: 'BDT';

        $text = "Dear Vendor, Purchase Order {$po->poNo} has been approved. Total: {$currency} {$total}.";

        if ($po->expectedDeliveryDate) {
            $text .= ' Expected delivery: ' . \Carbon\Carbon::parse($po->expectedDeliveryDate)->format('d M Y') . '.';
        }

        return $text . " - {$company}";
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

    public function acknowledge(PurchaseOrder $po, ?string $remarks = null): PurchaseOrder
    {
        $po->update(['status' => 'acknowledged', 'acknowledgedAt' => now(), 'vendorRemarks' => $remarks]);
        return $po;
    }

    public function cancel(PurchaseOrder $po, string $reason): PurchaseOrder
    {
        return DB::transaction(function () use ($po, $reason) {
            $po->update(['status' => 'cancelled', 'cancellationReason' => $reason]);
            $this->syncPurchaseRequisitionProgressForItems($po->items()->pluck('prItemId'));
            return $po;
        });
    }

    public function close(PurchaseOrder $po): PurchaseOrder
    {
        $po->update(['status' => 'closed', 'closedBy' => auth()->id(), 'closedAt' => now()]);
        return $po;
    }

    // Manual override: force a partially-received PO straight to
    // fully_received without waiting for the remaining ordered quantity to
    // actually arrive (e.g. the vendor confirms they won't be delivering
    // the shortfall). Contrast with syncReceivingState(), which sets this
    // same status automatically once every line item's GRN-accepted qty
    // matches its ordered qty. Once this manual override is used, no
    // further QC should be run against this PO's GRNs - the frontend
    // confirms that with the user before calling this.
    public function complete(PurchaseOrder $po): PurchaseOrder
    {
        $po->update(['status' => 'fully_received']);
        return $po;
    }

    public function syncReceivingState(PurchaseOrder $po): void
    {
        if (in_array($po->status, ['closed', 'cancelled', 'invoiced'], true)) {
            return;
        }

        $po->loadMissing('items');

        $acceptedByPoItem = GrnItem::query()
            ->join('goods_receive_notes as grn', 'grn_items.grnId', '=', 'grn.id')
            ->where('grn.poId', $po->id)
            ->where(function ($query) {
                $query->whereNotNull('grn.parentGrnId')
                    ->orWhereRaw(
                        'NOT EXISTS (SELECT 1 FROM goods_receive_notes AS chunk_grns WHERE chunk_grns."parentGrnId" = grn.id)'
                    );
            })
            ->selectRaw('grn_items."poItemId" AS po_item_id, COALESCE(SUM(grn_items."acceptedQty"), 0) AS accepted_total')
            ->groupBy('grn_items.poItemId')
            ->pluck('accepted_total', 'po_item_id');

        $epsilon = 0.0001;

        foreach ($po->items as $item) {
            $receivedQty = (float) ($acceptedByPoItem[$item->id] ?? 0);
            $orderedQty = (float) $item->quantity;

            $item->update([
                'receivedQty' => $receivedQty,
                'pendingQty' => max(0, $orderedQty - $receivedQty),
                'status' => $this->resolvePoLineReceivingStatus($receivedQty, $orderedQty, $epsilon),
            ]);
        }

        if ($po->items->isEmpty()) {
            return;
        }

        $po->load('items');

        $allFullyReceived = $po->items->every(
            fn (PurchaseOrderItem $item) => in_array($item->status, ['fully_received', 'over_received'], true)
        );

        $anyReceived = $po->items->contains(
            fn (PurchaseOrderItem $item) => (float) $item->receivedQty > $epsilon
        );

        if ($allFullyReceived) {
            $po->update(['status' => 'fully_received']);
        } elseif ($anyReceived) {
            $po->update(['status' => 'partially_received']);
        }

        $po->refresh();
        $po->updateReceivedQuantities();
    }

    private function resolvePoLineReceivingStatus(float $receivedQty, float $orderedQty, float $epsilon): string
    {
        if ($receivedQty <= $epsilon) {
            return 'pending';
        }

        if ($receivedQty > $orderedQty + $epsilon) {
            return 'over_received';
        }

        if ($receivedQty >= $orderedQty - $epsilon) {
            return 'fully_received';
        }

        return 'partially_received';
    }

    /* ========== Queries ========== */

    public function getPendingForApproval(int $userId): Collection
    {
        return PurchaseOrder::where('status', 'pending_approval')->get();
    }

    // public function generatePoNo(Company $company): string
    // {
    //     $year = now()->format('y');   
    //     $month = now()->format('m');  

    //     $prefix = "PO-{$year}{$month}";

    //     $last = PurchaseOrder::withTrashed()
    //         ->where('poNo', 'like', "{$prefix}%")
    //         ->lockForUpdate()
    //         ->orderByDesc('id')
    //         ->first();

    //     $number = $last
    //         ? intval(substr($last->poNo, strlen($prefix))) + 1
    //         : 1;

    //     return $prefix . $number;
    // }
    

    public function generatePoNo(Company $company): string
{
    $year = now()->format('y');
    $month = now()->format('m');

    $prefix = "PO-{$year}{$month}";

    $last = PurchaseOrder::withTrashed()
        ->where('poNo', 'like', "{$prefix}%")
        ->lockForUpdate()
        ->orderByDesc('id')
        ->first();

    if ($last) {
        $lastSequence = (int) substr($last->poNo, -4);
        $nextSequence = $lastSequence + 1;
    } else {
        $nextSequence = 1;
    }

    return $prefix . str_pad($nextSequence, 4, '0', STR_PAD_LEFT);
}


// protected function syncDeliverySchedules(PurchaseOrder $po, array $schedules): void
// {
//     $po->deliverySchedules()->delete();
//     $po->load('items');

//     $itemsByProduct = $po->items->groupBy('productId');
//     $productMatchCounters = [];

//     foreach (($schedules ?? []) as $index => $schedule) {
//         if (empty($schedule['scheduledQty'])) {
//             continue;
//         }

//         $productId = !empty($schedule['productId']) ? (int) $schedule['productId'] : null;
//         $poItemId  = $schedule['poItemId'] ?? null;

//         // Validate provided poItemId
//         if ($poItemId && !$po->items->contains('id', (int) $poItemId)) {
//             $poItemId = null;
//         }

//         // Create-time positional fallback: itemIndex into the just-persisted items collection
//         if (! $poItemId && array_key_exists('itemIndex', $schedule) && $schedule['itemIndex'] !== null && $schedule['itemIndex'] !== '') {
//             $itemIndex = (int) $schedule['itemIndex'];
//             $indexedItem = $po->items->values()->get($itemIndex);
//             if ($indexedItem) {
//                 $poItemId = $indexedItem->id;
//             }
//         }

//         // Always advance the product counter, whether we resolved via poItemId or not
//         if ($productId !== null) {
//             if (!isset($productMatchCounters[$productId])) {
//                 $productMatchCounters[$productId] = 0;
//             }

//             // If poItemId wasn't provided/valid, resolve it from the counter
//             if (!$poItemId) {
//                 $matchingItems = $itemsByProduct->get($productId);
//                 if ($matchingItems && $matchingItems->isNotEmpty()) {
//                     $poItem   = $matchingItems->get($productMatchCounters[$productId])
//                                 ?? $matchingItems->first();
//                     $poItemId = $poItem?->id;
//                 }
//             }

//             // Always increment so the next schedule for this product gets the next item
//             $productMatchCounters[$productId]++;
//         }

//         // Hard fallback — never let FK fail
//         if (!$poItemId && $po->items->isNotEmpty()) {
//             $poItemId = $po->items->first()->id;
//         }

//         $po->deliverySchedules()->create([
//             'poItemId'       => $poItemId,
//             'sectorId'       => $schedule['sectorId']
//                                 ?? $schedule['sector_id']
//                                 ?? $schedule['deliverySectorId']
//                                 ?? $po->sectorId,
//             'scheduleNo'     => $schedule['scheduleNo'] ?? ($index + 1),
//             'scheduledDate'  => $schedule['scheduledDate'] ?? $po->expectedDeliveryDate,
//             'scheduledQty'   => $schedule['scheduledQty'] ?? 0,
//             'deliveryNoteNo' => $schedule['deliveryNoteNo'] ?? null,
//             'vehicleNo'      => $schedule['vehicleNo'] ?? null,
//             'driverName'     => $schedule['driverName'] ?? null,
//             'driverPhone'    => $schedule['driverPhone'] ?? null,
//             'remarks'        => $schedule['remarks'] ?? null,
//         ]);
//     }
// }


protected function syncDeliverySchedules(PurchaseOrder $po, array $schedules): void
{
    $po->load('items');

    $itemsByProduct = $po->items->groupBy('productId');
    $productMatchCounters = [];

    // Pass 1: resolve poItemId for every schedule row up front, so both the
    // reconciliation check and the create loop use the same resolved value.
    $resolved = [];

    foreach (($schedules ?? []) as $index => $schedule) {
        if (empty($schedule['scheduledQty'])) {
            continue;
        }

        $productId = !empty($schedule['productId']) ? (int) $schedule['productId'] : null;
        $poItemId  = $schedule['poItemId'] ?? null;

        // Validate provided poItemId
        if ($poItemId && !$po->items->contains('id', (int) $poItemId)) {
            $poItemId = null;
        }

        // Create-time positional fallback: itemIndex into the just-persisted items collection
        if (! $poItemId && array_key_exists('itemIndex', $schedule) && $schedule['itemIndex'] !== null && $schedule['itemIndex'] !== '') {
            $itemIndex = (int) $schedule['itemIndex'];
            $indexedItem = $po->items->values()->get($itemIndex);
            if ($indexedItem) {
                $poItemId = $indexedItem->id;
            }
        }

        // Always advance the product counter, whether we resolved via poItemId or not
        if ($productId !== null) {
            if (!isset($productMatchCounters[$productId])) {
                $productMatchCounters[$productId] = 0;
            }

            // If poItemId wasn't provided/valid, resolve it from the counter
            if (!$poItemId) {
                $matchingItems = $itemsByProduct->get($productId);
                if ($matchingItems && $matchingItems->isNotEmpty()) {
                    $poItem   = $matchingItems->get($productMatchCounters[$productId])
                                ?? $matchingItems->first();
                    $poItemId = $poItem?->id;
                }
            }

            // Always increment so the next schedule for this product gets the next item
            $productMatchCounters[$productId]++;
        }

        // Hard fallback — never let FK fail
        if (!$poItemId && $po->items->isNotEmpty()) {
            $poItemId = $po->items->first()->id;
        }

        $resolved[] = [
            'index'        => $index,
            'poItemId'     => $poItemId,
            'sectorId'     => $schedule['sectorId']
                                ?? $schedule['sector_id']
                                ?? $schedule['deliverySectorId']
                                ?? $po->sectorId,
            'scheduleNo'     => $schedule['scheduleNo'] ?? ($index + 1),
            'scheduledDate'  => $schedule['scheduledDate'] ?? $po->expectedDeliveryDate,
            'scheduledQty'   => (float) ($schedule['scheduledQty'] ?? 0),
            'deliveryNoteNo' => $schedule['deliveryNoteNo'] ?? null,
            'vehicleNo'      => $schedule['vehicleNo'] ?? null,
            'driverName'     => $schedule['driverName'] ?? null,
            'driverPhone'    => $schedule['driverPhone'] ?? null,
            'remarks'        => $schedule['remarks'] ?? null,
        ];
    }

    // Pass 2: reconcile — sum of scheduledQty per resolved poItemId must not
    // exceed that item's ordered quantity. Catches mis-split quantities
    // regardless of which caller (manual form, PR conversion, quotation
    // conversion) assembled the payload.
    $qtyByItemId = collect($resolved)
        ->filter(fn ($s) => $s['poItemId'] !== null)
        ->groupBy('poItemId')
        ->map(fn ($rows) => $rows->sum('scheduledQty'));

    foreach ($qtyByItemId as $poItemId => $scheduledTotal) {
        $item = $po->items->firstWhere('id', (int) $poItemId);
        if ($item && $scheduledTotal > (float) $item->quantity + 0.0001) {
            $label = $item->product->productName ?? "Item #{$item->id}";
            throw ValidationException::withMessages([
                'deliverySchedules' => [
                    "Scheduled quantity ({$scheduledTotal}) for \"{$label}\" exceeds ordered quantity ({$item->quantity}).",
                ],
            ]);
        }
    }

    // Pass 3: only delete + persist once validation has passed, so a bad
    // payload never wipes out the PO's existing (valid) schedules.
    $po->deliverySchedules()->delete();

    foreach ($resolved as $row) {
        $po->deliverySchedules()->create([
            'poItemId'       => $row['poItemId'],
            'sectorId'       => $row['sectorId'],
            'scheduleNo'     => $row['scheduleNo'],
            'scheduledDate'  => $row['scheduledDate'],
            'scheduledQty'   => $row['scheduledQty'],
            'deliveryNoteNo' => $row['deliveryNoteNo'],
            'vehicleNo'      => $row['vehicleNo'],
            'driverName'     => $row['driverName'],
            'driverPhone'    => $row['driverPhone'],
            'remarks'        => $row['remarks'],
        ]);
    }
}

}