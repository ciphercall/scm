<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QcStandardDetail extends Model
{
    use HasFactory;

    protected $guarded = ['id'];

    protected $casts = [
        'isMandatory' => 'boolean',
    ];

    public function standard(): BelongsTo
    {
        return $this->belongsTo(QcStandard::class, 'standardId');
    }

    public function parameter(): BelongsTo
    {
        return $this->belongsTo(QcParameter::class, 'parameterId');
    }

    public function warningLogs(): HasMany
    {
        return $this->hasMany(QcWarningLog::class, 'standardDetailId');
    }
}