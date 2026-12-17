<?php

namespace App\Services;

use App\Models\InventorySerial;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Keeps serial numbers unique per company by versioning duplicates instead of
 * rejecting them: an already-registered serial SN-1 is registered as SN-1_v2,
 * SN-1_v3, ... (smallest free version of the same family).
 */
class SerialVersionResolver
{
    /** How many version candidates are tried before giving up. */
    private const MAX_ATTEMPTS = 999;

    /**
     * Resolve a single serial number.
     *
     * Returns ['submitted' => ..., 'assigned' => ..., 'version' => ...] when the
     * serial is already taken for the company - a row exists in inventory_serials
     * (soft-deleted rows included) with a case-insensitively equal serial_no, or
     * the value appears in $reserved - and null when the serial is free to use
     * as-is.
     *
     * @param  string  $companyId
     * @param  string  $serialNo
     * @param  array<int,string>  $reserved  values that must be treated as taken
     * @return array{submitted: string, assigned: string, version: int}|null
     */
    public function resolve(string $companyId, string $serialNo, array $reserved = []): ?array
    {
        return $this->locked($companyId, function () use ($companyId, $serialNo, $reserved) {
            $submitted = trim($serialNo);
            $taken     = $this->lowercaseSet($reserved);

            if (!$this->takenRow($companyId, $submitted) && !in_array(strtolower($submitted), $taken, true)) {
                return null;
            }

            return $this->variant($companyId, $submitted, $taken);
        });
    }

    /**
     * Resolve several serial numbers at once.
     *
     * Only the submitted serials that are already taken produce an entry; free
     * serials produce none. The submitted list itself is often passed as
     * $reserved (see InventorySerialController@store): a serial's own entry in
     * $reserved never makes it taken, but a case-variant sibling in the same
     * batch does, and free serials are claimed so a later duplicate in the list
     * still resolves to a version.
     *
     * @param  string  $companyId
     * @param  array<int,string>  $serials
     * @param  array<int,string>  $reserved  values that must be treated as taken
     * @return array<int, array{submitted: string, assigned: string, version: int}>
     */
    public function resolveMany(string $companyId, array $serials, array $reserved = []): array
    {
        return $this->locked($companyId, function () use ($companyId, $serials, $reserved) {
            $reservedSet = $this->lowercaseSet($reserved);
            $claimed     = []; // keys claimed by this batch: kept serials and assigned variants
            $resolutions = [];

            foreach ($serials as $serialNo) {
                $submitted = trim((string) $serialNo);
                if ($submitted === '') {
                    continue;
                }

                $key = strtolower($submitted);

                // The serial's own exact submission doesn't make it
                // taken; only a row in inventory_serials, a
                // case-variant sibling or a different reserved value does.
                $others = $reservedSet;
                $self   = array_search($submitted, $reserved, true);
                if ($self !== false) {
                    unset($others[$self]);
                }

                if (!$this->takenRow($companyId, $submitted)
                    && !in_array($key, $others, true)
                    && !in_array($key, $claimed, true)
                ) {
                    // Claim it so a later duplicate in the list gets a version.
                    $claimed[] = $key;
                    continue;
                }

                $resolution   = $this->variant($companyId, $submitted, array_merge($others, $claimed));
                $claimed[]    = strtolower($resolution['assigned']);
                $resolutions[] = $resolution;
            }

            return $resolutions;
        });
    }

    /**
     * Run $callback under the per-company advisory lock so concurrent requests
     * can't pick the same version for the same family.
     */
    private function locked(string $companyId, callable $callback): mixed
    {
        return DB::transaction(function () use ($companyId, $callback) {
            DB::statement("SELECT pg_advisory_xact_lock(hashtext('serial-version:{$companyId}'))");

            return $callback();
        });
    }

    /** Does an inventory_serials row exist for this company with this serial (soft-deleted rows included)? */
    private function takenRow(string $companyId, string $serialNo): bool
    {
        return InventorySerial::withTrashed()
            ->where('companyId', $companyId)
            ->whereRaw('lower("serial_no") = lower(?)', [$serialNo])
            ->exists();
    }

    /**
     * Pick the smallest free versioned variant of an already-taken serial:
     * strip a trailing _vN to find the family root, then try {root}_vN from
     * N = (stripped version + 1), or 2 when the serial carries no version.
     *
     * @param  string  $companyId
     * @param  string  $submitted
     * @param  array<int,string>  $blocked  lowercase values that must not be picked
     * @return array{submitted: string, assigned: string, version: int}
     */
    private function variant(string $companyId, string $submitted, array $blocked): array
    {
        $root    = $submitted;
        $version = 2;

        if (preg_match('/_v(\d+)$/', $submitted, $matches)) {
            $root    = substr($submitted, 0, -strlen($matches[0]));
            $version = (int) $matches[1] + 1;
        }

        for ($attempt = 0; $attempt < self::MAX_ATTEMPTS; $attempt++) {
            $candidate = $root . '_v' . $version;

            if (!$this->takenRow($companyId, $candidate) && !in_array(strtolower($candidate), $blocked, true)) {
                return [
                    'submitted' => $submitted,
                    'assigned'  => $candidate,
                    'version'   => $version,
                ];
            }

            $version++;
        }

        throw ValidationException::withMessages([
            'serial_no' => "Unable to find an available version for serial {$submitted}.",
        ]);
    }

    /** @param  array<int,string>  $values @return array<int,string> */
    private function lowercaseSet(array $values): array
    {
        return array_values(array_map(
            fn ($value) => strtolower((string) $value),
            $values
        ));
    }
}
