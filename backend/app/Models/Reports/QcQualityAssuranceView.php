<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class QcQualityAssuranceView extends Model
{
    protected $table = 'qc_quality_assurance_view';

    public $timestamps = false;

    protected $guarded = [];

    public function save(array $options = [])
    {
        throw new \RuntimeException('This model is backed by a read-only database view.');
    }
}
