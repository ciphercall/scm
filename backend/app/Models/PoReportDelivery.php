<?php

namespace App\Models;

class PoReportDelivery extends ProcurementViewModel
{
    protected $table = 'audit_po_delivery_view';
    protected $primaryKey = 'scheduleId';

    protected $casts = [
        'scheduledQty' => 'float', 'deliveredQty' => 'float', 'pendingQty' => 'float',
        'receivedAtSectorQty' => 'float',
    ];
}
