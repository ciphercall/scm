<?php

namespace App\Models;

class PoReportLifecycle extends ProcurementViewModel
{
    protected $table = 'audit_po_lifecycle_view';
    protected $primaryKey = 'poItemId';

    protected $hidden = ['involvedSectorIds'];

    protected $casts = [
        'poSubtotal' => 'float', 'poTaxAmount' => 'float', 'poDiscountAmount' => 'float',
        'poFreightCharges' => 'float', 'poOtherCharges' => 'float', 'poGrandTotal' => 'float',
        'receivedPercentage' => 'float', 'invoicedPercentage' => 'float', 'paidPercentage' => 'float',
        'poQty' => 'float', 'poUnitPrice' => 'float', 'poItemDiscount' => 'float', 'poItemTax' => 'float',
        'poItemAmount' => 'float', 'poItemReceivedQty' => 'float', 'poItemAcceptedQty' => 'float',
        'poItemRejectedQty' => 'float', 'poItemInvoicedQty' => 'float',
        'prQty' => 'float', 'prEstPrice' => 'float', 'requestedQty' => 'float',
        'quotedUnitPrice' => 'float', 'lowestQuotePrice' => 'float', 'scheduledQty' => 'float',
        'grnReceivedQty' => 'float', 'grnAcceptedQty' => 'float', 'grnRejectedQty' => 'float',
        'grnPendingQcQty' => 'float', 'grnAvgPrice' => 'float', 'grnAmount' => 'float',
        'qcPassedQty' => 'float', 'qcFailedQty' => 'float', 'qcPendingQty' => 'float',
        'failedItemQty' => 'float', 'returnedToVendorQty' => 'float', 'failedValue' => 'float',
        'pendingDeliveryQty' => 'float', 'overReceiptQty' => 'float',
        'poVsQuotePriceVariance' => 'float', 'poVsPrPriceVariance' => 'float', 'grnVsPoPriceVariance' => 'float',
        'daysPoApproval' => 'float',
        'requiresQc' => 'boolean', 'poSelfApproved' => 'boolean',
    ];
}
