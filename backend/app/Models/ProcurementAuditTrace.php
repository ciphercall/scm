<?php

namespace App\Models;

class ProcurementAuditTrace extends ProcurementViewModel
{
     protected $table = 'audit_procurement_trace_sector_view';
    protected $primaryKey = 'prItemId';

    protected $hidden = [
        'requestFromSectorIds', 'requestToSectorIds', 'deliverySectorIds',
        'grnSectorIds', 'involvedSectorIds',
    ];

    protected $casts = [
        'requestedQty' => 'float', 'requestApprovedQty' => 'float', 'requestEstPrice' => 'float',
        'prQty' => 'float', 'prOrderedQty' => 'float', 'prPendingQty' => 'float',
        'prEstPrice' => 'float', 'prAmount' => 'float',
        'lowestQuotePrice' => 'float', 'highestQuotePrice' => 'float',
        'poQty' => 'float', 'poReceivedQty' => 'float', 'poAcceptedQty' => 'float',
        'poRejectedQty' => 'float', 'poInvoicedQty' => 'float',
        'poAvgPrice' => 'float', 'awardedQuotePrice' => 'float', 'poAmount' => 'float',
        'cancelledPoReceivedQty' => 'float',
        'grnReceivedQty' => 'float', 'grnAcceptedQty' => 'float', 'grnRejectedQty' => 'float',
        'grnPendingQcQty' => 'float', 'grnAvgPrice' => 'float', 'grnAmount' => 'float',
        'qcPassedQty' => 'float', 'qcFailedQty' => 'float', 'qcPendingQty' => 'float',
        'poVsPrQtyVariance' => 'float', 'grnVsPoQtyVariance' => 'float',
        'poVsQuotePriceVariance' => 'float', 'poVsPrPriceVariance' => 'float',
        'grnVsPoPriceVariance' => 'float',
        'daysRequestApprovalToPr' => 'float', 'daysPrApproval' => 'float',
        'daysPrApprovedToPo' => 'float', 'daysPoToFirstGrn' => 'float', 'daysPrToFirstGrn' => 'float',
        'poSelfApproved' => 'boolean', 'isFromRequests' => 'boolean',
    ];
}
