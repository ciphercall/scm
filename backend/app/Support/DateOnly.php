<?php

namespace App\Support;

use DateTimeInterface;
use DateTimeZone;
use Illuminate\Support\Carbon;
use Stringable;

/**
 * A Carbon subclass that represents a date-only value.
 *
 * It always serializes to JSON / toArray as `Y-m-d`, preserving the calendar
 * date originally stored in the database regardless of the configured time zone.
 */
class DateOnly extends Carbon implements Stringable
{
    /**
     * Create a DateOnly from any supported date input.
     *
     * @param mixed $value
     * @param string|DateTimeZone|null $timezone
     * @return static|null
     */
    public static function fromDateValue(mixed $value, DateTimeZone|string $timezone = null): ?self
    {
        if ($value === null || $value === '') {
            return null;
        }

        if ($value instanceof self) {
            return $value;
        }

        $timezone = $timezone ?: config('app.timezone');

        if ($value instanceof DateTimeInterface) {
            // Keep the original calendar date by re-parsing just the date
            // portion in the target time zone.
            return new self($value->format('Y-m-d'), $timezone);
        }

        if (is_string($value)) {
            $value = trim($value);

            // Already a plain Y-m-d string.
            if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $value)) {
                return new self($value, $timezone);
            }

            // ISO or other string containing a date; parse it, then normalise
            // the calendar date in the target time zone.
            $parsed = Carbon::parse($value);

            return new self($parsed->format('Y-m-d'), $timezone);
        }

        return new self($value, $timezone);
    }

    /**
     * Return the date as `Y-m-d` for all JSON serialization paths.
     */
    public function toJSON(): string
    {
        return $this->toDateString();
    }

    /**
     * Provide the same plain `Y-m-d` string for json_encode / JsonResource.
     */
    public function jsonSerialize(): mixed
    {
        return $this->toJSON();
    }
}
