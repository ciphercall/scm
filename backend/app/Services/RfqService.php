<?php

namespace App\Services;

use App\Mail\RfqVendorInvitationMail;
use App\Models\{
    PurchaseRequisition,
    Rfq,
    RfqVendor,
    Vendor
};
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class RfqService
{
    /* =====================================================
     * CREATE RFQ
     * ===================================================== */
    public function create(array $data): Rfq
{
    return DB::transaction(function () use ($data) {

        [$attributes, $vendorIds, $items] = $this->extractRfqPayload($data);

        unset($attributes['rfqNo']); 

        $attributes['createdBy'] ??= Auth::id();

       unset($attributes['rfqNo']);

$attributes['rfqNo'] = $this->generateRfqNo();

$rfq = Rfq::create($attributes);

      

        $this->syncItems($rfq, $items);

        if (!empty($vendorIds)) {
            $this->syncVendors($rfq, $vendorIds);
        }

        return $rfq->fresh();
    });
}

    /* =====================================================
     * CREATE FROM PR
     * ===================================================== */
    public function createFromPr(PurchaseRequisition $pr, array $data): Rfq
    {
        return DB::transaction(function () use ($pr, $data) {

            $pr->loadMissing('items');

            if ($pr->status !== 'approved') {
                throw ValidationException::withMessages([
                    'prId' => ['Only approved PR can be converted to RFQ'],
                ]);
            }

            if ($pr->rfqs()->where('status', '!=', 'cancelled')->exists()) {
                throw ValidationException::withMessages([
                    'prId' => ['PR already has active RFQ'],
                ]);
            }

            if ($pr->items->isEmpty()) {
                throw ValidationException::withMessages([
                    'prId' => ['PR has no items'],
                ]);
            }

            [$attributes, $vendorIds] = $this->extractRfqPayload($data);

unset($attributes['rfqNo']);

$attributes['rfqNo'] = $this->generateRfqNo();

$rfq = Rfq::create([
    ...$attributes,
    'prId' => $pr->id,
    'companyId' => $pr->companyId,
    'sectorId' => $pr->sectorId,
    'createdBy' => Auth::id(),
]);



            foreach ($pr->items as $item) {
                $qty = (float) ($item->pendingQty ?? $item->quantity ?? 0);
                $price = (float) ($item->estimatedPrice ?? 0);

                $rfq->items()->create([
                    'productId' => $item->productId,
                    'prItemId' => $item->id,
                    'quantity' => $qty,
                    'uomId' => $item->uomId,
                    'conversionFactor' => (float) ($item->conversionFactor ?? 1),
                    'baseQuantity' => (float) ($item->baseQuantity ?? ($qty * (float) ($item->conversionFactor ?? 1))),
                    'estimatedPrice' => $price,
                    'estimatedAmount' => $qty * $price,
                    'specifications' => $item->specifications,
                    'remarks' => $item->remarks,
                ]);
            }

            if (!empty($vendorIds)) {
                $this->syncVendors($rfq, $vendorIds);
            }

            $rfq->update([
                'estimatedTotal' => (float) $rfq->items()->sum('estimatedAmount'),
            ]);

            $pr->update(['status' => 'rfq_created']);

            return $rfq;
        });
    }

    /* =====================================================
     * UPDATE
     * ===================================================== */
    public function update(Rfq $rfq, array $data): Rfq
    {
        if ($rfq->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => ['Only draft RFQs can be updated'],
            ]);
        }

        return DB::transaction(function () use ($rfq, $data) {

            [$attributes, $vendorIds, $items] = $this->extractRfqPayload($data, true);

            unset($attributes['rfqNo']); // ❗ never allow update

            $attributes['updatedBy'] = $attributes['updatedBy'] ?? Auth::id();
            $rfq->update($attributes);

            if (is_array($items)) {
                $this->syncItems($rfq, $items);
            }

            if (is_array($vendorIds)) {
                $this->syncVendors($rfq, $vendorIds);
            }

            return $rfq;
        });
    }

    /* =====================================================
     * RFQ NUMBER GENERATOR 
     * ===================================================== */
    public function generateRfqNo(): string
    {
        return DB::transaction(function () {
            $prefix = 'RFQ-' . now()->format('ym');
            $prefixLen = strlen($prefix);

            DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

            $lastRfqNo = Rfq::query()
                ->where('rfqNo', 'like', $prefix . '%')
                ->orderByDesc('rfqNo')
                ->lockForUpdate()
                ->value('rfqNo');

            $nextSequence = $lastRfqNo
                ? ((int) substr($lastRfqNo, $prefixLen)) + 1
                : 1;

            return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
        });
    }
    /* =====================================================
     * ITEMS
     * ===================================================== */
    protected function syncItems(Rfq $rfq, array $items): void
    {
        $rfq->items()->delete();

        foreach ($items as $item) {
            $item = app(UnitConversionService::class)->normalizeLineItem(
                $item,
                isset($item['productId']) ? (int) $item['productId'] : null,
                isset($rfq->companyId) ? (int) $rfq->companyId : null,
                null,
                'purchase'
            );
            $qty = (float) ($item['quantity'] ?? 0);
            $price = (float) ($item['estimatedPrice'] ?? 0);

            $rfq->items()->create([
                'productId' => $item['productId'],
                'prItemId' => $item['prItemId'] ?? null,
                'quantity' => $qty,
                'uomId' => $item['uomId'] ?? null,
                'conversionFactor' => (float) ($item['conversionFactor'] ?? 1),
                'baseQuantity' => (float) ($item['baseQuantity'] ?? ($qty * (float) ($item['conversionFactor'] ?? 1))),
                'estimatedPrice' => $price,
                'estimatedAmount' => $qty * $price,
                'specifications' => $item['specifications'] ?? null,
                'remarks' => $item['remarks'] ?? null,
            ]);
        }

        $rfq->update([
            'estimatedTotal' => (float) $rfq->items()->sum('estimatedAmount')
        ]);
    }

    /* =====================================================
     * VENDORS
     * ===================================================== */
    protected function syncVendors(Rfq $rfq, array $vendorIds): void
    {
        $vendorIds = collect($vendorIds)->map(fn ($id) => (int)$id)->unique();

        $current = $rfq->rfqVendors()->pluck('vendorId');

        $toAdd = $vendorIds->diff($current);
        $toRemove = $current->diff($vendorIds);

        if ($toRemove->isNotEmpty()) {
            $rfq->rfqVendors()->whereIn('vendorId', $toRemove)->delete();
        }

        if ($toAdd->isNotEmpty()) {
            $now = now();

            $rfq->rfqVendors()->insert(
                $toAdd->map(fn ($id) => [
                    'rfqId' => $rfq->id,
                    'vendorId' => $id,
                    'invitationToken' => Str::random(64),
                    'invitedBy' => Auth::id(),
                    'invitedAt' => $now,
                    'invitationExpiresAt' => $this->resolveInvitationExpiry($rfq),
                    'status' => 'invited',
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->toArray()
            );
        }

        $rfq->update([
            'vendorsInvited' => $rfq->rfqVendors()->count()
        ]);
    }

    /* =====================================================
     * INVITATION
     * ===================================================== */
    private function resolveInvitationExpiry(Rfq $rfq)
    {
        return ($rfq->dueDate ?? now())->copy()->endOfDay();
    }

    private function sendInvitation(Rfq $rfq, RfqVendor $rfqVendor): void
    {
        if (blank($rfqVendor->vendor?->email)) {
            throw ValidationException::withMessages([
                'vendorIds' => ['Vendor email required'],
            ]);
        }

        $rfqVendor->update([
            'status' => 'sent',
            'sentAt' => now(),
            'emailSentTo' => $rfqVendor->vendor->email,
            'emailSentAt' => now(),
        ]);

        Mail::to($rfqVendor->vendor->email)->send(
            new RfqVendorInvitationMail($rfq, $rfqVendor)
        );
    }

public function send(Rfq $rfq): Rfq
{
    return DB::transaction(function () use ($rfq) {

        $rfq->loadMissing('rfqVendors.vendor');

        if ($rfq->rfqVendors->isEmpty()) {
            throw ValidationException::withMessages([
                'vendorIds' => ['No vendors assigned to this RFQ'],
            ]);
        }

        foreach ($rfq->rfqVendors as $rfqVendor) {

            // Optional: skip already sent vendors
            if ($rfqVendor->status === 'sent') {
                continue;
            }

            $this->sendInvitation($rfq, $rfqVendor);
        }

        $rfq->update([
            'status' => 'sent',
            'submittedBy' => Auth::id(),
        ]);

        return $rfq->fresh();
    });
}

public function sendToVendor(Rfq $rfq, int $vendorId): void
{
    $rfqVendor = $rfq->rfqVendors()
        ->where('vendorId', $vendorId)
        ->firstOrFail();

    $rfq->loadMissing('rfqVendors.vendor');

    $this->sendInvitation($rfq, $rfqVendor);
}
    /* =====================================================
     * HELPERS
     * ===================================================== */
    private function extractRfqPayload(array $data, bool $preserveMissing = false): array
    {
        $vendorIds = $data['vendorIds'] ?? [];
        $items = $data['items'] ?? [];

        unset($data['vendorIds'], $data['items']);

        return [$data, $vendorIds, $items];
    }
}