<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ThreeWayMatch extends Model
{
    protected $fillable = [
        'invoiceId', 'poId', 'grnId',
        'status',
        'qtyMatched', 'priceMatched', 'totalMatched',
        'qtyVariance', 'priceVariance', 'totalVariance',
        'tolerancePercent',
        'discrepancies', 'remarks',
        'exceptionApproved', 'exceptionReason',
        'exceptionApprovedBy', 'exceptionApprovedAt',
        'matchedBy', 'matchedAt'
    ];

    protected $casts = [
        'discrepancies' => 'array',
        'matchedAt' => 'datetime'
    ];

    public function approveException(int $userId, string $reason): void
    {
        $this->update([
            'exceptionApproved' => true,
            'exceptionReason' => $reason,
            'exceptionApprovedBy' => $userId,
            'exceptionApprovedAt' => now(),
            'status' => 'exception_approved'
        ]);
    }
}
