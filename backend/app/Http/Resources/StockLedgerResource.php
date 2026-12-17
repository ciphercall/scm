<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StockLedgerResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $product = $this->relationLoaded('product') ? $this->product : null;
        $sector = $this->relationLoaded('sector') ? $this->sector : null;
        $vendor = $this->relationLoaded('vendor') ? $this->vendor : null;
        $customer = $this->relationLoaded('customer') ? $this->customer : null;
        $department = $this->relationLoaded('department') ? $this->department : null;
        $project = $this->relationLoaded('project') ? $this->project : null;
        $creator = $this->relationLoaded('creator') ? $this->creator : null;
        $productName = $product?->productName ?? $product?->name ?? null;
        $productCode = $product?->productId ?? $product?->sku ?? null;

        $uomFields = \App\Support\UomResourceFields::fromModel($this, 'uomId', 'unit');

        return [
            'id' => $this->id,
            'referenceNo' => $this->referenceNo,
            'product' => [
                'id' => $product?->id,
                'name' => $productName,
                'sku' => $productCode,
            ],
            'sector' => [
                'id' => $sector?->id,
                'name' => $sector?->name,
                'storeType' => $sector?->storeType,
            ],
            // For transfer_out this is the destination (toSector) sector; for
            // transfer_in it's the origin (sourceSector). Null for every other
            // transaction type, since only Stock Transfer / Stock Receive carry
            // a modelled counterpart sector today.
            'linkedSector' => $this->resolveLinkedSector(),
            'transaction' => [
                'date' => $this->transactionDate->format('Y-m-d'),
                'type' => $this->transactionType,
                'typeLabel' => ucwords(str_replace('_', ' ', $this->transactionType)),
            ],
            'document' => [
                'type' => $this->documentType,
                'id' => $this->documentId,
            ],
            'quantities' => [
                'in' => (float) $this->inQty,
                'out' => (float) $this->outQty,
                'balance' => (float) $this->balanceQty,
                // The real running total: every inQty/outQty ever posted for
                // this row's product+sector, no pool exclusion. Only present
                // when the query eager-computed it (index() does; show()
                // currently doesn't) — null rather than a wrong number.
                'totalBalance' => $this->resolveTotalBalance(),
                // Raw ingredients so the frontend can rebuild the balance from
                // the live stock API: running in-out up to this row, and the
                // ledger's all-time in-out for this product+sector.
                'runningQty' => $this->dynamicBalanceQty !== null ? (float) $this->dynamicBalanceQty : null,
                'ledgerTotal' => $this->ledgerTotalQty !== null ? (float) $this->ledgerTotalQty : null,
                // Balance carried in from before the ledger began recording:
                // present stock minus everything the ledger has posted.
                'impliedOpening' => $this->resolveImpliedOpening(),
                'net' => (float) $this->getNetQuantity(),
            ],
            'uom' => $uomFields['uomName'],
            ...$uomFields,
            'cost' => [
                'unitCost' => (float) $this->unitCost,
                'totalCost' => (float) $this->totalCost,
                'balanceValue' => (float) $this->balanceValue,
            ],
            'batch' => [
                'batchNo' => $this->batchNo,
                'lotNo' => $this->lotNo,
            ],
            // Present stock for this row's product+sector (same rule as the
            // Current Stock page), repeated on every row of that pair.
            'stock' => $this->resolveStockSync(),
            'relatedEntities' => [
                'vendor' => $vendor ? [
                    'id' => $vendor->id,
                    'name' => $vendor->display_name ?? $vendor->legal_name ?? null,
                    'vendorCode' => $vendor->vendor_code ?? null,
                ] : null,
                'customer' => $customer ? [
                    'id' => $customer->id,
                    'name' => $customer->name ?? null,
                ] : null,
                'department' => $department ? [
                    'id' => $department->id,
                    'name' => $department->name ?? null,
                ] : null,
                'project' => $project ? [
                    'id' => $project->id,
                    'name' => $project->projectName ?? $project->name ?? null,
                ] : null,
            ],
            'remarks' => $this->remarks,
            'createdBy' => $creator ? [
                'id' => $creator->id,
                'name' => $creator->name ?? null,
            ] : null,
            'createdAt' => $this->created_at?->format('Y-m-d H:i:s'),
            'updatedAt' => $this->updated_at?->format('Y-m-d H:i:s'),
        ];
    }

    private function resolveImpliedOpening(): ?float
    {
        if ($this->ledgerTotalQty === null || $this->liveStockTotal === null) {
            return null;
        }

        return (float) $this->liveStockTotal - (float) $this->ledgerTotalQty;
    }

    /**
     * Opening balance (present stock minus net ledger movement for this
     * product+sector) plus the running in/out up to this row. Seeding with the
     * real opening instead of 0 means the newest row always equals present
     * stock, and every older row is the true balance at that point in time.
     */
    private function resolveTotalBalance(): ?float
    {
        if ($this->dynamicBalanceQty === null) {
            return null;
        }

        return (float) $this->dynamicBalanceQty + ($this->resolveImpliedOpening() ?? 0.0);
    }

    /**
     * Present stock for this row's product+sector, same rule as the Current
     * Stock page. Shown on every row.
     */
    private function resolveStockSync(): array
    {
        if ($this->liveStockTotal === null) {
            return ['liveBalance' => null, 'comparable' => false, 'inSync' => null];
        }

        return [
            'liveBalance' => (float) $this->liveStockTotal,
            'comparable' => true,
            'inSync' => null,
        ];
    }

    /**
     * Resolve the "other side" sector for movements that cross sectors.
     *
     * - transfer_out rows sit at the source sector; the linked document is a
     *   StockTransfer, whose toSector is the destination.
     * - transfer_in rows sit at the destination sector; the linked document
     *   is a StockReceive, whose sourceSector (transferFrom) is the origin.
     *
     * Relies on the getDocument() morphTo on StockLedger. Callers that list
     * many rows (e.g. the index endpoint) should eager-load it via
     * ->with(['getDocument' => fn ($morphTo) => $morphTo->morphWith([...])])
     * to avoid N+1 queries; if it isn't eager-loaded this still resolves
     * correctly, just lazily.
     */
    private function resolveLinkedSector(): ?array
    {
        if (!in_array($this->transactionType, ['transfer_out', 'transfer_in'], true)) {
            return null;
        }

        $document = $this->getDocument;

        if (!$document) {
            return null;
        }

        if ($this->transactionType === 'transfer_out' && $document instanceof \App\Models\StockTransfer) {
            $toSector = $document->toSector;

            return $toSector ? [
                'id' => $toSector->id,
                'name' => $toSector->name,
                'direction' => 'to',
            ] : null;
        }

        if ($this->transactionType === 'transfer_in' && $document instanceof \App\Models\StockReceive) {
            $sourceSector = $document->sourceSector;

            return $sourceSector ? [
                'id' => $sourceSector->id,
                'name' => $sourceSector->name,
                'direction' => 'from',
            ] : null;
        }

        return null;
    }
}