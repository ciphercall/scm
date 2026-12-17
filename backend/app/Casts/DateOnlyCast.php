<?php

namespace App\Casts;

use App\Support\DateOnly;
use Illuminate\Contracts\Database\Eloquent\CastsAttributes;
use Illuminate\Database\Eloquent\Model;

/**
 * Cast for date-only database columns.
 *
 * Retrieves as an App\Support\DateOnly (a Carbon subclass) so existing code
 * keeps working with `->toDateString()`, `->format()` etc. Stores and
 * serializes as a plain `Y-m-d` string so the frontend never sees a
 * time-zone shifted timestamp.
 */
class DateOnlyCast implements CastsAttributes
{
    public function get(Model $model, string $key, mixed $value, array $attributes): ?DateOnly
    {
        return DateOnly::fromDateValue($value);
    }

    public function set(Model $model, string $key, mixed $value, array $attributes): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return DateOnly::fromDateValue($value)?->toDateString();
    }
}
