<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

// Put this file at app/Models/Reports/MaterialCustodyReconciliationView.php
class MaterialCustodyReconciliationView extends Model
{
    protected $table = 'material_custody_reconciliation_view';
    public $timestamps = false;
    protected $guarded = [];

    public function save(array $options = [])
    {
        throw new \RuntimeException('This model is backed by a read-only database view.');
    }
}
