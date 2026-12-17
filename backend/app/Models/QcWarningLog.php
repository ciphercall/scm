<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QcWarningLog extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'resolvedAt' => 'datetime',
    ];

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(QcInspection::class, 'inspectionId');
    }

    public function inspectionDetail(): BelongsTo
    {
        return $this->belongsTo(QcInspectionDetail::class, 'inspectionDetailId');
    }

    public function standard(): BelongsTo
    {
        return $this->belongsTo(QcStandard::class, 'standardId');
    }

    public function standardDetail(): BelongsTo
    {
        return $this->belongsTo(QcStandardDetail::class, 'standardDetailId');
    }

    public function parameter(): BelongsTo
    {
        return $this->belongsTo(QcParameter::class, 'parameterId');
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolvedBy');
    }
}