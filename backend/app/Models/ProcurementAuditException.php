<?php

namespace App\Models;

class ProcurementAuditException extends ProcurementViewModel
{
    protected $table = 'audit_procurement_exception_sector_view';
    protected $primaryKey = null; // one PR item can trigger many rules

    protected $hidden = [
        'requestFromSectorIds', 'requestToSectorIds', 'deliverySectorIds',
        'grnSectorIds', 'involvedSectorIds',
    ];
}