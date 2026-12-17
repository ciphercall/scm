<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class VendorQuotation extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'quotationNo','vendorQuotationNo','rfqId','prId','vendorId','companyId','sectorId','quotationDate',
        'rfqVendorId',
        'validUntil','subtotal','taxAmount','discountAmount',
        'discountPercent','freightCharges','otherCharges',
        'grandTotal','currency','deliveryDays','expectedDeliveryDate',
        'paymentTerms','paymentTermDays','deliveryTerms',
        'warrantyMonths','warrantyTerms','remarks','attachments',
        'status','submissionSource','captureSource','quotationGroupId','submittedByName','submittedByEmail','isRecommended','priceScore','deliveryScore',
        'qualityScore','totalScore','rank','evaluationRemarks',
        'createdBy','evaluatedBy','evaluatedAt','selectedBy','selectedAt'
    ];

    protected $casts = [
        'attachments' => 'array',
        'quotationGroupId' => 'string',
    ];

    public function rfq() { return $this->belongsTo(Rfq::class, 'rfqId'); }
    public function purchaseRequisition() { return $this->belongsTo(PurchaseRequisition::class, 'prId'); }
    public function vendor() { return $this->belongsTo(Vendor::class, 'vendorId'); }
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function rfqVendor() { return $this->belongsTo(RfqVendor::class, 'rfqVendorId'); }
    public function items() { return $this->hasMany(VendorQuotationItem::class, 'quotationId'); }
    public function approvals() { return $this->hasMany(VendorQuotationApproval::class, 'quotationId'); }
    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }
    public function evaluator() { return $this->belongsTo(User::class, 'evaluatedBy'); }
    public function selector() { return $this->belongsTo(User::class, 'selectedBy'); }



    public function calculateTotals(): void
    {
        $subtotal = $this->items()->sum('amount');
        $this->update(['subtotal' => $subtotal, 'grandTotal' => $subtotal]);
    }

    public function submit(): void
    {
        $wasSubmitted = $this->status === 'submitted';

        $this->update(['status' => 'submitted']);

        if (!$wasSubmitted && $this->rfq) {
            $this->rfq->increment('quotationsReceived');
        }
    }

    public function shortlist(): void { $this->update(['status' => 'shortlisted']); }
    public function select(?int $userId = null): void
    {
        $this->update([
            'status' => 'selected',
            'selectedBy' => $userId ?? auth()->id(),
            'selectedAt' => now(),
        ]);
    }

    public function reject(?string $reason = null): void
    {
        $this->update([
            'status' => 'rejected',
            'evaluationRemarks' => $reason ?: $this->evaluationRemarks,
        ]);
    }

    public function cancel(?string $reason = null): void
    {
        $this->update([
            'status' => 'cancelled',
            'evaluationRemarks' => $reason ?: $this->evaluationRemarks,
        ]);
    }

    public function calculateScores(): void
    {
        $scores = app(\App\Services\QuotationService::class)->calculateScores($this, []);

        $this->update($scores);
    }

    public function isExpired(): bool { return now()->gt($this->validUntil); }
    public function isValid(): bool { return !$this->isExpired(); }


    protected static function booted()
{
    static::creating(function ($quotation) {
        // temporary placeholder if needed
        if (empty($quotation->quotationNo)) {
            $quotation->quotationNo = 'TMP';
        }
    });

    static::created(function ($quotation) {
        $quotation->forceFill([
            'quotationNo' => 'QTN-' . now()->format('ym') . $quotation->id,
        ])->saveQuietly();
    });
}
}

