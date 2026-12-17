<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class QcQualityPerformanceView extends Model
{
    protected $table = 'qc_quality_performance_view';

    public $timestamps = false;

    protected $guarded = [];

    public function save(array $options = [])
    {
        throw new \RuntimeException('This model is backed by a read-only database view.');
    }
}
