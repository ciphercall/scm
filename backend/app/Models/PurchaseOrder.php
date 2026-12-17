<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use App\Traits\HasWorkflowApproval;

class PurchaseOrder extends Model
{
    use SoftDeletes, HasWorkflowApproval;

    protected $fillable = [
        'purchaseType','poNo','quotationId','prId','rfqId','vendorId','companyId',
        'sectorId','projectId','poDate','deliveryMethod','slipNumber','poConcernPerson',
        'expectedDeliveryDate','validUntil','subtotal','taxAmount','additionalExpense','additionalExpenseReason',
        'discountAmount','discountPercent','freightCharges','deliveryExpense','isFoc',
        'otherCharges','grandTotal','currency','exchangeRate',
        'partialDeliveryAllowed','isMultiDelivery',
        'paymentTerms','paymentTermDays','deliveryTerms',
        'deliveryAddress','billingAddress','note','internalNote','status',
        'createdBy','updatedBy','submittedBy','approvedBy','sentBy'
    ];

    protected $casts = [
        'poDate' => \App\Casts\DateOnlyCast::class,
        'expectedDeliveryDate' => \App\Casts\DateOnlyCast::class,
        'actualDeliveryDate' => \App\Casts\DateOnlyCast::class,
        'validUntil' => \App\Casts\DateOnlyCast::class,
        'termsConditions' => 'array',
        'specialInstructions' => 'array',
        'attachments' => 'array',
        'partialDeliveryAllowed' => 'boolean',
        'requiresQc' => 'boolean',
        'isMultiDelivery' => 'boolean',
        'isFoc' => 'boolean',
    ];

    /* ================= Relationships ================= */

    public function quotation() { return $this->belongsTo(VendorQuotation::class, 'quotationId'); }
    public function purchaseRequisition() { return $this->belongsTo(PurchaseRequisition::class, 'prId'); }
    public function rfq() { return $this->belongsTo(Rfq::class, 'rfqId'); }
    public function vendor() { return $this->belongsTo(Vendor::class, 'vendorId'); }
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function project() { return $this->belongsTo(Project::class, 'projectId'); }
    public function concernPerson()
    {
        return $this->belongsTo(Employee::class, 'poConcernPerson');
    }

    public function items() { return $this->hasMany(PurchaseOrderItem::class, 'poId'); }
    public function deliverySchedules() { return $this->hasMany(PoDeliverySchedule::class, 'poId'); }
    public function approvals() { return $this->hasMany(PoApproval::class, 'poId'); }
    public function grns() { return $this->hasMany(GoodsReceiveNote::class, 'poId'); }
    public function supplierInvoices() { return $this->hasMany(SupplierInvoice::class, 'poId'); }

    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }
    public function updater() { return $this->belongsTo(User::class, 'updatedBy'); }
    public function submitter() { return $this->belongsTo(User::class, 'submittedBy'); }
    public function approver() { return $this->belongsTo(User::class, 'approvedBy'); }
    public function sender() { return $this->belongsTo(User::class, 'sentBy'); }


    
    /**PoDeliverySchedule
     * Get the document type for workflow approval.
     */
    public function getDocumentType(): string
    {
        return 'purchase_order';
    }

    /**
     * Get the document number for workflow approval.
     */
    public function getDocumentNumber(): string
    {
        return $this->poNo;
    }

    /* ================= Business Logic ================= */

    public function calculateTotals(): void
    {
        $this->subtotal = $this->items->sum('amount');
        $this->taxAmount = $this->items->sum('taxAmount');
        $lineVat = $this->items->sum('vatAmount');

        // PO Discount % and PO Discount (flat) are independent discounts,
        // both applied against the subtotal, and both subtracted together —
        // matches the frontend (PurchaseOrderForm.jsx).
        $discountFromPercent = $this->subtotal * ((float) ($this->discountPercent ?? 0) / 100);
        $totalDiscount = (float) ($this->discountAmount ?? 0) + $discountFromPercent;

        $this->grandTotal =
            $this->subtotal +
            $this->taxAmount +
            $lineVat +
            (float) ($this->freightCharges ?? 0) +
            (float) ($this->otherCharges ?? 0) +
            (float) ($this->deliveryExpense ?? 0) +
            (float) ($this->additionalExpense ?? 0) -
            $totalDiscount;

        $this->save();
    }

    public function canEdit(): bool
    {
        return in_array($this->status, ['draft', 'pending_approval']);
    }

    public function canSubmit(): bool
    {
        return $this->status === 'draft';
    }

    public function canApprove(): bool
    {
        return $this->status === 'pending_approval';
    }

    public function getReceivedPercentage(): float
    {
        $ordered = $this->items->sum('quantity');
        $received = $this->items->sum('receivedQty');
        return $ordered > 0 ? round(($received / $ordered) * 100, 2) : 0;
    }

    public function updateReceivedQuantities(): void
    {
        $this->receivedPercentage = $this->getReceivedPercentage();
        $this->save();
    }

    /* ================= Static Factories ================= */

   public static function createFromQuotation(VendorQuotation $quotation): self
{
    if (!$quotation->rfq) {
        throw new \Exception('Quotation is not linked to an RFQ.');
    }

    return self::create([
        'quotationId' => $quotation->id,
        'vendorId' => $quotation->vendorId,
        'companyId' => $quotation->rfq->companyId,
        'sectorId' => $quotation->rfq->sectorId,
        'poDate' => now(),
        'expectedDeliveryDate' => now()->addDays($quotation->deliveryDays ?? 0),
        'status' => 'draft'
    ]);
}

    public static function prepareFromQuotation(VendorQuotation $quotation): array
{
    return [
        'quotationId' => $quotation->id,
            'rfqId' => $quotation->rfqId,
            'prId' => $quotation->rfq?->prId ?: $quotation->prId,
        'vendorId' => $quotation->vendorId,
            'companyId' => $quotation->rfq?->companyId ?: $quotation->companyId,
            'sectorId' => $quotation->rfq?->sectorId ?: $quotation->sectorId,
                'currency' => $quotation->currency ?: 'BDT',
                'paymentTerms' => $quotation->paymentTerms,
                'paymentTermDays' => $quotation->paymentTermDays ?? 30,
                'deliveryTerms' => $quotation->deliveryTerms,
                'subtotal' => $quotation->subtotal ?? 0,
                'taxAmount' => $quotation->taxAmount ?? 0,
                'discountAmount' => $quotation->discountAmount ?? 0,
                'discountPercent' => $quotation->discountPercent ?? 0,
                'freightCharges' => $quotation->freightCharges ?? 0,
                'otherCharges' => $quotation->otherCharges ?? 0,
                'grandTotal' => $quotation->grandTotal ?? 0,
        'status' => 'draft',
    ];
}

public static function prepareFromPr(PurchaseRequisition $pr, int $vendorId): array
{
    return [
        'prId' => $pr->id,
            'companyId' => $pr->companyId,
            'sectorId' => $pr->sectorId,
        'vendorId' => $vendorId,
        'poDate' => now(),
            'expectedDeliveryDate' => $pr->requiredDate,
        'note' => $pr->note,
            'currency' => $pr->currency ?: 'BDT',
            'paymentTermDays' => 30,
            'subtotal' => $pr->totalAmount ?? 0,
            'taxAmount' => $pr->taxAmount ?? 0,
            'discountAmount' => 0,
            'freightCharges' => 0,
            'otherCharges' => 0,
            'grandTotal' => $pr->grandTotal ?? 0,
            'status' => 'draft',
    ];
}

protected static function booted(): void
{
    // Generate PO number on create
    static::creating(function ($po) {
        // Only generate if not already set
        if (empty($po->poNo)) {

            // Ensure companyId exists
            if (!$po->companyId) {
                throw new \Exception('companyId is required to generate PO number.');
            }

            $company = Company::find($po->companyId);

            if (!$company) {
                throw new \Exception('Invalid company for PO number generation.');
            }

            // Use your existing service method
            $po->poNo = app(PurchaseOrderService::class)
                ->generatePoNo($company);
        }
    });

    // Release / re-hold PR quantity when a PO is cancelled, rejected or restored
    static::updated(function (PurchaseOrder $po) {
        if (! $po->wasChanged('status')) {
            return;
        }

        $released = ['cancelled', 'rejected'];
        $was = $po->getOriginal('status');

        // Only act when the PO moves into or out of a "releases quantity" state
        if (in_array($po->status, $released, true) === in_array($was, $released, true)) {
            return;
        }

        $prItemIds = $po->items()->pluck('prItemId')->filter()->unique();

        if ($prItemIds->isEmpty()) {
            return;
        }

        $prItems = \App\Models\PurchaseRequisitionItem::with('purchaseRequisition')
            ->whereIn('id', $prItemIds)
            ->get();

        $prItems->each->updateOrderedQty();

        $prItems->pluck('purchaseRequisition')->filter()->unique('id')
            ->each(fn ($pr) => app(\App\Services\PurchaseRequisitionService::class)
                ->updateOrderedProgress($pr->fresh()));
    });
}



}