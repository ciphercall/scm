<?php

namespace App\Models;

class ProcurementAuditGrnLine extends ProcurementViewModel
{
   protected $table = 'audit_grn_line_sector_view';
    protected $primaryKey = 'grnItemId';

    protected $hidden = ['requestFromSectorIds', 'requestToSectorIds'];

    protected $casts = [
        'orderedQty' => 'float', 'previouslyReceivedQty' => 'float', 'receivedQty' => 'float',
        'acceptedQty' => 'float', 'rejectedQty' => 'float', 'pendingQcQty' => 'float',
        'unaccountedQty' => 'float', 'poQty' => 'float', 'poUnitPrice' => 'float',
        'grnUnitPrice' => 'float', 'priceVariance' => 'float', 'totalAmount' => 'float',
        'qcPassedQty' => 'float', 'qcFailedQty' => 'float', 'qcPendingQty' => 'float',
        'failedItemQty' => 'float', 'returnedToVendorQty' => 'float', 'failedValue' => 'float',
        'requiresQc' => 'boolean',
    ];
}
