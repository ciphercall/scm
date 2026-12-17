<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class QcParameter extends Model
{
    use HasFactory, SoftDeletes;

    protected $guarded = ['id'];

    protected $fillable = [
        'parameterCode', 'parameterName', 'parameterNameBn', 'categoryId', 
        'productId', 'qcDepartmentId', 'dataType', 'options', 'minValue', 'maxValue', 
        'unit', 'tolerance', 'isMandatory', 'failOnOutOfRange', 
        'displayOrder', 'isActive', 'createdBy', 'updatedBy', 'submittedBy', 'approvedBy'
    ];

    protected $appends = ['scope'];

    protected function casts(): array
    {
        return [
            'options' => 'array',
            'isMandatory' => 'boolean',
            'failOnOutOfRange' => 'boolean',
            'isActive' => 'boolean',
        ];
    }

    /**
     * Scope accessor — every QcParameter is either category-scoped or product-scoped (xor).
     * Falls back to null only for legacy rows where neither id is set; new rows must satisfy
     * the cross-field validation in {@see \App\Http\Requests\StoreQcParameterRequest}.
     */
    public function getScopeAttribute(): ?string
    {
        if ($this->productId !== null) {
            return 'product';
        }

        if ($this->categoryId !== null) {
            return 'category';
        }

        return null;
    }

    /**
     * Generate the next unique parameterCode for the given scope.
     *
     * Format (new, scope-prefixed namespace):
     *   - category-scoped (categoryId set, productId null) → "QC-C{categoryId}-NNNN"
     *   - product-scoped  (productId set, categoryId null) → "QC-P{productId}-NNNN"
     *
     * The lookup filters by the scope-specific prefix (e.g. "QC-C7-%") so it
     * intentionally ignores any legacy "QC-0-NNNN" rows still living in the
     * table — those keep their existing codes; only NEW rows use the new
     * namespace.
     *
     * MUST be invoked inside a DB transaction. The query takes a pessimistic
     * lock on every row matching the prefix so concurrent inserts for the
     * same scope serialize on the existing set. That lock cannot cover an
     * empty result set, so a second concurrent "first ever" insert for the
     * same scope can still race past — callers must wrap the create in a
     * retry that re-runs this helper on a SQLSTATE 23505 (unique violation).
     */
    public static function generateParameterCode(?int $categoryId, ?int $productId): string
    {
        $hasCategory = $categoryId !== null;
        $hasProduct = $productId !== null;

        if ($hasCategory === $hasProduct) {
            throw new \InvalidArgumentException(
                'QcParameter scope must be exactly one of categoryId or productId.'
            );
        }

        $prefix = $hasCategory
            ? "QC-C{$categoryId}-"
            : "QC-P{$productId}-";

        $codes = static::query()
            ->where('parameterCode', 'like', $prefix . '%')
            ->lockForUpdate()
            ->pluck('parameterCode');

        $max = 0;
        foreach ($codes as $code) {
            $suffix = substr((string) $code, strlen($prefix));
            // Tolerate trailing zero-padding only; anything else is skipped so
            // a hand-edited oddball code can't poison the sequence.
            if ($suffix !== '' && ctype_digit($suffix)) {
                $n = (int) $suffix;
                if ($n > $max) {
                    $max = $n;
                }
            }
        }

        $next = $max + 1;

        return $prefix . str_pad((string) $next, 4, '0', STR_PAD_LEFT);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'categoryId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function qcDepartment(): BelongsTo
    {
        return $this->belongsTo(QcDepartment::class, 'qcDepartmentId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updatedBy');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submittedBy');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approvedBy');
    }

    public function validateValue(mixed $value): bool
    {
        if ($value === null) {
            return !$this->isMandatory;
        }

        return match ($this->dataType) {
            'boolean' => is_bool($value),
            'numeric' => is_numeric($value) && $this->isWithinTolerance((float) $value),
            'range' => is_numeric($value) && $this->isWithinTolerance((float) $value),
            'select' => in_array($value, $this->options ?? [], true),
            'text' => is_string($value),
            default => false,
        };
    }

    public function isWithinTolerance(float $value): bool
    {
        $min = $this->minValue;
        $max = $this->maxValue;

        if ($min === null && $max === null) {
            return true;
        }

        $tolerance = $this->tolerance ?? 0;
        $minAllowed = $min;
        $maxAllowed = $max;

        if ($tolerance > 0 && $min !== null && $max !== null) {
            $range = $max - $min;
            $buffer = $range * ($tolerance / 100);
            $minAllowed = $min - $buffer;
            $maxAllowed = $max + $buffer;
        } elseif ($tolerance > 0 && $min !== null && $max === null) {
            $minAllowed = $min - ($min * ($tolerance / 100));
        } elseif ($tolerance > 0 && $max !== null && $min === null) {
            $maxAllowed = $max + ($max * ($tolerance / 100));
        }

        $inRange = true;

        if ($minAllowed !== null && $value < $minAllowed) {
            $inRange = false;
        }

        if ($maxAllowed !== null && $value > $maxAllowed) {
            $inRange = false;
        }

        return $this->failOnOutOfRange ? $inRange : true;
    }
}
