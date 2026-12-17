<?php

namespace App\Services;

use App\Models\{
    PurchaseRequisition,
    PurchaseRequisitionItem,
    Sector,
    VendorScorecard,
    VendorQuotation,
    VendorQuotationApproval,
    QuotationComparison,
    Rfq,
    RfqItem,
    RfqVendor,
    User,
    Vendor
};
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;


class QuotationService
{
   public function create(Rfq $rfq, int $vendorId, array $data): VendorQuotation
   {
       if (! Vendor::query()->where('id', $vendorId)->exists()) {
           throw new \InvalidArgumentException("Vendor with ID {$vendorId} does not exist in vendors table");
       }

       $this->assertRfqAcceptsQuotations($rfq);
       $rfqVendor = $this->assertVendorInvitedToRfq($rfq, $vendorId);

    return DB::transaction(function () use ($rfq, $vendorId, $rfqVendor, $data) {
           $items = $data['items'] ?? [];
           unset($data['items']);

           $this->assertQuotationItemsBelongToRfq($rfq, $items);
        

           $quotation = VendorQuotation::create([
               ...$data,
               'quotationNo' => null,
               'rfqId' => $rfq->id,
               'vendorId' => $vendorId,
                'rfqVendorId' => $rfqVendor->id,
               'currency' => $data['currency'] ?? $rfq->currency ?? 'BDT',
               'status' => $data['status'] ?? 'draft',
               'createdBy' => auth()->id(),
                'submissionSource' => $data['submissionSource'] ?? 'internal',
                'submittedByName' => auth()->user()?->name,
                'submittedByEmail' => auth()->user()?->email,
           ]);
           $quotation->quotationNo = $this->generateQuotationNo();
            $quotation->save();

           $this->syncItems($quotation, $items);

           return $quotation;
       });
   }

   public function createPhonePrQuotation(int $vendorId, array $data): VendorQuotation
   {
       if (! Vendor::query()->where('id', $vendorId)->exists()) {
           throw new \InvalidArgumentException("Vendor with ID {$vendorId} does not exist in vendors table");
       }

       return DB::transaction(function () use ($vendorId, $data) {
           $items = $data['items'] ?? [];
           unset($data['items']);

           $scope = $this->assertAndResolvePhonePrItemScope(
               $items,
               isset($data['prId']) ? (int) $data['prId'] : null,
               isset($data['sectorId']) ? (int) $data['sectorId'] : null,
               null,
               isset($data['quotationGroupId']) ? (string) $data['quotationGroupId'] : null,
           );

           $quotation = VendorQuotation::create([
               ...$data,
               'quotationNo' => null,
               'rfqId' => null,
               'prId' => $scope['prId'],
               'vendorId' => $vendorId,
               'companyId' => $scope['companyId'],
               'sectorId' => $scope['sectorId'],
               'currency' => $data['currency'] ?? 'BDT',
               'status' => $data['status'] ?? 'draft',
               'createdBy' => auth()->id(),
               'submissionSource' => 'internal',
               'captureSource' => 'phone_pr',
               'submittedByName' => auth()->user()?->name,
               'submittedByEmail' => auth()->user()?->email,
           ]);
           $quotation->quotationNo = $this->generateQuotationNo();
           $quotation->save();

           $this->syncItems($quotation, $items);

           return $quotation;
       });
   }

    public function getPortalInvitationByToken(string $token): RfqVendor
    {
        $rfqVendor = RfqVendor::query()
            ->with([
                'vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type,approval_status,status,company_id',
                'rfq:id,rfqNo,prId,companyId,sectorId,title,description,issueDate,dueDate,currency,instructions,deliveryTerms,paymentTerms,targetVendorCategory,targetVendorType,status',
                'rfq.company:id,nameEn',
                'rfq.sector:id,name',
                'rfq.purchaseRequisition:id,prNo,title,status',
                'rfq.items:id,rfqId,productId,prItemId,quantity,uomId,baseQuantity,conversionFactor,estimatedPrice,estimatedAmount,specifications,remarks',
                'rfq.items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
            ])
            ->where('invitationToken', $token)
            ->first();

        if (! $rfqVendor) {
            throw ValidationException::withMessages([
                'token' => ['This quotation invitation link is invalid.'],
            ]);
        }

        $this->assertPortalInvitationAccessible($rfqVendor);

        return $rfqVendor;
    }

    public function getExistingPortalQuotation(RfqVendor $rfqVendor): ?VendorQuotation
    {
        return VendorQuotation::query()
            ->with([
                'vendor:id,vendor_code,display_name,legal_name,vendor_category,vendor_type,approval_status,status,company_id',
                'rfq:id,rfqNo,prId,companyId,sectorId,title,status,dueDate,currency',
                'rfqVendor',
                'items.product:id,productId,productName,unitId,categoryId,subCategoryId,childCategoryId',
            ])
            ->where(function ($query) use ($rfqVendor) {
                $query->where('rfqVendorId', $rfqVendor->id)
                    ->orWhere(function ($innerQuery) use ($rfqVendor) {
                        $innerQuery->where('rfqId', $rfqVendor->rfqId)
                            ->where('vendorId', $rfqVendor->vendorId);
                    });
            })
            ->first();
    }

    public function createOrUpdatePortalQuotation(RfqVendor $rfqVendor, array $data): VendorQuotation
    {
        $rfqVendor->loadMissing('rfq.items', 'vendor');
        $this->assertPortalInvitationAccessible($rfqVendor);

        return DB::transaction(function () use ($rfqVendor, $data) {
            $rfq = $rfqVendor->rfq;
            $items = $data['items'] ?? [];
            unset($data['items']);

            $this->assertQuotationItemsBelongToRfq($rfq, $items);

            $quotation = VendorQuotation::query()->firstOrNew([
                'rfqId' => $rfq->id,
                'vendorId' => $rfqVendor->vendorId,
            ]);

            if ($quotation->exists && ! in_array($quotation->status, ['draft', 'submitted'], true)) {
                throw ValidationException::withMessages([
                    'status' => ['This quotation can no longer be changed through the public portal.'],
                ]);
            }

            $quotation->fill([
                ...$data,
                'quotationNo' => $quotation->quotationNo ?: ($data['quotationNo'] ?? $this->generateQuotationNo()),
                'rfqId' => $rfq->id,
                'vendorId' => $rfqVendor->vendorId,
                'rfqVendorId' => $rfqVendor->id,
                'quotationDate' => $data['quotationDate'] ?? now()->toDateString(),
                'validUntil' => $data['validUntil'] ?? optional($rfq->dueDate)->toDateString() ?? now()->toDateString(),
                'currency' => $data['currency'] ?? $quotation->currency ?? $rfq->currency ?? 'BDT',
                'status' => 'draft',
                'createdBy' => $quotation->createdBy,
                'submissionSource' => 'portal',
                'submittedByName' => $data['submittedByName'] ?? $quotation->submittedByName ?? ($rfqVendor->vendor?->display_name ?: $rfqVendor->vendor?->legal_name),
                'submittedByEmail' => $data['submittedByEmail'] ?? $quotation->submittedByEmail ?? $rfqVendor->vendor?->email,
            ]);
            $quotation->save();

            $this->syncItems($quotation, $items);
            $this->markQuotationSubmitted($quotation, $rfqVendor);

            return $quotation->fresh(['vendor', 'rfq', 'rfqVendor', 'items.product']);
        });
    }

    public function update(VendorQuotation $quotation, array $data): VendorQuotation
    {
        if ($quotation->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft quotations can be updated.'],
            ]);
        }

        return DB::transaction(function () use ($quotation, $data) {
            $items = $data['items'] ?? null;
            unset($data['items']);

            if (is_array($items)) {
                $quotation->loadMissing('rfq', 'purchaseRequisition');
                if ($quotation->rfqId) {
                    $this->assertQuotationItemsBelongToRfq($quotation->rfq, $items);
                } else {
                    $scope = $this->assertAndResolvePhonePrItemScope(
                        $items,
                        $quotation->prId ? (int) $quotation->prId : null,
                        isset($data['sectorId']) ? (int) $data['sectorId'] : ($quotation->sectorId ? (int) $quotation->sectorId : null),
                        (int) $quotation->id,
                        $quotation->quotationGroupId ? (string) $quotation->quotationGroupId : null,
                    );
                    $data['prId'] = $scope['prId'];
                    $data['companyId'] = $scope['companyId'];
                    $data['sectorId'] = $scope['sectorId'];
                }
            }

            $quotation->update($data);

            if (is_array($items)) {
                $this->syncItems($quotation, $items);
            } else {
                $this->refreshTotals($quotation);
            }

            return $quotation;
        });
    }

    public function submit(VendorQuotation $quotation): VendorQuotation
    {
        $quotation->loadMissing('rfq', 'items', 'purchaseRequisition');

        if ($quotation->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft quotations can be submitted.'],
            ]);
        }

        $rfqVendor = null;
        if ($quotation->rfqId) {
            $this->assertRfqAcceptsQuotations($quotation->rfq);
            $rfqVendor = $this->assertVendorInvitedToRfq($quotation->rfq, (int) $quotation->vendorId);
        }

        if ($quotation->items->isEmpty()) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one quoted line before submitting this quotation.'],
            ]);
        }

        $this->refreshTotals($quotation);
        if ($quotation->rfqId) {
            $this->markQuotationSubmitted($quotation, $rfqVendor);
        } else {
            $quotation->update(['status' => 'submitted']);
        }

        return $quotation;
    }

    public function evaluate(VendorQuotation $quotation, array $scores): VendorQuotation
    {
        $quotation->update($scores + [
            'status' => 'under_review',
            'evaluatedBy' => auth()->id(),
            'evaluatedAt' => now(),
        ]);

        $quotation->rfq()?->update(['status' => 'under_evaluation']);

        return $quotation;
    }

    public function shortlist(VendorQuotation $quotation): VendorQuotation
    {
        $quotation->shortlist();
        $quotation->rfq()?->update(['status' => 'under_evaluation']);
        return $quotation;
    }

    public function select(VendorQuotation $quotation, int $userId, array $payload = []): VendorQuotation
    {
        $awardedItemIds = $payload['awardedItemIds'] ?? null;
        $this->applyQuotationAwardLineSelection($quotation, $awardedItemIds);
        $quotation->refresh();

        if (! $quotation->rfqId) {
            $quotation->select($userId);
            $quotation->refresh();
            $this->refreshTotalsFromAwardedLines($quotation);
            $this->syncLinkedPurchaseRequisitionProgress($quotation);

            return $quotation->fresh(['items.product', 'items.prItem', 'vendor', 'rfq', 'purchaseRequisition']);
        }

        $quotation->loadMissing('rfq.purchaseRequisition');

        if (! in_array($quotation->status, ['submitted', 'under_review', 'shortlisted', 'selected'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only submitted or shortlisted quotations can be selected.'],
            ]);
        }

        $selectedQuotation = VendorQuotation::query()
            ->where('rfqId', $quotation->rfqId)
            ->where('status', 'selected')
            ->first();

        if ($selectedQuotation && (int) $selectedQuotation->id !== (int) $quotation->id) {
            throw ValidationException::withMessages([
                'status' => ['A quotation has already been selected for this RFQ.'],
            ]);
        }

        $this->refreshTotalsFromAwardedLines($quotation);
        $this->calculateAndRank($quotation->rfq);
        $quotation->refresh();
        $quotation->select($userId);
        $this->autoRejectCompetingQuotations($quotation);
        $this->calculateAndRank($quotation->rfq->fresh());
        $quotation->rfq()?->update(['status' => 'evaluated']);
        $this->syncLinkedPurchaseRequisitionProgress($quotation->fresh());

        return $quotation->fresh(['items.product', 'items.prItem', 'vendor', 'rfq', 'purchaseRequisition']);
    }

    public function reject(VendorQuotation $quotation, string $reason): VendorQuotation
    {
        $quotation->reject($reason);
        return $quotation;
    }

    /**
     * Cancel a vendor quotation, but only if goods receiving against the linked purchase
     * order(s) has NOT been fully completed. If GRN is already complete, cancellation is
     * blocked. Otherwise the quotation is cancelled and the linked purchase requisition is
     * reverted back to 'approved' so it becomes eligible for re-quotation/re-processing.
     */
    public function cancel(VendorQuotation $quotation, ?string $reason = null): VendorQuotation
    {
        if ($this->isGrnCompleteForQuotation($quotation)) {
            throw ValidationException::withMessages([
                'status' => ['This quotation cannot be cancelled because goods receiving against its purchase order has already been completed.'],
            ]);
        }

        return DB::transaction(function () use ($quotation, $reason) {
            $quotation->cancel($reason);

            $quotation->loadMissing('rfq.purchaseRequisition', 'purchaseRequisition');
            $pr = $quotation->purchaseRequisition ?? $quotation->rfq?->purchaseRequisition;

            if ($pr) {
                $pr->update(['status' => 'approved']);
            }

            return $quotation->fresh(['items.product', 'items.prItem', 'vendor', 'rfq', 'purchaseRequisition']);
        });
    }

    /**
     * A quotation's GRN is considered "complete" only if it has at least one purchase order,
     * at least one GRN exists against those purchase order(s), and none of those GRNs have a
     * status other than 'completed'.
     */
    protected function isGrnCompleteForQuotation(VendorQuotation $quotation): bool
    {
        $poIds = DB::table('purchase_orders')
            ->where('quotationId', $quotation->id)
            ->whereNull('deleted_at')
            ->pluck('id');

        if ($poIds->isEmpty()) {
            return false;
        }

        $grnQuery = DB::table('goods_receive_notes')
            ->whereIn('poId', $poIds)
            ->whereNull('deleted_at');

        if (! (clone $grnQuery)->exists()) {
            return false;
        }

        return ! (clone $grnQuery)->where('status', '!=', 'completed')->exists();
    }

    public function submitPhoneQuotationForApproval(VendorQuotation $quotation, int $assignedToUserId, ?string $comments = null): VendorQuotation
    {
        if ($quotation->captureSource !== 'phone_pr' || $quotation->rfqId) {
            throw ValidationException::withMessages([
                'quotationId' => ['Only phone/PR quotations can be submitted through this workflow.'],
            ]);
        }

        if ($quotation->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft manual quotations can be submitted for approval.'],
            ]);
        }

        $quotation->loadMissing('items');
        if ($quotation->items->isEmpty()) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one line before submitting for approval.'],
            ]);
        }

        $this->refreshTotals($quotation);
        $quotation->approvals()->delete();
        $quotation->approvals()->create([
            'stepOrder' => 1,
            'stepName' => 'Manual Quotation Approval',
            'assignedToUserId' => $assignedToUserId,
            'status' => 'pending',
            'assignedAt' => now(),
            'comments' => $comments,
        ]);
        $quotation->update(['status' => 'pending_approval']);

        return $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    }

    /**
     * Submit every draft phone/PR manual quotation on a purchase requisition for approval in
     * a single action, so the user doesn't need to open and submit each vendor quotation one by one.
     *
     * @return list<VendorQuotation>
     */
    public function submitAllPhonePrForApproval(int $prId, int $assignedToUserId, ?string $comments = null): array
    {
        if ($prId <= 0) {
            throw ValidationException::withMessages([
                'prId' => ['A purchase requisition is required.'],
            ]);
        }

        return DB::transaction(function () use ($prId, $assignedToUserId, $comments) {
            $quotations = VendorQuotation::query()
                ->with('items')
                ->where('captureSource', 'phone_pr')
                ->whereNull('rfqId')
                ->where('prId', $prId)
                ->where('status', 'draft')
                ->lockForUpdate()
                ->get();

            if ($quotations->isEmpty()) {
                throw ValidationException::withMessages([
                    'prId' => ['No draft manual quotations were found for this purchase requisition.'],
                ]);
            }

            $submitted = [];
            foreach ($quotations as $quotation) {
                // Skip drafts with no line items instead of failing the whole batch.
                if ($quotation->items->isEmpty()) {
                    continue;
                }

                $this->refreshTotals($quotation);
                $quotation->approvals()->delete();
                $quotation->approvals()->create([
                    'stepOrder' => 1,
                    'stepName' => 'Manual Quotation Approval',
                    'assignedToUserId' => $assignedToUserId,
                    'status' => 'pending',
                    'assignedAt' => now(),
                    'comments' => $comments,
                ]);
                $quotation->update(['status' => 'pending_approval']);
                $submitted[] = $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy']);
            }

            if (empty($submitted)) {
                throw ValidationException::withMessages([
                    'prId' => ['Draft quotations on this purchase requisition have no line items to submit.'],
                ]);
            }

            return $submitted;
        });
    }

    public function savePhonePrAwardLines(VendorQuotation $quotation, array $payload): VendorQuotation
    {
        if ($quotation->captureSource !== 'phone_pr' || $quotation->rfqId) {
            throw ValidationException::withMessages([
                'quotationId' => ['Only phone/PR quotations can use this action.'],
            ]);
        }

        if ($quotation->status !== 'pending_approval') {
            throw ValidationException::withMessages([
                'status' => ['Award lines can only be saved while the quotation is pending approval.'],
            ]);
        }

        $awardedItemIds = $payload['awardedItemIds'] ?? [];
        $this->applyQuotationAwardLineSelection($quotation, $awardedItemIds);
        $quotation->refresh();
        $this->refreshTotalsFromAwardedLines($quotation);

        return $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy', 'items.product', 'items.prItem']);
    }

    public function approvePhoneQuotation(VendorQuotation $quotation, int $userId, ?string $comments = null, array $payload = []): VendorQuotation
    {
        if ($quotation->status !== 'pending_approval') {
            throw ValidationException::withMessages([
                'status' => ['Only pending manual quotations can be approved.'],
            ]);
        }

        $awardedItemIds = $payload['awardedItemIds'] ?? null;
        $this->applyQuotationAwardLineSelection($quotation, $awardedItemIds);

        /** @var VendorQuotationApproval|null $pending */
        $pending = $quotation->approvals()->where('status', 'pending')->orderBy('stepOrder')->first();
        if (! $pending) {
            throw ValidationException::withMessages([
                'approval' => ['No pending approval step exists for this quotation.'],
            ]);
        }

        $user = User::query()->find($userId);
        if (! $user || ! $this->userCanApprovePhoneQuotation($user, $pending)) {
            throw ValidationException::withMessages([
                'approval' => ['You are not assigned to approve this quotation.'],
            ]);
        }

        $pending->update([
            'status' => 'approved',
            'actedByUserId' => $userId,
            'actedAt' => now(),
            'comments' => $comments ?? $pending->comments,
        ]);

        $quotation->update([
            'status' => 'selected',
            'selectedBy' => $userId,
            'selectedAt' => now(),
        ]);

        $quotation->refresh();
        $this->refreshTotalsFromAwardedLines($quotation);
        $this->syncLinkedPurchaseRequisitionProgress($quotation);

        return $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy', 'items.product', 'items.prItem']);
    }

    public function rejectPhoneQuotation(VendorQuotation $quotation, int $userId, string $reason): VendorQuotation
    {
        if ($quotation->status !== 'pending_approval') {
            throw ValidationException::withMessages([
                'status' => ['Only pending manual quotations can be rejected.'],
            ]);
        }

        /** @var VendorQuotationApproval|null $pending */
        $pending = $quotation->approvals()->where('status', 'pending')->orderBy('stepOrder')->first();
        if ($pending) {
            $pending->update([
                'status' => 'rejected',
                'actedByUserId' => $userId,
                'actedAt' => now(),
                'comments' => $reason,
            ]);
        }

        $quotation->update([
            'status' => 'rejected',
            'evaluationRemarks' => $reason,
        ]);

        return $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy']);
    }

    /**
     * Award selected phone/PR quotation lines for a purchase requisition, approve those
     * quotations, and cancel every other pending_approval quotation on the PR with no selected lines.
     *
     * @param  array{prId:int, lines:list<array{quotationItemId:int, awardedQty:float|int|string}>, comments?:string|null}  $payload
     * @return list<VendorQuotation>
     */
    public function approvePhonePrBatch(int $userId, array $payload): array
    {
        $prId = (int) ($payload['prId'] ?? 0);
        $lines = collect($payload['lines'] ?? []);
        $comments = $payload['comments'] ?? null;

        if ($prId <= 0 || $lines->isEmpty()) {
            throw ValidationException::withMessages([
                'lines' => ['Select at least one quotation line to award.'],
            ]);
        }

        $pr = PurchaseRequisition::query()->with('items')->find($prId);
        if (! $pr) {
            throw ValidationException::withMessages([
                'prId' => ['The selected purchase requisition could not be loaded.'],
            ]);
        }

        $awardByItemId = [];
        foreach ($lines as $index => $line) {
            $itemId = (int) ($line['quotationItemId'] ?? 0);
            $awardedQty = (float) ($line['awardedQty'] ?? 0);
            if ($itemId <= 0) {
                throw ValidationException::withMessages([
                    "lines.{$index}.quotationItemId" => ['A valid quotation line id is required.'],
                ]);
            }
            if ($awardedQty <= 0) {
                throw ValidationException::withMessages([
                    "lines.{$index}.awardedQty" => ['Awarded quantity must be greater than zero.'],
                ]);
            }
            if (isset($awardByItemId[$itemId])) {
                throw ValidationException::withMessages([
                    "lines.{$index}.quotationItemId" => ['Duplicate quotation line in the award payload.'],
                ]);
            }
            $awardByItemId[$itemId] = $awardedQty;
        }

        return DB::transaction(function () use ($pr, $prId, $awardByItemId, $userId, $comments) {
            $quotations = VendorQuotation::query()
                ->with(['items.prItem', 'approvals'])
                ->where('captureSource', 'phone_pr')
                ->whereNull('rfqId')
                ->where('prId', $prId)
                ->get();

            if ($quotations->isEmpty()) {
                throw ValidationException::withMessages([
                    'prId' => ['No manual quotations were found for this purchase requisition.'],
                ]);
            }

            $itemsById = $quotations->flatMap(fn (VendorQuotation $q) => $q->items)->keyBy('id');
            $selectedQuotationIds = [];

            foreach ($awardByItemId as $itemId => $awardedQty) {
                $item = $itemsById->get($itemId);
                if (! $item) {
                    throw ValidationException::withMessages([
                        'lines' => ["Quotation line {$itemId} does not belong to this purchase requisition."],
                    ]);
                }

                $quotation = $quotations->firstWhere('id', (int) $item->quotationId);
                if (! $quotation || $quotation->status !== 'pending_approval') {
                    throw ValidationException::withMessages([
                        'lines' => ["Quotation line {$itemId} is not on a pending approval manual quotation."],
                    ]);
                }

                $quotedQty = (float) $item->quantity;
                if ($awardedQty - $quotedQty > 0.0001) {
                    throw ValidationException::withMessages([
                        'lines' => ["Awarded quantity for line {$itemId} cannot exceed the quoted quantity ({$quotedQty})."],
                    ]);
                }

                $selectedQuotationIds[(int) $quotation->id] = true;
            }

            $awardedByPrItem = [];
            foreach ($awardByItemId as $itemId => $awardedQty) {
                $item = $itemsById->get($itemId);
                $prItemId = (int) ($item->prItemId ?: $item->prItem?->id ?: 0);
                if ($prItemId <= 0) {
                    continue;
                }
                $awardedByPrItem[$prItemId] = ($awardedByPrItem[$prItemId] ?? 0) + $awardedQty;
            }

            $prItemsById = $pr->items->keyBy('id');
            foreach ($awardedByPrItem as $prItemId => $totalAwarded) {
                $prItem = $prItemsById->get($prItemId);
                if (! $prItem) {
                    continue;
                }
                $requested = (float) ($prItem->quantity ?? 0);
                if ($requested > 0 && $totalAwarded - $requested > 0.0001) {
                    throw ValidationException::withMessages([
                        'lines' => [
                            sprintf(
                                'Total awarded quantity for PR line %s (%.4f) exceeds the requested quantity (%.4f).',
                                $prItemId,
                                $totalAwarded,
                                $requested
                            ),
                        ],
                    ]);
                }
            }

            $this->assertUserCanApprovePhoneQuotations(
                $quotations->whereIn('id', array_keys($selectedQuotationIds)),
                $userId
            );

            $cancelReason = 'Cancelled because other quotations were awarded for this purchase requisition.';
            $results = [];

            foreach ($quotations as $quotation) {
                $quotationId = (int) $quotation->id;
                $selectedItemIds = $quotation->items
                    ->pluck('id')
                    ->map(fn ($id) => (int) $id)
                    ->filter(fn (int $id) => isset($awardByItemId[$id]))
                    ->values()
                    ->all();

                if ($selectedItemIds !== []) {
                    foreach ($quotation->items as $item) {
                        $itemId = (int) $item->id;
                        if (isset($awardByItemId[$itemId])) {
                            $this->applyAwardedQuantityToLine($item, (float) $awardByItemId[$itemId]);
                        } else {
                            $item->forceFill([
                                'isAwarded' => false,
                                'awardedQty' => null,
                            ])->save();
                        }
                    }

                    $this->completePhoneQuotationApproval($quotation, $userId, $comments);
                    $quotation->refresh();
                    $this->refreshTotalsFromAwardedLines($quotation);
                    $results[] = $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy', 'items.product', 'items.prItem', 'vendor', 'purchaseRequisition']);
                    continue;
                }

                if ($quotation->status === 'pending_approval') {
                    $this->rejectPhoneQuotation($quotation, $userId, $cancelReason);
                    $quotation->load('items');
                    foreach ($quotation->items as $item) {
                        $item->forceFill([
                            'isAwarded' => false,
                            'awardedQty' => null,
                        ])->save();
                    }
                    $results[] = $quotation->fresh(['approvals.assignedTo', 'approvals.actedBy', 'items.product', 'items.prItem', 'vendor', 'purchaseRequisition']);
                }
            }

            app(PurchaseRequisitionService::class)->updateOrderedProgress($pr->fresh());

            return $results;
        });
    }

    /**
     * Manual phone/PR approve: assignee, admin/superadmin, or quotation.approve
     * (same pattern as ProductRequest::canApprove).
     */
    protected function userCanApprovePhoneQuotation(User $user, VendorQuotationApproval $pending): bool
    {
        if ((bool) $user->isSuperAdmin || (bool) $user->isAdmin) {
            return true;
        }

        if (method_exists($user, 'hasRolePermission') && $user->hasRolePermission('quotation.approve')) {
            return true;
        }

        return (int) $pending->assignedToUserId === (int) $user->id;
    }

    /**
     * @param  \Illuminate\Support\Collection<int, VendorQuotation>  $quotations
     */
    protected function assertUserCanApprovePhoneQuotations(Collection $quotations, int $userId): void
    {
        $user = User::query()->find($userId);
        if (! $user) {
            throw ValidationException::withMessages([
                'approval' => ['You are not assigned to approve one or more selected quotations.'],
            ]);
        }

        foreach ($quotations as $quotation) {
            /** @var VendorQuotationApproval|null $pending */
            $pending = $quotation->approvals->where('status', 'pending')->sortBy('stepOrder')->first()
                ?? $quotation->approvals()->where('status', 'pending')->orderBy('stepOrder')->first();

            if (! $pending) {
                throw ValidationException::withMessages([
                    'approval' => ["No pending approval step exists for quotation {$quotation->quotationNo}."],
                ]);
            }

            if (! $this->userCanApprovePhoneQuotation($user, $pending)) {
                throw ValidationException::withMessages([
                    'approval' => ['You are not assigned to approve one or more selected quotations.'],
                ]);
            }
        }
    }

    protected function completePhoneQuotationApproval(VendorQuotation $quotation, int $userId, ?string $comments = null): void
    {
        /** @var VendorQuotationApproval|null $pending */
        $pending = $quotation->approvals()->where('status', 'pending')->orderBy('stepOrder')->first();
        if (! $pending) {
            throw ValidationException::withMessages([
                'approval' => ['No pending approval step exists for this quotation.'],
            ]);
        }

        $pending->update([
            'status' => 'approved',
            'actedByUserId' => $userId,
            'actedAt' => now(),
            'comments' => $comments ?? $pending->comments,
        ]);

        $quotation->update([
            'status' => 'selected',
            'selectedBy' => $userId,
            'selectedAt' => now(),
        ]);
    }

    protected function applyAwardedQuantityToLine($item, float $awardedQty): void
    {
        $unitPrice = (float) ($item->unitPrice ?? 0);
        $discountPercent = (float) ($item->discountPercent ?? 0);
        $taxRate = (float) ($item->taxRate ?? 0);
        $quotedQty = (float) ($item->quantity ?? 0);

        $grossAmount = $awardedQty * $unitPrice;
        if ($discountPercent > 0) {
            $discount = $grossAmount * ($discountPercent / 100);
        } elseif ($quotedQty > 0 && (float) ($item->discount ?? 0) > 0) {
            $discount = ((float) $item->discount) * ($awardedQty / $quotedQty);
        } else {
            $discount = 0.0;
        }

        $netAmount = max($grossAmount - $discount, 0);
        $taxAmount = $netAmount * ($taxRate / 100);
        $conversionFactor = (float) ($item->conversionFactor ?? 1);

        $item->forceFill([
            'isAwarded' => true,
            'awardedQty' => $awardedQty,
            'discount' => $discount,
            'taxAmount' => $taxAmount,
            'amount' => $netAmount,
            'baseQuantity' => $awardedQty * $conversionFactor,
        ])->save();
    }

    public function generateComparison(Rfq $rfq): QuotationComparison
    {
        return QuotationComparison::create([
            'rfqId' => $rfq->id,
            'comparisonNo' => 'CMP-' . now()->timestamp,
            'comparisonDate' => now(),
            'preparedBy' => auth()->id(),
        ]);
    }

    public function getComparisonData(Rfq $rfq): array
    {
        return $rfq->quotations()->with('items')->get()->toArray();
    }

    public function calculateScores(VendorQuotation $quotation, array $weights): array
    {
        $quotation->loadMissing('rfq');

        if (! $quotation->rfq) {
            return [
                'priceScore' => 0,
                'deliveryScore' => 0,
                'qualityScore' => 0,
                'totalScore' => 0,
                'rank' => $quotation->rank,
            ];
        }

        $this->calculateAndRank($quotation->rfq);
        $quotation->refresh();

        return [
            'priceScore' => (float) ($quotation->priceScore ?? 0),
            'deliveryScore' => (float) ($quotation->deliveryScore ?? 0),
            'qualityScore' => (float) ($quotation->qualityScore ?? 0),
            'totalScore' => (float) ($quotation->totalScore ?? 0),
            'rank' => $quotation->rank,
        ];
    }

    public function rankQuotations(Rfq $rfq)
    {
        return $rfq->quotations()->orderByDesc('totalScore')->get();
    }

    public function recommendBest(Rfq $rfq): ?VendorQuotation
    {
        return $rfq->quotations()->orderByDesc('totalScore')->first();
    }

    

public function calculateAndRank(Rfq $rfq): Collection
{
    $quotations = $rfq->quotations()
        ->with(['vendor', 'items'])
        ->whereIn('status', $this->rankableQuotationStatuses())
        ->get();

    if ($quotations->count() === 0) {
        return collect();
    }

    $rfqProductIds = $rfq->items()->pluck('productId')->filter()->unique()->values();
    if ($rfqProductIds->isEmpty()) {
        $rfqProductIds = $quotations->flatMap(fn (VendorQuotation $quotation) => $quotation->items->pluck('productId'))
            ->filter()
            ->unique()
            ->values();
    }

    $scorecards = VendorScorecard::query()
        ->whereIn('vendorId', $quotations->pluck('vendorId')->unique()->values())
        ->when($rfqProductIds->isNotEmpty(), fn ($query) => $query->whereIn('productId', $rfqProductIds))
        ->orderByDesc('scoreDate')
        ->orderByDesc('id')
        ->get()
        ->groupBy(fn (VendorScorecard $scorecard) => $scorecard->vendorId . '-' . $scorecard->productId);

    $lowestPrice = $quotations->min('grandTotal');
    $fastestDelivery = $quotations->min('deliveryDays');

    foreach ($quotations as $q) {
        $priceScore = $lowestPrice > 0
            ? ($lowestPrice / $q->grandTotal) * 100
            : 0;

        $deliveryScore = $fastestDelivery > 0
            ? ($fastestDelivery / $q->deliveryDays) * 100
            : 0;

        $vendorRatingScore = round(($q->vendor->rating ?? 0) * 20, 2); // 0–5 -> 0–100
        $historicalProductScore = $this->resolveHistoricalProductScore((int) $q->vendorId, $rfqProductIds, $scorecards);
        $qualityScore = $historicalProductScore ?? $vendorRatingScore;

        $totalScore =
            ($priceScore * 0.4) +
            ($deliveryScore * 0.3) +
            ($qualityScore * 0.3);

        $q->update([
            'priceScore' => round($priceScore, 2),
            'deliveryScore' => round($deliveryScore, 2),
            'qualityScore' => round($qualityScore, 2),
            'totalScore' => round($totalScore, 2),
        ]);

        $q->setAttribute('vendorRatingScore', $vendorRatingScore);
        $q->setAttribute('historicalProductScore', $historicalProductScore);
        $q->setAttribute('qualityScoreSource', $historicalProductScore !== null ? 'historical_product_score' : 'vendor_rating');
    }

    // Rank
    $ranked = $quotations->sortByDesc('totalScore')->values();

    foreach ($ranked as $index => $q) {
        VendorQuotation::query()->whereKey($q->id)->update(['rank' => $index + 1]);
        $q->rank = $index + 1;
    }

    return $ranked;
}

protected function autoRejectCompetingQuotations(VendorQuotation $selectedQuotation): void
{
    $selectedQuotation->loadMissing('rfq.purchaseRequisition');

    $rfqNo = $selectedQuotation->rfq?->rfqNo ?? ('RFQ #' . $selectedQuotation->rfqId);
    $prNo = $selectedQuotation->rfq?->purchaseRequisition?->prNo;

    $automaticReason = $prNo
        ? sprintf(
            'Automatically rejected because quotation %s was selected for RFQ %s linked to purchase requisition %s.',
            $selectedQuotation->quotationNo,
            $rfqNo,
            $prNo,
        )
        : sprintf(
            'Automatically rejected because quotation %s was selected for RFQ %s.',
            $selectedQuotation->quotationNo,
            $rfqNo,
        );

    VendorQuotation::query()
        ->where('rfqId', $selectedQuotation->rfqId)
        ->whereKeyNot($selectedQuotation->id)
        ->whereNotIn('status', ['rejected', 'expired'])
        ->get()
        ->each(function (VendorQuotation $quotation) use ($automaticReason): void {
            $existingRemarks = trim((string) ($quotation->evaluationRemarks ?? ''));

            $quotation->reject($existingRemarks !== ''
                ? $existingRemarks . "\n\n" . $automaticReason
                : $automaticReason);
        });
}

protected function rankableQuotationStatuses(): array
{
    return ['submitted', 'under_review', 'shortlisted', 'selected', 'rejected'];
}

protected function resolveHistoricalProductScore(int $vendorId, Collection $productIds, Collection $scorecards): ?float
{
    if ($productIds->isEmpty()) {
        return null;
    }

    $scores = $productIds
        ->map(function (int $productId) use ($vendorId, $scorecards) {
            $latest = $scorecards->get($vendorId . '-' . $productId)?->first();

            return $latest?->totalScore;
        })
        ->filter(fn ($score) => $score !== null)
        ->values();

    if ($scores->isEmpty()) {
        return null;
    }

    return round((float) $scores->avg(), 2);
}

protected function syncItems(VendorQuotation $quotation, array $items): void
{
    $quotation->items()->delete();

    foreach ($items as $item) {
        $item = app(UnitConversionService::class)->normalizeLineItem(
            $item,
            isset($item['productId']) ? (int) $item['productId'] : null,
            isset($quotation->companyId) ? (int) $quotation->companyId : null,
            isset($quotation->vendorId) ? (int) $quotation->vendorId : null,
            'purchase'
        );
        $quantity = (float) ($item['quantity'] ?? 0);
        $unitPrice = (float) ($item['unitPrice'] ?? 0);
        $discount = (float) ($item['discount'] ?? 0);
        $discountPercent = (float) ($item['discountPercent'] ?? 0);
        $grossAmount = $quantity * $unitPrice;

        if ($discount <= 0 && $discountPercent > 0) {
            $discount = $grossAmount * ($discountPercent / 100);
        }

        $netAmount = max($grossAmount - $discount, 0);
        $taxRate = (float) ($item['taxRate'] ?? 0);
        $taxAmount = $netAmount * ($taxRate / 100);

        $quotation->items()->create([
            'rfqItemId' => $item['rfqItemId'] ?? null,
            'prItemId' => $item['prItemId'] ?? null,
            'productId' => $item['productId'],
            'quantity' => $quantity,
            'uomId' => $item['uomId'] ?? null,
            'conversionFactor' => (float) ($item['conversionFactor'] ?? 1),
            'baseQuantity' => (float) ($item['baseQuantity'] ?? ($quantity * (float) ($item['conversionFactor'] ?? 1))),
            'unitPrice' => $unitPrice,
            'discount' => $discount,
            'discountPercent' => $discountPercent,
            'taxRate' => $taxRate,
            'taxAmount' => $taxAmount,
            'amount' => $netAmount,
            'leadTimeDays' => $item['leadTimeDays'] ?? null,
            'warrantyDays' => $item['warrantyDays'] ?? null,
            'warrantyTerms' => $item['warrantyTerms'] ?? null,
            'brand' => $item['brand'] ?? null,
            'origin' => $item['origin'] ?? null,
            'specifications' => $item['specifications'] ?? null,
            'remarks' => $item['remarks'] ?? null,
            'isAwarded' => (bool) ($item['isAwarded'] ?? true),
        ]);
    }

    $this->refreshTotals($quotation);
}

protected function refreshTotals(VendorQuotation $quotation): void
{
    $quotation->loadMissing('items');

    $subtotal = (float) $quotation->items->sum('amount');
    $taxAmount = (float) $quotation->items->sum('taxAmount');
    $discountAmount = (float) $quotation->items->sum('discount');
    $freightCharges = (float) ($quotation->freightCharges ?? 0);
    $otherCharges = (float) ($quotation->otherCharges ?? 0);

    $quotation->update([
        'subtotal' => $subtotal,
        'taxAmount' => $taxAmount,
        'discountAmount' => $discountAmount,
        'grandTotal' => max($subtotal + $taxAmount + $freightCharges + $otherCharges, 0),
    ]);
}

/**
 * Recalculate header totals using only awarded lines (after selection / approval).
 */
protected function refreshTotalsFromAwardedLines(VendorQuotation $quotation): void
{
    $quotation->loadMissing('items');
    $items = $quotation->items->where('isAwarded', true);
    $subtotal = (float) $items->sum('amount');
    $taxAmount = (float) $items->sum('taxAmount');
    $discountAmount = (float) $items->sum('discount');
    $freightCharges = (float) ($quotation->freightCharges ?? 0);
    $otherCharges = (float) ($quotation->otherCharges ?? 0);

    $quotation->update([
        'subtotal' => $subtotal,
        'taxAmount' => $taxAmount,
        'discountAmount' => $discountAmount,
        'grandTotal' => max($subtotal + $taxAmount + $freightCharges + $otherCharges, 0),
    ]);
}

/**
 * @param  list<int>|null  $awardedItemIds
 */
protected function applyQuotationAwardLineSelection(VendorQuotation $quotation, ?array $awardedItemIds): void
{
    $quotation->loadMissing('items');
    $allIds = $quotation->items->pluck('id')->map(fn ($id) => (int) $id)->values()->all();

    if ($awardedItemIds === null || $awardedItemIds === []) {
        $awarded = $allIds;
    } else {
        $awarded = collect($awardedItemIds)->map(fn ($id) => (int) $id)->unique()->values()->all();
        $invalid = collect($awarded)->diff($allIds);
        if ($invalid->isNotEmpty()) {
            throw ValidationException::withMessages([
                'awardedItemIds' => ['One or more line ids do not belong to this quotation.'],
            ]);
        }
        if ($awarded === []) {
            throw ValidationException::withMessages([
                'awardedItemIds' => ['Select at least one quotation line to award.'],
            ]);
        }
    }

    foreach ($quotation->items as $item) {
        $item->forceFill([
            'isAwarded' => in_array((int) $item->id, $awarded, true),
        ])->save();
    }
}

protected function syncLinkedPurchaseRequisitionProgress(VendorQuotation $quotation): void
{
    $quotation->loadMissing('rfq.purchaseRequisition', 'purchaseRequisition');
    $pr = $quotation->purchaseRequisition ?? $quotation->rfq?->purchaseRequisition;
    if ($pr) {
        app(PurchaseRequisitionService::class)->updateOrderedProgress($pr->fresh());
    }
}

protected function assertRfqAcceptsQuotations(?Rfq $rfq): void
{
    if (! $rfq) {
        throw ValidationException::withMessages([
            'rfqId' => ['The selected RFQ could not be loaded.'],
        ]);
    }

    if (! $rfq->canReceiveQuotations()) {
        throw ValidationException::withMessages([
            'rfqId' => ['Quotations can only be created or submitted for sent, open RFQs.'],
        ]);
    }
}

protected function assertVendorInvitedToRfq(Rfq $rfq, int $vendorId): RfqVendor
{
    $rfqVendor = $rfq->rfqVendors()->where('vendorId', $vendorId)->first();

    if (! $rfqVendor) {
        throw ValidationException::withMessages([
            'vendorId' => ['The selected vendor was not invited to this RFQ.'],
        ]);
    }

    return $rfqVendor;
}

protected function assertQuotationItemsBelongToRfq(?Rfq $rfq, array $items): void
{
    if (! $rfq) {
        throw ValidationException::withMessages([
            'rfqId' => ['The selected RFQ could not be loaded.'],
        ]);
    }

    if (empty($items)) {
        throw ValidationException::withMessages([
            'items' => ['At least one RFQ line is required for this quotation.'],
        ]);
    }

    $rfqItemIds = collect($items)
        ->pluck('rfqItemId')
        ->filter()
        ->map(fn ($id) => (int) $id)
        ->values();

    $rfqItems = RfqItem::query()
        ->where('rfqId', $rfq->id)
        ->whereIn('id', $rfqItemIds)
        ->get()
        ->keyBy('id');

    $missingItemIds = $rfqItemIds->diff($rfqItems->keys());

    if ($missingItemIds->isNotEmpty()) {
        throw ValidationException::withMessages([
            'items' => ['One or more quoted lines do not belong to the selected RFQ.'],
        ]);
    }

    foreach ($items as $index => $item) {
        $rfqItem = $rfqItems->get((int) ($item['rfqItemId'] ?? 0));

        if (! $rfqItem) {
            continue;
        }

        if ((int) ($item['productId'] ?? 0) !== (int) $rfqItem->productId) {
            throw ValidationException::withMessages([
                "items.{$index}.productId" => ['The selected product does not match the RFQ line.'],
            ]);
        }
    }
}

protected function assertQuotationItemsBelongToPr(?PurchaseRequisition $pr, array $items): void
{
    if (! $pr) {
        throw ValidationException::withMessages([
            'prId' => ['The selected purchase requisition could not be loaded.'],
        ]);
    }

    if (empty($items)) {
        throw ValidationException::withMessages([
            'items' => ['At least one PR line is required for this quotation.'],
        ]);
    }

    $prItemIds = collect($items)
        ->pluck('prItemId')
        ->filter()
        ->map(fn ($id) => (int) $id)
        ->values();

    $prItems = PurchaseRequisitionItem::query()
        ->where('prId', $pr->id)
        ->whereIn('id', $prItemIds)
        ->get()
        ->keyBy('id');

    $missingItemIds = $prItemIds->diff($prItems->keys());
    if ($missingItemIds->isNotEmpty()) {
        throw ValidationException::withMessages([
            'items' => ['One or more quoted lines do not belong to the selected purchase requisition.'],
        ]);
    }

    foreach ($items as $index => $item) {
        $prItem = $prItems->get((int) ($item['prItemId'] ?? 0));
        if (! $prItem) {
            continue;
        }

        if ((int) ($item['productId'] ?? 0) !== (int) $prItem->productId) {
            throw ValidationException::withMessages([
                "items.{$index}.productId" => ['The selected product does not match the purchase requisition line.'],
            ]);
        }

        $this->assertQuotedQtyWithinPrLineRemaining($prItem, $item, $index);
    }
}

protected function resolvePrLineRemainingQty(PurchaseRequisitionItem $prItem): float
{
    return app(PurchaseRequisitionService::class)->resolvePrLineRemainingQty($prItem);
}

protected function assertQuotedQtyWithinPrLineRemaining(
    PurchaseRequisitionItem $prItem,
    array $item,
    int $index,
    ?array $coverageByPrItemId = null,
): void {
    $quotedQty = (float) ($item['quantity'] ?? 0);

    if ($quotedQty <= 0) {
        throw ValidationException::withMessages([
            "items.{$index}.quantity" => [
                'Quoted quantity must be greater than zero.',
            ],
        ]);
    }

    if ($coverageByPrItemId === null) {
        return;
    }

    // Quoted quantity may be increased or decreased freely (not capped by PR remaining qty).
}

protected function assertAndResolvePhonePrItemScope(
    array $items,
    ?int $requestedPrId = null,
    ?int $requestedSectorId = null,
    ?int $excludeQuotationId = null,
    ?string $excludeGroupId = null,
): array {
    if (empty($items)) {
        throw ValidationException::withMessages([
            'items' => ['At least one PR line is required for this quotation.'],
        ]);
    }

    $prItemIds = collect($items)
        ->pluck('prItemId')
        ->filter()
        ->map(fn ($id) => (int) $id)
        ->unique()
        ->values();

    if ($prItemIds->isEmpty()) {
        throw ValidationException::withMessages([
            'items' => ['Every line must include a purchase requisition item.'],
        ]);
    }

    $prItems = PurchaseRequisitionItem::query()
        ->with('purchaseRequisition:id,companyId,sectorId')
        ->whereIn('id', $prItemIds)
        ->get()
        ->keyBy('id');

    $missingItemIds = $prItemIds->diff($prItems->keys());
    if ($missingItemIds->isNotEmpty()) {
        throw ValidationException::withMessages([
            'items' => ['One or more quoted lines reference missing purchase requisition items.'],
        ]);
    }

    $prIds = $prItems
        ->pluck('prId')
        ->map(fn ($id) => (int) $id)
        ->unique()
        ->values()
        ->all();
    $coverageByPrItemId = app(PurchaseRequisitionService::class)
        ->sumPhonePrQuotedCoverageByPrItemId($prIds, $excludeQuotationId, $excludeGroupId);

    $primaryPrId = null;
    $sectorId = null;

    foreach ($items as $index => $item) {
        $prItem = $prItems->get((int) ($item['prItemId'] ?? 0));
        if (! $prItem) {
            continue;
        }

        if ((int) ($item['productId'] ?? 0) !== (int) $prItem->productId) {
            throw ValidationException::withMessages([
                "items.{$index}.productId" => ['The selected product does not match the purchase requisition line.'],
            ]);
        }

        $this->assertQuotedQtyWithinPrLineRemaining($prItem, $item, $index, $coverageByPrItemId);

        $pr = $prItem->purchaseRequisition;
        if (! $pr) {
            throw ValidationException::withMessages([
                "items.{$index}.prItemId" => ['Selected line is not linked to a purchase requisition header.'],
            ]);
        }

        $primaryPrId ??= (int) $prItem->prId;
        $sectorId ??= (int) $pr->sectorId;

        if ((int) $pr->sectorId !== $sectorId) {
            throw ValidationException::withMessages([
                'items' => ['All selected PR lines must share the same fulfillment sector (same purchase requisition sector).'],
            ]);
        }
    }

    /** Sector-first: quote company follows the fulfillment sector (not PR header company). */
    $sectorModel = Sector::query()->findOrFail((int) $sectorId);

    if ($sectorModel->status !== 'approved') {
        throw ValidationException::withMessages([
            'sectorId' => ['The fulfillment sector must be approved before quoting.'],
        ]);
    }

    if (! is_numeric($sectorModel->companyId)) {
        throw ValidationException::withMessages([
            'sectorId' => ['The fulfillment sector does not have a company assignment.'],
        ]);
    }

    $resolvedCompanyId = (int) $sectorModel->companyId;

    if ($requestedPrId) {
        $requestedPrExists = PurchaseRequisition::query()->whereKey($requestedPrId)->exists();
        if (! $requestedPrExists) {
            throw ValidationException::withMessages([
                'prId' => ['The selected purchase requisition could not be loaded.'],
            ]);
        }
    }

    if ($requestedSectorId && $requestedSectorId !== $sectorId) {
        throw ValidationException::withMessages([
            'sectorId' => ['Selected lines do not match the requested sector scope.'],
        ]);
    }

    return [
        'prId' => $primaryPrId,
        'companyId' => $resolvedCompanyId,
        'sectorId' => $sectorId,
    ];
}

protected function generateQuotationNo(): string
{
    return DB::transaction(function () {
        $prefix = 'QT-' . now()->format('ym');
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $lastQuotationNo = VendorQuotation::query()
            ->where('quotationNo', 'like', $prefix . '%')
            ->orderByDesc('quotationNo')
            ->lockForUpdate()
            ->value('quotationNo');

        $nextSequence = $lastQuotationNo
            ? ((int) substr($lastQuotationNo, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 5, '0', STR_PAD_LEFT);
    });
}

protected function assertPortalInvitationAccessible(RfqVendor $rfqVendor): void
{
    $rfqVendor->loadMissing('rfq');

    if (! $rfqVendor->rfq) {
        throw ValidationException::withMessages([
            'token' => ['The invitation link is no longer attached to an RFQ.'],
        ]);
    }

    $this->assertRfqAcceptsQuotations($rfqVendor->rfq);

    if ($rfqVendor->isExpired()) {
        throw ValidationException::withMessages([
            'token' => ['This quotation invitation link has expired.'],
        ]);
    }

    if (in_array($rfqVendor->status, ['declined', 'no_response'], true)) {
        throw ValidationException::withMessages([
            'token' => ['This quotation invitation is no longer active.'],
        ]);
    }
}

protected function markQuotationSubmitted(VendorQuotation $quotation, ?RfqVendor $rfqVendor = null): void
{
    $quotation->submit();

    $linkedRfqVendor = $rfqVendor ?: RfqVendor::query()
        ->where('rfqId', $quotation->rfqId)
        ->where('vendorId', $quotation->vendorId)
        ->first();

    if ($linkedRfqVendor) {
        $quotation->update(['rfqVendorId' => $linkedRfqVendor->id]);
        $linkedRfqVendor->update([
            'status' => 'quotation_submitted',
            'respondedAt' => now(),
        ]);
    }

    if (in_array($quotation->rfq?->status, ['sent', 'quotations_received'], true)) {
        $quotation->rfq->update(['status' => 'quotations_received']);
    }
}

}