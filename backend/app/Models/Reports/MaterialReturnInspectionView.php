<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class MaterialReturnInspectionView extends Model
{
    use ReadOnlyReportView;
    protected $table = 'material_return_inspection_view';
    public $timestamps = false;
    protected $guarded = [];
}
