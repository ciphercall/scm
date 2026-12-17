<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SupplierInvoiceResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $vendor = $this->whenLoaded('vendor');
        $company = $this->whenLoaded('company');
        $purchaseOrder = $this->whenLoaded('purchaseOrder');
        $grn = $this->whenLoaded('grn');
        $schedule = $this->whenLoaded('payableSchedule');
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : null);

        return [
            'id' => $this->id,
            'invoiceNo' => $this->invoiceNo,
            'code' => $this->invoiceNo,
            'vendorInvoiceNo' => $this->vendorInvoiceNo,
            'vendorId' => $this->vendorId,
            'vendorName' => $this->relationLoaded('vendor') && $vendor ? $this->vendorName($vendor) : null,
            'vendor' => $this->relationLoaded('vendor') && $vendor ? [
                'id' => $vendor->id,
                'display_name' => $vendor->display_name,
                'legal_name' => $vendor->legal_name,
                'vendor_code' => $vendor->vendor_code,
                'phone' => $vendor->phone,
                'email' => $vendor->email,
            ] : null,
            'companyId' => $this->companyId,
            'companyName' => $this->relationLoaded('company') && $company ? ($company->nameEn ?? $company->nameBn ?? null) : null,
            'company' => $this->relationLoaded('company') && $company ? [
                'id' => $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ] : null,
            'poId' => $this->poId,
            'poRef' => $this->relationLoaded('purchaseOrder') && $purchaseOrder ? ($purchaseOrder->poNo ?? null) : null,
            'qcRef' => $this->relationLoaded('grn') && $grn ? ($grn->qcReference ?? null) : null,
            'grnRef' => $this->relationLoaded('grn') && $grn ? ($grn->grnNo ?? null) : null,
            'sectorId' => ($this->relationLoaded('grn') && $grn
                    ? ($grn->sectorId ?? $grn->sector?->id ?? null)
                    : null)
                ?? ($this->relationLoaded('purchaseOrder') && $purchaseOrder
                    ? ($purchaseOrder->sectorId ?? $purchaseOrder->sector?->id ?? null)
                    : null)
                ?? null,
            'sectorRef' => ($this->relationLoaded('grn') && $grn && $grn->sector ? $grn->sector->name : null)
                ?? ($this->relationLoaded('purchaseOrder') && $purchaseOrder && $purchaseOrder->sector ? $purchaseOrder->sector->name : null)
                ?? null,
            'purchaseOrder' => $this->relationLoaded('purchaseOrder') && $purchaseOrder ? [
                'id' => $purchaseOrder->id,
                'poNo' => $purchaseOrder->poNo,
                'poDate' => $this->formatDate($purchaseOrder->poDate),
                'status' => $purchaseOrder->status,
                'grandTotal' => $purchaseOrder->grandTotal,
                'sectorId' => $purchaseOrder->sectorId ?? null,
                'sector' => $purchaseOrder->sector ? [
                    'id' => $purchaseOrder->sector->id,
                    'name' => $purchaseOrder->sector->name,
                ] : null,
            ] : null,
            'grnId' => $this->grnId,
            'grn' => $this->relationLoaded('grn') && $grn ? [
                'id' => $grn->id,
                'grnNo' => $grn->grnNo,
                'status' => $grn->status,
                'grnDate' => $this->formatDate($grn->grnDate),
                'totalReceivedQty' => $grn->totalReceivedQty,
                'qcReference' => $grn->qcReference ?? null,
                'sectorName' => $grn->sector?->name ?? null,
                'sectorId' => $grn->sectorId ?? null,
                'sector' => $grn->sector ? [
                    'id' => $grn->sector->id,
                    'name' => $grn->sector->name,
                ] : null,
            ] : null,
            'invoiceDate' => $this->formatDate($this->invoiceDate),
            'dueDate' => $this->formatDate($this->dueDate),
            'receivedDate' => $this->formatDate($this->receivedDate),
            'subtotal' => $this->subtotal,
            'taxRate' => $this->taxRate,
            'taxAmount' => $this->taxAmount,
            'vatAmount' => $this->vatAmount,
            'aitAmount' => $this->aitAmount,
            'addQty' => $this->addQty,
            'deductQty' => $this->deductQty,
            'discountAmount' => $this->discountAmount,
            'roundAmount' => $this->roundAmount,
            'freightCharges' => $this->freightCharges,
            'otherCharges' => $this->otherCharges,
            'deliveryExpense' => $this->deliveryExpense,
            'additionalExpense' => $this->additionalExpense,
            'additionalExpenseReason' => $this->additionalExpenseReason,
            'poDiscountPercent' => $this->poDiscountPercent,
            'poDiscountAmount' => $this->poDiscountAmount,
            'unloadBill' => $this->unloadBill,
            'grandTotal' => $this->grandTotal,
            'totalAmount' => $this->grandTotal,
            'currency' => $this->currency,
            'exchangeRate' => $this->exchangeRate,
            'paidAmount' => $this->paidAmount,
            'balanceAmount' => $this->balanceAmount,
            'advanceAdjusted' => $this->advanceAdjusted,
            'creditNoteAdjusted' => $this->creditNoteAdjusted,
            'debitNoteAmount' => $this->debitNoteAmount,
            'status' => $this->status,
            'paymentType' => $this->paymentType,
            'paymentStatus' => $this->paymentStatus,
            'accountHead' => $this->accountHead,
            'paymentHead' => $this->paymentHead,
            'isPoMatched' => (bool) $this->isPoMatched,
            'isGrnMatched' => (bool) $this->isGrnMatched,
            'isQtyMatched' => (bool) $this->isQtyMatched,
            'isPriceMatched' => (bool) $this->isPriceMatched,
            'matchDiscrepancies' => $this->matchDiscrepancies,
            'note' => $this->note,
            'isPosted' => (bool) $this->isPosted,
            'salesTransactionId' => $this->sales_transaction_id,
            'salesSyncedAt' => $this->formatDateTime($this->sales_synced_at),
            'verifiedAt' => $this->formatDateTime($this->verifiedAt),
            'approvedAt' => $this->formatDateTime($this->approvedAt),
            'postedAt' => $this->formatDateTime($this->postedAt),
            'createdAt' => $this->formatDateTime($this->created_at),
            'updatedAt' => $this->formatDateTime($this->updated_at),
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'username' => $this->creator->username,
            ] : null),
            'updater' => $this->whenLoaded('updater', fn () => $this->updater ? [
                'id' => $this->updater->id,
                'name' => $this->updater->name,
                'username' => $this->updater->username,
            ] : null),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->submitter ? [
                'id' => $this->submitter->id,
                'name' => $this->submitter->name,
                'username' => $this->submitter->username,
            ] : null),
            'verifier' => $this->whenLoaded('verifier', fn () => $this->verifier ? [
                'id' => $this->verifier->id,
                'name' => $this->verifier->name,
                'username' => $this->verifier->username,
            ] : null),
            'verifiedByUser' => $this->whenLoaded('verifiedByUser', fn () => $this->verifiedByUser ? [
                'id' => $this->verifiedByUser->id,
                'name' => $this->verifiedByUser->name,
                'username' => $this->verifiedByUser->username,
            ] : null),
            'approver' => $this->whenLoaded('approver', fn () => $this->approver ? [
                'id' => $this->approver->id,
                'name' => $this->approver->name,
                'username' => $this->approver->username,
            ] : null),
            'itemsCount' => $itemsCount,
            'relatedCounts' => [
                'items' => $itemsCount,
            ],
            'amounts' => [
                'subtotal' => $this->subtotal,
                'tax' => $this->taxAmount,
                'discount' => $this->discountAmount,
                'poDiscountPercent' => $this->poDiscountPercent,
                'poDiscountAmount' => $this->poDiscountAmount,
                'freightCharges' => $this->freightCharges,
                'otherCharges' => $this->otherCharges,
                'deliveryExpense' => $this->deliveryExpense,
                'additionalExpense' => $this->additionalExpense,
                'unloadBill' => $this->unloadBill,
                'grandTotal' => $this->grandTotal,
                'paid' => $this->paidAmount,
                'balance' => $this->balanceAmount,
            ],
            'schedule' => $this->relationLoaded('payableSchedule') && $schedule ? $this->scheduleArray($schedule) : null,
            'items' => $this->when(
                $this->relationLoaded('items'),
                fn () => SupplierInvoiceItemResource::collection($this->items)
            ),
        ];
    }

    private function vendorName(object $vendor): ?string
    {
        return $vendor->display_name
            ?? $vendor->legal_name
            ?? $vendor->vendor_code
            ?? null;
    }

    private function scheduleArray(object $schedule): array
    {
        $calculationMeta = $schedule->calculationMeta ?? [];

        return [
            'id' => $schedule->id,
            'invoiceId' => $schedule->invoiceId,
            'companyId' => $schedule->companyId,
            'vendorId' => $schedule->vendorId,
            'baseDate' => $this->formatDate($schedule->baseDate),
            'calculatedDueDate' => $this->formatDate($schedule->calculatedDueDate),
            'plannedPaymentDate' => $this->formatDate($schedule->plannedPaymentDate),
            'termDays' => $schedule->termDays,
            'extraDays' => $schedule->extraDays,
            'status' => $schedule->status,
            'calculatedAt' => $this->formatDateTime($schedule->calculatedAt),
            'calculationMeta' => is_array($calculationMeta) ? $calculationMeta : [],
            'remarks' => $schedule->remarks,
        ];
    }

    private function formatDate(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return \Carbon\Carbon::parse($value)->format('Y-m-d');
    }

    private function formatDateTime(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return \Carbon\Carbon::parse($value)->toISOString();
    }
}