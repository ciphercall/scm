<?php

namespace App\Services;

use App\Models\{Company, Disposal, Wastage, WastageItem};
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class DisposalService
{
    public function create(array $data): Disposal
    {
        return DB::transaction(function () use ($data) {
            $company = Company::findOrFail($data['companyId']);
            $items = $data['items'] ?? [];

            if (count($items) === 0) {
                throw ValidationException::withMessages([
                    'items' => ['Add at least one item before saving disposal.'],
                ]);
            }

            // Resolve the sector of every line. A line sourced from a wastage item takes the
            // sector of the stock row it was actually deducted from (authoritative); other
            // lines use the sector the form sent, then the disposal's primary sector.
            $primarySectorId = (int) $data['sectorId'];
            $wastageItemSectors = WastageItem::query()
                ->with('stock:id,sectorId')
                ->whereIn('id', collect($items)->pluck('wastageItemId')->filter()->all())
                ->get()
                ->mapWithKeys(fn ($w) => [$w->id => $w->stock?->sectorId ?? $w->sectorId]);

            foreach ($items as $i => $item) {
                $items[$i]['sectorId'] = (int) (
                    $wastageItemSectors[$item['wastageItemId'] ?? null]
                    ?? ($item['sectorId'] ?? null)
                    ?: $primarySectorId
                );
            }

            $sectorIds = collect([$primarySectorId])
                ->merge($data['sectorIds'] ?? [])
                ->merge(collect($items)->pluck('sectorId'))
                ->filter()->map(fn ($v) => (int) $v)->unique()->values()->all();

            $disposal = Disposal::query()->create([
                'disposalNo' => $this->generateDisposalNo(),
                'companyId' => $data['companyId'],
                'sectorId' => $primarySectorId,
                'sectorIds' => $sectorIds,
                'wastageId' => $data['wastageId'] ?? null,
                'disposalDate' => $data['disposalDate'],
                'disposalMethod' => $data['disposalMethod'],
                'description' => $data['description'] ?? null,
                'disposedTo' => $data['disposedTo'] ?? null,
                'disposedToContact' => $data['disposedToContact'] ?? null,
                'invoiceNo' => $data['invoiceNo'] ?? null,
                'remarks' => $data['remarks'] ?? null,
                'status' => 'draft',
                'createdBy' => $data['createdBy'],
            ]);

            foreach ($items as $item) {
                $quantity = (float) ($item['quantity'] ?? 0);

                if ($quantity <= 0) {
                    throw ValidationException::withMessages([
                        'items' => ['Each disposal item must have a quantity greater than zero.'],
                    ]);
                }

                $disposal->items()->create([
                    'productId' => $item['productId'],
                    'wastageItemId' => $item['wastageItemId'] ?? null,
                    'sectorId' => $item['sectorId'],
                    'quantity' => $quantity,
                    'uom' => $item['uom'] ?? null,
                    'bookValue' => $item['bookValue'] ?? 0,
                    'recoveryValue' => $item['recoveryValue'] ?? 0,
                    'batchNo' => $item['batchNo'] ?? null,
                    'remarks' => $item['remarks'] ?? null,
                ]);
            }

            $disposal->calculateTotals();

            return $disposal->fresh('items');
        });
    }

    public function createFromWastage(Wastage $wastage, array $data): Disposal
    {
        if ($wastage->items()->count() === 0) {
            throw ValidationException::withMessages([
                'wastage' => ['The source wastage record does not contain any items.'],
            ]);
        }

        $wastage->loadMissing('items.stock');

        return $this->create(array_merge($data, [
            'companyId' => $wastage->companyId,
            'sectorId' => $wastage->sectorId,
            'sectorIds' => $wastage->sectorIds ?: [$wastage->sectorId],
            'wastageId' => $wastage->id,
            'items' => $wastage->items->map(function ($item) use ($wastage) {
                return [
                    'productId' => $item->productId,
                    'wastageItemId' => $item->id,
                    'sectorId' => $item->stock?->sectorId ?? $item->sectorId ?? $wastage->sectorId,
                    'quantity' => $item->quantity,
                    'uom' => $item->uom,
                    'bookValue' => $item->totalCost,
                    'recoveryValue' => 0,
                    'batchNo' => $item->batchNo,
                    'remarks' => $item->remarks,
                ];
            })->all(),
        ]));
    }

    public function update(Disposal $disposal, array $data): Disposal
    {
        $this->ensureDraft($disposal, 'Only draft disposal records can be updated.');

        if (array_key_exists('sectorIds', $data)) {
            $primary = (int) ($data['sectorId'] ?? $disposal->sectorId);
            $data['sectorIds'] = collect([$primary])->merge($data['sectorIds'] ?? [])
                ->filter()->map(fn ($v) => (int) $v)->unique()->values()->all();
        }

        $disposal->update($data);

        return $disposal->fresh('items');
    }

    public function updateItem(Disposal $disposal, $item, array $data)
    {
        $this->ensureDraft($disposal, 'Only draft disposal records can be updated.');

        if ((int) $item->disposalId !== (int) $disposal->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this disposal record.'],
            ]);
        }

        $quantity = (float) ($data['quantity'] ?? $item->quantity);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Disposal quantity must be greater than zero.'],
            ]);
        }

        $item->update([
            'productId' => $data['productId'] ?? $item->productId,
            'wastageItemId' => $data['wastageItemId'] ?? $item->wastageItemId,
            'sectorId' => $data['sectorId'] ?? $item->sectorId ?? $disposal->sectorId,
            'quantity' => $quantity,
            'uom' => $data['uom'] ?? $item->uom,
            'bookValue' => $data['bookValue'] ?? $item->bookValue,
            'recoveryValue' => $data['recoveryValue'] ?? $item->recoveryValue,
            'batchNo' => $data['batchNo'] ?? $item->batchNo,
            'remarks' => $data['remarks'] ?? $item->remarks,
        ]);

        $disposal->calculateTotals();
        $this->refreshSectorIds($disposal);

        return $item->fresh('product');
    }

    public function addItem(Disposal $disposal, array $data)
    {
        $this->ensureDraft($disposal, 'Only draft disposal records can be updated.');

        $quantity = (float) ($data['quantity'] ?? 0);

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Disposal quantity must be greater than zero.'],
            ]);
        }

        $item = $disposal->items()->create([
            'productId' => $data['productId'],
            'wastageItemId' => $data['wastageItemId'] ?? null,
            'sectorId' => $data['sectorId'] ?? $disposal->sectorId,
            'quantity' => $quantity,
            'uom' => $data['uom'] ?? null,
            'bookValue' => $data['bookValue'] ?? 0,
            'recoveryValue' => $data['recoveryValue'] ?? 0,
            'batchNo' => $data['batchNo'] ?? null,
            'remarks' => $data['remarks'] ?? null,
        ]);

        $disposal->calculateTotals();
        $this->refreshSectorIds($disposal);

        return $item->fresh('product');
    }

    public function removeItem(Disposal $disposal, $item): bool
    {
        $this->ensureDraft($disposal, 'Only draft disposal records can be updated.');

        if ((int) $item->disposalId !== (int) $disposal->id) {
            throw ValidationException::withMessages([
                'item' => ['The selected item does not belong to this disposal record.'],
            ]);
        }

        $deleted = $item->delete();

        if ($deleted) {
            $disposal->calculateTotals();
            $this->refreshSectorIds($disposal);
        }

        return $deleted;
    }

    public function delete(Disposal $disposal): bool
    {
        $this->ensureDraft($disposal, 'Only draft disposal records can be deleted.');

        return $disposal->delete();
    }

    public function submit(Disposal $disposal): Disposal
    {
        $this->ensureDraft($disposal, 'Only draft disposal records can be submitted.');

        if ($disposal->items()->count() === 0) {
            throw ValidationException::withMessages([
                'items' => ['Add at least one item before submitting disposal.'],
            ]);
        }

        $disposal->update(['status' => 'pending_approval']);

        return $disposal->fresh('items');
    }

    public function approve(Disposal $disposal, int $userId): Disposal
    {
        if ($disposal->status !== 'pending_approval') {
            throw ValidationException::withMessages([
                'status' => ['Only pending approval disposal records can be approved.'],
            ]);
        }

        $disposal->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);

        return $disposal->fresh('items');
    }

    public function start(Disposal $disposal): Disposal
    {
        if ($disposal->status !== 'approved') {
            throw ValidationException::withMessages([
                'status' => ['Only approved disposal records can be started.'],
            ]);
        }

        $disposal->update(['status' => 'in_progress']);

        return $disposal->fresh('items');
    }

    public function complete(Disposal $disposal, int $userId, array $data): Disposal
    {
        if (!in_array($disposal->status, ['approved', 'in_progress'], true)) {
            throw ValidationException::withMessages([
                'status' => ['Only approved disposal records can be completed.'],
            ]);
        }

        return DB::transaction(function () use ($disposal, $userId, $data) {
            $recoveryValue = (float) ($data['recoveryValue'] ?? $disposal->recoveryValue ?? 0);
            $lossValue = max(0, (float) $disposal->originalValue - $recoveryValue);

            $disposal->update([
                'disposedTo' => $data['disposedTo'] ?? $disposal->disposedTo,
                'disposedToContact' => $data['disposedToContact'] ?? $disposal->disposedToContact,
                'invoiceNo' => $data['invoiceNo'] ?? $disposal->invoiceNo,
                'remarks' => $data['remarks'] ?? $disposal->remarks,
                'recoveryValue' => $recoveryValue,
                'lossValue' => $lossValue,
                'status' => 'completed',
                'completedBy' => $userId,
                'completedAt' => now(),
            ]);

            $this->recordWriteOff($disposal, $userId);
            $this->recordRecovery($disposal, $recoveryValue);

            // Finalize ONLY exact wastage-sourced serials in this same DB transaction.
            app(QuarantineSerialFlowService::class)->disposalCompleted($disposal->fresh('items'), $userId);

            if ($disposal->wastage) {
                $disposal->wastage->update(['status' => 'disposed']);
            }

            return $disposal->fresh('items');
        });
    }

    public function cancel(Disposal $disposal): Disposal
    {
        if ($disposal->status === 'completed') {
            throw ValidationException::withMessages([
                'status' => ['Completed disposal records cannot be cancelled.'],
            ]);
        }

        $disposal->update(['status' => 'cancelled']);

        return $disposal->fresh('items');
    }

    public function recordWriteOff(Disposal $disposal, int $userId): void
    {
        app(WriteOffService::class)->createFromDisposal($disposal, $userId);
    }

    public function recordRecovery(Disposal $disposal, float $amount): void
    {
        if ($amount < 0) {
            throw ValidationException::withMessages([
                'recoveryValue' => ['Recovery value cannot be negative.'],
            ]);
        }

        if ((float) $disposal->recoveryValue !== $amount) {
            $disposal->update([
                'recoveryValue' => $amount,
                'lossValue' => max(0, (float) $disposal->originalValue - $amount),
            ]);
        }
    }

    public function getDisposalReport(array $filters): Collection
    {
        return Disposal::where($filters)->get();
    }

    public function generateDisposalNo(): string
{
    return DB::transaction(function () {
        $year = now()->format('y');
        $month = now()->format('m');
        $prefix = "DIS-{$year}{$month}";
        $prefixLen = strlen($prefix);

        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $last = Disposal::withTrashed()
            ->where('disposalNo', 'like', "{$prefix}%")
            ->orderByDesc('id')
            ->lockForUpdate()
            ->first();

        $nextSequence = $last
            ? ((int) substr($last->disposalNo, $prefixLen)) + 1
            : 1;

        return $prefix . str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);
    });
}

    /**
     * Keep disposals.sectorIds in step with the lines: primary sector first, then every
     * other sector that still has at least one line.
     */
    private function refreshSectorIds(Disposal $disposal): void
    {
        $ids = collect([$disposal->sectorId])
            ->merge($disposal->items()->pluck('sectorId'))
            ->filter()->map(fn ($v) => (int) $v)->unique()->values()->all();

        $disposal->update(['sectorIds' => $ids]);
    }

    private function ensureDraft(Disposal $disposal, string $message): void
    {
        if ($disposal->status !== 'draft') {
            throw ValidationException::withMessages([
                'status' => [$message],
            ]);
        }
    }
}