<?php

namespace App\Rules;

use App\Models\InventorySerial;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * stockIssueId holds the id of whatever the serial was issued to, and which table that is
 * depends on issueType (sector -> sectors, employee -> employees, department -> departments...).
 */
class ValidIssueTarget implements ValidationRule
{
    public function __construct(private ?string $issueType)
    {
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        if ($value === null || $value === '') {
            return;
        }

        $table = InventorySerial::ISSUE_TARGET_TABLES[$this->issueType ?? ''] ?? null;

        if (!$table || !Schema::hasTable($table)) {
            return; // 'other' or a table that doesn't exist yet: nothing to check against
        }

        if (!DB::table($table)->where('id', $value)->exists()) {
            $fail('The selected record does not exist for this issue type.');
        }
    }
}
