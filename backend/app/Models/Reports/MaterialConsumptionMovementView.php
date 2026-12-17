<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class MaterialConsumptionMovementView extends Model
{
    use ReadOnlyReportView;
    protected $table = 'material_consumption_movement_view';
    public $timestamps = false;
    protected $guarded = [];
}