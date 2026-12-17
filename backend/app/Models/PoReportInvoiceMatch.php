<?php

namespace App\Models;

class PoReportInvoiceMatch extends ProcurementViewModel
{
    protected $table = 'audit_po_invoice_match_view';
    protected $primaryKey = 'matchId';

    protected $casts = [
        'poGrandTotal' => 'float', 'receivedPercentage' => 'float',
        'invoicedPercentage' => 'float', 'paidPercentage' => 'float',
    ];
}
