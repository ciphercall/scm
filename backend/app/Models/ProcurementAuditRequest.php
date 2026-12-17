<?php

namespace App\Models;

class ProcurementAuditRequest extends ProcurementViewModel
{
    protected $table = 'audit_request_fulfilment_view';
    protected $primaryKey = 'requestItemId';

    protected $hidden = ['requestFromSectorIds', 'requestToSectorIds', 'involvedSectorIds'];

    protected $casts = [
        'requestedQty' => 'float', 'approvedQty' => 'float', 'issuedQty' => 'float',
        'requestEstPrice' => 'float', 'requestEstAmount' => 'float',
        'transferRequestedQty' => 'float', 'transferDispatchedQty' => 'float',
        'transferReceivedQty' => 'float', 'transferValue' => 'float',
        'prQty' => 'float', 'poQty' => 'float', 'grnReceivedQty' => 'float',
        'grnAcceptedQty' => 'float', 'poAmount' => 'float', 'grnAmount' => 'float',
        'coveredQty' => 'float', 'gapQty' => 'float', 'transferInTransitQty' => 'float',
        'daysRequestToReceipt' => 'float',
        'isDirectIssue' => 'boolean', 'isLinkedToPr' => 'boolean',
    ];
}
