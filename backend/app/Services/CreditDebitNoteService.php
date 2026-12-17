<?php

namespace App\Services;

use App\Models\{
    CreditNote,
    SupplierInvoice,
    DebitNote
};
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class CreditDebitNoteService
{
     public function createCreditNote(array $data): CreditNote
    {
         $year = date('y');
    $latest = CreditNote::whereYear('created_at', date('Y'))->latest()->first();
    $nextId = $latest ? (int)substr($latest->creditNoteNo, -5) + 1 : 1;
    
    $data['creditNoteNo'] = 'CN-' . $year . '-' . str_pad($nextId, 5, '0', STR_PAD_LEFT);
    
    return CreditNote::create($data);
    }

    public function applyCreditNote(
    CreditNote $note,
    SupplierInvoice $invoice,
    float $amount
): void {
    DB::transaction(function () use ($note, $invoice, $amount) {
        $lockedNote = CreditNote::query()->whereKey($note->id)->lockForUpdate()->firstOrFail();
        $lockedInvoice = SupplierInvoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();

        if ($amount <= 0) {
            throw new \InvalidArgumentException('Credit note amount must be greater than zero');
        }

        if ($lockedNote->invoiceId && (int) $lockedNote->invoiceId !== (int) $lockedInvoice->id) {
            throw new \InvalidArgumentException('Credit note is linked to a different supplier invoice');
        }

        if ((float) $lockedNote->balanceAmount < $amount) {
            throw new \InvalidArgumentException('Insufficient credit note balance');
        }

        if ((float) $lockedInvoice->balanceAmount < $amount) {
            throw new \InvalidArgumentException('Credit note amount cannot exceed the invoice balance');
        }

        $lockedNote->apply($amount);

        $this->syncInvoiceAdjustments($lockedInvoice, [
            'creditNoteAdjusted' => round((float) $lockedInvoice->creditNoteAdjusted + $amount, 2),
        ]);
    });
}



    
    public function createDebitNote(array $data): DebitNote
    {
        
         $year = date('y');
    $latest = DebitNote::whereYear('created_at', date('Y'))->latest()->first();
   $nextId = $latest ? (int)substr($latest->debitNoteNo, -5) + 1 : 1;
    
    $data['debitNoteNo'] = 'DN-' . $year . '-' . str_pad($nextId, 5, '0', STR_PAD_LEFT);
    
    return DebitNote::create($data);
    }
    

    public function addToInvoice(DebitNote $note, SupplierInvoice $invoice): void
    {
        $lockedInvoice = SupplierInvoice::query()->whereKey($invoice->id)->lockForUpdate()->firstOrFail();

        $this->syncInvoiceAdjustments($lockedInvoice, [
            'debitNoteAmount' => round((float) $lockedInvoice->debitNoteAmount + (float) $note->totalAmount, 2),
        ]);
    }

    private function syncInvoiceAdjustments(SupplierInvoice $invoice, array $attributes): SupplierInvoice
    {
        $creditNoteAdjusted = array_key_exists('creditNoteAdjusted', $attributes)
            ? (float) $attributes['creditNoteAdjusted']
            : (float) $invoice->creditNoteAdjusted;
        $debitNoteAmount = array_key_exists('debitNoteAmount', $attributes)
            ? (float) $attributes['debitNoteAmount']
            : (float) $invoice->debitNoteAmount;

        $balanceAmount = round(
            (float) $invoice->grandTotal
            - (float) $invoice->paidAmount
            - (float) $invoice->advanceAdjusted
            - $creditNoteAdjusted
            + $debitNoteAmount,
            2
        );

        if (abs($balanceAmount) < 0.01) {
            $balanceAmount = 0.0;
        }

        $invoice->forceFill([
            'creditNoteAdjusted' => round($creditNoteAdjusted, 2),
            'debitNoteAmount' => round($debitNoteAmount, 2),
            'balanceAmount' => $balanceAmount,
        ])->save();

        return $invoice->fresh();
    }

    
}
