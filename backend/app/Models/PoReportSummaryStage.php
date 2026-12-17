<?php

namespace App\Models;

/** PO summary rows plus "poStage" (see audit_po_stage_view). */
class PoReportSummaryStage extends PoReportSummary
{
    protected $table = 'audit_po_stage_view';
}
