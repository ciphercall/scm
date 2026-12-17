<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\Auth;

class Rfq extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'rfqNo',
        'prId',
        'companyId',
        'sectorId',
        'title',
        'description',
        'issueDate',
        'dueDate',
        'validityDate',
        'estimatedTotal',
        'currency',
        'termsConditions',
        'deliveryTerms',
        'paymentTerms',
        'attachments',
        'instructions',
        'targetVendorCategory',
        'targetVendorType',
        'status',
        'vendorsInvited',
        'quotationsReceived',
        'createdBy',
        'updatedBy',
        'submittedBy',
        'approvedBy',
        'sentBy',
        'sentAt',
    ];

    protected $casts = [
        'termsConditions' => 'array',
        'deliveryTerms' => 'array',
        'paymentTerms' => 'array',
        'attachments' => 'array',
        'issueDate' => \App\Casts\DateOnlyCast::class,
        'dueDate' => \App\Casts\DateOnlyCast::class,
        'validityDate' => \App\Casts\DateOnlyCast::class,
    ];

    /* ================= Relationships ================= */

    public function purchaseRequisition()
    {
        return $this->belongsTo(PurchaseRequisition::class, 'prId');
    }

    public function company()
    {
        return $this->belongsTo(Company::class, 'companyId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }

    public function items()
    {
        return $this->hasMany(RfqItem::class, 'rfqId');
    }

    public function vendors()
    {
        return $this->belongsToMany(Vendor::class, 'rfq_vendors', 'rfqId', 'vendorId');
    }

    public function rfqVendors()
    {
        return $this->hasMany(RfqVendor::class, 'rfqId');
    }

    public function quotations()
    {
        return $this->hasMany(VendorQuotation::class, 'rfqId');
    }

    public function comparisons()
    {
        return $this->hasMany(QuotationComparison::class, 'rfqId');
    }

    public function purchaseOrders()
    {
        return $this->hasMany(PurchaseOrder::class, 'rfqId');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter()
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function approver()
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    /* ================= Business Methods ================= */

   
    public function send(): void
    {
        $this->update([
            'status' => 'sent',
            'sentBy' => Auth::id(),
            'submittedBy' => Auth::id(),
            'sentAt' => now(),
        ]);
    }

    public function close(): void
    {
        $this->update(['status' => 'closed']);
    }

    public function cancel(): void
    {
        $this->update(['status' => 'cancelled']);
    }

    public function addVendor(int $vendorId): void
    {
        $this->rfqVendors()->create([
            'vendorId' => $vendorId,
            'invitedBy' => Auth::id(),
            'invitedAt' => now(),
        ]);

        $this->increment('vendorsInvited');
    }

    public function removeVendor(int $vendorId): void
    {
        $this->rfqVendors()->where('vendorId', $vendorId)->delete();
    }

    public function getInvitedVendors()
    {
        return $this->rfqVendors()->whereIn('status', ['invited', 'sent'])->get();
    }

    public function getReceivedQuotations()
    {
        return $this->quotations()->where('status', 'submitted')->get();
    }

    public function getPendingVendors()
    {
        return $this->rfqVendors()->whereIn('status', ['invited', 'sent'])->get();
    }

    public function isOverdue(): bool
    {
        return now()->gt($this->dueDate);
    }

    public function canReceiveQuotations(): bool
    {
        return in_array($this->status, ['sent', 'quotations_received'])
            && !$this->isOverdue();
    }

    public function matchesVendorScope(?Vendor $vendor): bool
    {
        if (!$vendor) {
            return false;
        }

        $matchesCategory = in_array($this->targetVendorCategory, [null, '', 'all'], true)
            || $vendor->vendor_category === $this->targetVendorCategory;
        $matchesType = in_array($this->targetVendorType, [null, '', 'all'], true)
            || $vendor->vendor_type === $this->targetVendorType;

        return $matchesCategory && $matchesType;
    }
}

