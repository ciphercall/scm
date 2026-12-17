<?php

namespace App\Services;

use App\Models\{
    SupplierInvoice,
    ThreeWayMatch
};
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ThreeWayMatchService
{
    public function performMatch(SupplierInvoice $invoice): ThreeWayMatch
    {
        return DB::transaction(function () use ($invoice) {
            if (!in_array($invoice->status, ['verified', 'three_way_match_pending', 'mismatch'], true)) {
                throw ValidationException::withMessages([
                    'invoice' => ['Only verified invoices can run three-way match.'],
                ]);
            }

            $invoice->loadMissing([
                'items.poItem',
                'items.grnItem',
                'purchaseOrder',
                'grn',
            ]);

            $resolvedPoId = $invoice->poId
                ?: $invoice->purchaseOrder?->id
                ?: $invoice->items->pluck('poItem.poId')->filter()->map(fn ($value) => (int) $value)->first();
            $resolvedGrnId = $invoice->grnId
                ?: $invoice->grn?->id
                ?: $invoice->items->pluck('grnItem.grnId')->filter()->map(fn ($value) => (int) $value)->first();

            if ($resolvedPoId && (int) $invoice->poId !== (int) $resolvedPoId) {
                $invoice->poId = $resolvedPoId;
            }

            if ($resolvedGrnId && (int) $invoice->grnId !== (int) $resolvedGrnId) {
                $invoice->grnId = $resolvedGrnId;
            }

            if ($invoice->isDirty(['poId', 'grnId'])) {
                $invoice->save();
            }

            if (empty($invoice->poId) || empty($invoice->grnId)) {
                throw ValidationException::withMessages([
                    'invoice' => ['A linked purchase order and goods receive note are required before running three-way match.'],
                ]);
            }

            $hasPo = !empty($invoice->poId);
            $hasGrn = !empty($invoice->grnId);
            $qtyMatched = true;
            $priceMatched = true;
            $poMatched = $hasPo;
            $grnMatched = $hasGrn;
            $discrepancies = [];
            $expectedTotal = 0;

            foreach ($invoice->items as $item) {
                $poItem = $item->poItem;
                $grnItem = $item->grnItem;

                $poQty = $poItem?->quantity;
                $poPrice = $poItem?->unitPrice;
                $grnQty = $grnItem?->acceptedQty ?? $grnItem?->receivedQty;

                $effectiveQtyBaseline = $grnQty ?? $poQty;
                $itemQtyVariance = $effectiveQtyBaseline === null ? null : round((float) $item->quantity - (float) $effectiveQtyBaseline, 4);
                $itemPriceVariance = $poPrice === null ? null : round((float) $item->unitPrice - (float) $poPrice, 2);

                $item->forceFill([
                    'poQty' => $poQty,
                    'poPrice' => $poPrice,
                    'grnQty' => $grnQty,
                    'qtyVariance' => $itemQtyVariance,
                    'priceVariance' => $itemPriceVariance,
                ])->save();

                $expectedUnitPrice = $poPrice ?? $item->unitPrice;
                $expectedTotal += (float) $item->quantity * (float) $expectedUnitPrice;

                if ($poItem === null) {
                    $poMatched = false;
                    $priceMatched = false;
                    $discrepancies[] = sprintf('PO line missing for item %s', $item->productId);
                }

                if ($grnItem === null) {
                    $grnMatched = false;
                    $qtyMatched = false;
                    $discrepancies[] = sprintf('GRN line missing for item %s', $item->productId);
                }

                if ($poItem !== null && (float) $item->quantity > (float) $poItem->quantity) {
                    $poMatched = false;
                    $qtyMatched = false;
                    $discrepancies[] = sprintf('Invoice quantity exceeds PO quantity for item %s', $item->productId);
                }

                if ($grnQty !== null && abs((float) $item->quantity - (float) $grnQty) > 0.0001) {
                    $grnMatched = false;
                    $qtyMatched = false;
                    $discrepancies[] = sprintf('Invoice quantity does not match GRN quantity for item %s', $item->productId);
                }

                if ($poPrice !== null && abs((float) $item->unitPrice - (float) $poPrice) > 0.009) {
                    $poMatched = false;
                    $priceMatched = false;
                    $discrepancies[] = sprintf('Invoice unit price does not match PO price for item %s', $item->productId);
                }
            }

            $invoiceTotal = (float) ($invoice->grandTotal ?? $invoice->totalAmount ?? 0);
            $totalVariance = round($invoiceTotal - $expectedTotal, 2);
            $totalMatched = abs($totalVariance) < 0.01;
            $matchStatus = $poMatched && $grnMatched && $qtyMatched && $priceMatched && $totalMatched
                ? 'matched'
                : 'discrepancy';

            $invoice->update([
                'isPoMatched' => $poMatched,
                'isGrnMatched' => $grnMatched,
                'isQtyMatched' => $qtyMatched,
                'isPriceMatched' => $priceMatched,
                'matchDiscrepancies' => empty($discrepancies) ? null : implode('; ', array_unique($discrepancies)),
                'status' => $matchStatus === 'matched' ? 'matched' : 'mismatch',
            ]);

            return ThreeWayMatch::updateOrCreate(
                [
                    'invoiceId' => $invoice->id,
                    'poId' => $invoice->poId,
                    'grnId' => $invoice->grnId,
                ],
                [
                    'matchedBy' => auth()->id(),
                    'matchedAt' => now(),
                    'status' => $matchStatus,
                    'qtyMatched' => $qtyMatched,
                    'priceMatched' => $priceMatched,
                    'totalMatched' => $totalMatched,
                    'qtyVariance' => $qtyMatched ? 0 : $invoice->items->sum(fn ($item) => abs((float) ($item->qtyVariance ?? 0))),
                    'priceVariance' => $priceMatched ? 0 : $invoice->items->sum(fn ($item) => abs((float) ($item->priceVariance ?? 0))),
                    'totalVariance' => $totalVariance,
                    'discrepancies' => empty($discrepancies) ? null : array_values(array_unique($discrepancies)),
                    'remarks' => empty($discrepancies) ? 'Invoice matched successfully' : implode('; ', array_unique($discrepancies)),
                ]
            );
        });
    }

    public function approveException(
        ThreeWayMatch $match,
        string $reason,
        int $userId
    ): ThreeWayMatch {
        $match->approveException($userId, $reason);
        return $match;
    }
}
