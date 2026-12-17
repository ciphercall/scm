<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class MaterialCustodyReconciliationView extends Model
{
    use ReadOnlyReportView;
    protected $table = 'material_custody_reconciliation_view';
    public $timestamps = false;
    protected $guarded = [];
}
