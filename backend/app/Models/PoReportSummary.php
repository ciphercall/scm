<?php

namespace App\Models;

class PoReportSummary extends ProcurementViewModel
{
    protected $table = 'audit_po_summary_view';
    protected $primaryKey = 'poId';

    protected $hidden = ['involvedSectorIds', 'productIdList', 'categoryIdList'];

    protected $casts = [
        'poSubtotal' => 'float', 'poTaxAmount' => 'float', 'poDiscountAmount' => 'float',
        'poFreightCharges' => 'float', 'poOtherCharges' => 'float', 'poGrandTotal' => 'float',
        'receivedPercentage' => 'float', 'invoicedPercentage' => 'float', 'paidPercentage' => 'float',
        'totalQty' => 'float', 'receivedQty' => 'float', 'acceptedQty' => 'float', 'rejectedQty' => 'float',
        'invoicedQty' => 'float', 'pendingDeliveryQty' => 'float', 'poItemsAmount' => 'float',
        'grnAmount' => 'float', 'failedValue' => 'float', 'qcFailedQty' => 'float', 'qcPendingQty' => 'float',
        'daysPoApproval' => 'float',
        'requiresQc' => 'boolean', 'poSelfApproved' => 'boolean',
    ];
}
