<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RfqVendor extends Model
{
    protected $fillable = [
        'rfqId','vendorId','invitationToken','status','invitedAt',
        'sentAt','viewedAt','respondedAt','invitationExpiresAt',
        'emailSentTo','emailSentAt','declineReason','invitedBy'
    ];

    protected $casts = [
        'invitedAt' => 'datetime',
        'sentAt' => 'datetime',
        'viewedAt' => 'datetime',
        'respondedAt' => 'datetime',
        'invitationExpiresAt' => 'datetime',
        'emailSentAt' => 'datetime',
    ];

    public function rfq() { return $this->belongsTo(Rfq::class, 'rfqId'); }
    public function vendor() { return $this->belongsTo(Vendor::class, 'vendorId'); }
    public function quotation()
    {
        return $this->hasOne(VendorQuotation::class, 'vendorId', 'vendorId')
            ->whereColumn('rfqId', 'rfq_vendors.rfqId');
    }
    public function invitedByUser()
    {
        return $this->belongsTo(User::class, 'invitedBy');
    }

    public function markViewed(): void
    {
        $this->update([
            'status' => in_array($this->status, ['invited', 'sent'], true) ? 'viewed' : $this->status,
            'viewedAt' => $this->viewedAt ?: now(),
        ]);
    }

    public function isExpired(): bool
    {
        return $this->invitationExpiresAt !== null && now()->greaterThan($this->invitationExpiresAt);
    }
}
