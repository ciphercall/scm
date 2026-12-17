<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QcInspectionDetail extends Model
{
    use  HasFactory;

    protected $guarded = ['id'];

    /**
     * Consistent with Laravel 11 style found in your other models.
     */
    protected function casts(): array
    {
        return [
            'isPassed' => 'boolean',
            'minValue' => 'float',
            'maxValue' => 'float',
            'actualValue' => 'float',
            'moisture' => 'float',
            'fungus' => 'float',
            'packagesQty' => 'integer',
            'packagesWeight' => 'float',
            'deductions' => 'array',
        ];
    }

    /* ========= RELATIONSHIPS ========= */

    /**
     * Link back to the parent inspection header.
     */
    public function inspection(): BelongsTo
    {
        return $this->belongsTo(QcInspection::class, 'inspectionId');
    }

    /**
     * Link to the specific QC parameter definition.
     */
    public function parameter(): BelongsTo
    {
        return $this->belongsTo(QcParameter::class, 'parameterId');
    }

    public function warningLogs(): HasMany
    {
        return $this->hasMany(QcWarningLog::class, 'inspectionDetailId');
    }

    /* ========= METHODS ========= */

    /**
     * Evaluates if the actualValue falls within the defined min/max range.
     * * @return bool
     */
    public function evaluate(): bool
    {
        // If no values are set,  cannot pass/fail based on numeric range
        if ($this->actualValue === null) {
            return false;
        }

        // Check against minimum threshold
        if ($this->minValue !== null && (float)$this->actualValue < (float)$this->minValue) {
            return false;
        }

        // Check against maximum threshold
        if ($this->maxValue !== null && (float)$this->actualValue > (float)$this->maxValue) {
            return false;
        }

        return true;
    }

    /**
     * Automatically update the isPassed attribute based on evaluation.
     */
    public function autoValidate(): void
    {
        $this->update(['isPassed' => $this->evaluate()]);
    }
}