<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SupplierInvoice extends Model
{
    use HasFactory, SoftDeletes;


    protected $table = 'supplier_invoices';

    protected $fillable = [
        'invoiceNo',
        'vendorId',
        'companyId',
        'poId',
        'grnId',
        'parentGrnId',
        'invoiceDate',
        'dueDate',
        'receivedDate',
        'subtotal',
        'taxRate',
        'taxAmount',
        'vatAmount',
        'aitAmount',
        'discountAmount',
        'roundAmount',
        'freightCharges',
        'otherCharges',
        'deliveryExpense',
        'additionalExpense',
        'additionalExpenseReason',
        'poDiscountPercent',
        'poDiscountAmount',
        'unloadBill',
        'grandTotal',
        'vendorInvoiceNo',
        'currency',
        'exchangeRate',
        'paidAmount',
        'balanceAmount',
        'advanceAdjusted',
        'creditNoteAdjusted',
        'debitNoteAmount',
        'status',
        'isPoMatched',
        'isGrnMatched',
        'isQtyMatched',
        'isPriceMatched',
        'matchDiscrepancies',
        'attachments',
        'note',
        'accountCode',
        'accountId',
        'costCenter',
        'paymentType',
        'paymentStatus',
        'accountHead',
        'paymentHead',
        'isPosted',
        'postedAt',
        'postedBy',
        'sales_transaction_id',
        'sales_synced_at',
        'createdBy',
        'updatedBy',
        'submittedBy',
        'verifiedBy',
        'verifiedAt',
        'approvedBy',
        'approvedAt',
    ];
    
    protected $casts = [
        'invoiceDate' => \App\Casts\DateOnlyCast::class,
        'dueDate' => \App\Casts\DateOnlyCast::class,
        'receivedDate' => \App\Casts\DateOnlyCast::class,
        'verifiedAt' => 'datetime',
        'approvedAt' => 'datetime',
        'postedAt' => 'datetime',
        'subtotal' => 'decimal:2',
        'taxRate' => 'decimal:4',
        'taxAmount' => 'decimal:2',
        'vatAmount' => 'decimal:2',
        'aitAmount' => 'decimal:2',
        'discountAmount' => 'decimal:2',
        'roundAmount' => 'decimal:2',
        'freightCharges' => 'decimal:2',
        'deliveryExpense' => 'decimal:2',
        'additionalExpense' => 'decimal:2',
        'additionalExpenseReason' => 'string',
        'poDiscountPercent' => 'decimal:2',
        'poDiscountAmount' => 'decimal:2',
        'otherCharges' => 'decimal:2',
        'unloadBill' => 'decimal:2',
        'grandTotal' => 'decimal:2',
        'exchangeRate' => 'decimal:4',
        'paidAmount' => 'decimal:2',
        'balanceAmount' => 'decimal:2',
        'advanceAdjusted' => 'decimal:2',
        'creditNoteAdjusted' => 'decimal:2',
        'debitNoteAmount' => 'decimal:2',
        'paymentType' => 'string',
        'paymentStatus' => 'string',
        'accountHead' => 'string',
        'paymentHead' => 'string',
        'isPosted' => 'boolean',
        'isPoMatched' => 'boolean',
        'isGrnMatched' => 'boolean',
        'isQtyMatched' => 'boolean',
        'isPriceMatched' => 'boolean',
        'attachments' => 'array',
        'sales_transaction_id' => 'integer',
        'sales_synced_at' => 'datetime',
    ];
    
    /**
     * Boot method to add model events
     */
    protected static function boot()
    {
        parent::boot();
        
        static::creating(function ($invoice) {
            if (empty($invoice->invoiceNo)) {
                $invoice->invoiceNo = static::generateInvoiceNumber();
            }
        });
    }
    
    /**
     * Generate unique invoice number
     */
    public static function generateInvoiceNumber(): string
    {
        $prefix = 'INV-' . date('Y');
        $lastInvoice = static::where('invoiceNo', 'like', $prefix . '%')
            ->orderBy('invoiceNo', 'desc')
            ->first();
        
        if ($lastInvoice) {
            $lastNumber = (int) substr($lastInvoice->invoiceNo, -6);
            $newNumber = str_pad($lastNumber + 1, 6, '0', STR_PAD_LEFT);
        } else {
            $newNumber = '000001';
        }
        
        return $prefix . $newNumber;
    }
    
    /**
     * Calculate all totals
     */
public function calculateTotals(): void
{
    $subtotal = 0.0;
    $discountAmount = 0.0;
    $linesNet = 0.0;
    $legacyTax = 0.0;
    $legacyRound = 0.0;

    foreach ($this->items as $row) {
        $qty = (float) $row->quantity;
        $type = $row->deductionType ?? null;

        if ($type === 'flat') {
            $deduct = (float) ($row->deductionQtyFlat ?? $row->deductQty ?? 0);
        } elseif ($type === 'percentage') {
            $rate = (float) ($row->deductionQtyPercentage ?? 0);
            $deduct = round(($rate / 100) * $qty, 4);
        } else {
            $deduct = (float) ($row->deductQty ?? 0);
        }

        $netQty = max(0, $qty - $deduct);
        $lineSubtotal = $netQty * (float) $row->unitPrice;

        $lineDiscount = (float) ($row->discount ?? 0);
        $discountPercent = (float) ($row->discountPercent ?? 0);
        if ($discountPercent > 0) {
            $lineDiscount = $lineSubtotal * ($discountPercent / 100);
        }

        $afterDiscount = max(0, $lineSubtotal - $lineDiscount);
        $legacyTax += $afterDiscount * ((float) ($row->taxRate ?? 0) / 100);
        $legacyRound += (float) ($row->roundAmount ?? 0);

        $subtotal += $lineSubtotal;
        $discountAmount += $lineDiscount;
        $linesNet += $afterDiscount;
    }

    // Invoice-level taxRate/roundAmount (non-NULL) apply once against the
    // total of line items; NULL means a legacy invoice that still sums
    // per-line tax and round values.
    $taxAmount = $this->taxRate === null
        ? $legacyTax
        : $linesNet * ((float) $this->taxRate / 100);
    $roundTotal = $this->roundAmount === null
        ? $legacyRound
        : (float) $this->roundAmount;

    // PO Discount % and PO Discount (flat) are independent discounts, both
    // applied against the invoice's net line total, and both subtracted
    // together — matches the frontend (SupplierInvoiceForm.jsx).
    //
    // IMPORTANT: when a PO's GRN is split into chunks, each chunk gets its
    // own supplier invoice, and the PO discount is only ever carried by
    // the LAST chunk-invoice (see SupplierInvoiceService::createFromGrns).
    // But the discount PERCENTAGE must be applied against the combined net
    // line total of every invoice tied to that PO — not just this
    // invoice's own line items — otherwise an invoice holding only one of
    // several billed products ends up computing the discount against a
    // fraction of the PO's real subtotal (in effect, whichever items
    // happen to be on the invoice carrying the flag) instead of the whole
    // PO. Sibling invoices' net line totals are reconstructed from their
    // own already-persisted subtotal/discountAmount (subtotal minus their
    // item-level discount = their net line total), which this same method
    // keeps up to date on every invoice.
    $poWideLinesNet = $linesNet;
    if ($this->poId) {
        $poWideLinesNet += (float) static::query()
            ->where('poId', $this->poId)
            ->where('id', '!=', $this->id)
            ->get(['subtotal', 'discountAmount'])
            ->sum(fn ($invoice) => (float) $invoice->subtotal - (float) $invoice->discountAmount);
    }

    $poDiscountFromPercent = $poWideLinesNet * ((float) $this->poDiscountPercent / 100);
    $totalPoDiscount = (float) $this->poDiscountAmount + $poDiscountFromPercent;

    $grandTotal = $linesNet
        + $taxAmount
        + $roundTotal
        + (float) $this->vatAmount
        + (float) $this->aitAmount
        + (float) $this->freightCharges
        + (float) $this->unloadBill
        + (float) $this->otherCharges
        + (float) $this->deliveryExpense
        + (float) $this->additionalExpense
        - $totalPoDiscount;

    $balanceAmount = $grandTotal
        - (float) $this->paidAmount
        - (float) $this->advanceAdjusted
        - (float) $this->creditNoteAdjusted
        + (float) $this->debitNoteAmount;

    $this->forceFill([
        'subtotal' => round($subtotal, 2),
        'discountAmount' => round($discountAmount, 2),
        'taxAmount' => round($taxAmount, 2),
        'grandTotal' => round($grandTotal, 2),
        'balanceAmount' => round($balanceAmount, 2),
    ])->saveQuietly();
}
      
    
    /**
     * Schedule for payment
     */
    public function scheduleForPayment(): void
    {
        $this->update(['status' => 'scheduled_for_payment']);
    }
    
    /**
     * Get all items for this invoice.
     */
    public function items(): HasMany
    {
        return $this->hasMany(SupplierInvoiceItem::class, 'invoiceId');
    }
    
    /**
     * Get the vendor that owns the invoice.
     */
    public function vendor()
    {
        return $this->belongsTo(Vendor::class, 'vendorId');
    }
    
    /**
     * Get the company that owns the invoice.
     */
    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }
    
    /**
     * Get the purchase order if available.
     */
    public function purchaseOrder()
    {
        return $this->belongsTo(PurchaseOrder::class, 'poId');
    }
    
    /**
     * Get the GRN if available.
     */
    public function grn()
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'grnId');
    }

    /**
     * Strict parent GRN for the new parent/chunk invoice merge contract.
     */
    public function parentGrn(): BelongsTo
    {
        return $this->belongsTo(GoodsReceiveNote::class, 'parentGrnId');
    }

    /**
     * Chunk GRNs rolled up into this invoice via the supplier_invoice_grns
     * pivot. Each row represents one chunk under the strict parent GRN.
     */
    public function grns(): BelongsToMany
    {
        return $this->belongsToMany(
            GoodsReceiveNote::class,
            'supplier_invoice_grns',
            'invoiceId',
            'grnId'
        )->withTimestamps();
    }

    public function payableSchedule()
    {
        return $this->hasOne(PayableSchedule::class, 'invoiceId');
    }

    public function paymentPriority()
    {
        return $this->hasOne(InvoicePaymentPriority::class, 'invoiceId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function verifier(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verifiedBy');
    }

    public function verifiedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verifiedBy');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public static function generateInvoiceNo(): string
    {
        $latestId = self::max('id') ?? 0;
        $nextId = $latestId + 1;
        return 'INV' . date('y') . str_pad($nextId, 5, '0', STR_PAD_LEFT);
    }
}