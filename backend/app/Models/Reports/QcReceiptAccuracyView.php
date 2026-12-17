<?php

namespace App\Models\Reports;

use Illuminate\Database\Eloquent\Model;

class QcReceiptAccuracyView extends Model
{
    protected $table = 'qc_receipt_accuracy_view';

    public $timestamps = false;

    protected $guarded = [];

    public function save(array $options = [])
    {
        throw new \RuntimeException('This model is backed by a read-only database view.');
    }
}
