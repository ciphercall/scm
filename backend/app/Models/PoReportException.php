<?php

namespace App\Models;

class PoReportException extends ProcurementViewModel
{
    protected $table = 'audit_po_exception_view';
    protected $primaryKey = null; // one PO item can trigger many rules

    protected $hidden = ['involvedSectorIds'];
}
