<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class ProcurementQuotationComparisonView extends Model
{
    protected $table = 'procurement_quotation_comparison_view';
    public $timestamps = false;
    protected $guarded = [];

    public function save(array $options = [])
    {
        throw new \RuntimeException('This model is backed by a read-only database view.');
    }
}
