<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class MaterialAuditExceptionView extends Model
{
    use ReadOnlyReportView;
    protected $table = 'material_audit_exception_view';
    public $timestamps = false;
    protected $guarded = [];
}

