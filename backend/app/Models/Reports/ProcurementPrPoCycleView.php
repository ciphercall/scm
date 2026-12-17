<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class ProcurementPrPoCycleView extends Model
{
    protected $table = 'procurement_pr_po_cycle_view';
    public $timestamps = false;
    protected $guarded = [];

    public function save(array $options = [])
    {
        throw new \RuntimeException('This model is backed by a read-only database view.');
    }
}
