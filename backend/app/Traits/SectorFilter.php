<?php

namespace App\Traits;

use App\Models\User;
use App\Models\UserDataAccess;
use App\Models\UserManagesSectors;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\Schema;

/**
 * Stage A sector access: clamp queries to UserManagesSectors for non-admin users.
 * Admin / Super Admin bypass (same as getSectorFilterList).
 */
trait SectorFilter
{
    /**
     * Managed sector IDs for the authenticated user.
     *
     * @return array<int>|null null = unrestricted (admin / superadmin)
     */
    protected function resolveManagedSectorIds(?User $user = null): ?array
    {
        $user = $user ?? auth()->user();

        if (! $user) {
            return [];
        }

        if ($this->isSectorAccessBypass($user)) {
            return null;
        }

        $managed = UserManagesSectors::query()
            ->where('userId', $user->id)
            ->pluck('sectorId')
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();

        $rowScoped = $this->resolveRowAccessSectorIds($user);

        if ($rowScoped !== null && count($rowScoped) > 0) {
            $managed = array_values(array_intersect($managed, $rowScoped));
        }

        return $managed;
    }

    protected function isSectorAccessBypass(?User $user = null): bool
    {
        $user = $user ?? auth()->user();

        if (! $user) {
            return false;
        }

        return (bool) $user->isAdmin || (bool) $user->isSuperAdmin;
    }

    /**
     * Optional intersection with user_data_access sector rows when present.
     *
     * @return array<int>|null null = no row-ACL sector rows (ignore)
     */
    protected function resolveRowAccessSectorIds(User $user): ?array
    {
        if (! class_exists(UserDataAccess::class)) {
            return null;
        }

        try {
            if (! Schema::hasTable('user_data_access')) {
                return null;
            }
        } catch (\Throwable) {
            return null;
        }

        $ids = UserDataAccess::query()
            ->where('userId', $user->id)
            ->where('accessType', 'sector')
            ->where(function ($q) {
                $q->where('canView', true)->orWhere('canView', 1);
            })
            ->pluck('accessId')
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();

        return count($ids) > 0 ? $ids : null;
    }

    /**
     * Apply Stage A scope to a query builder (Eloquent or Query Builder).
     * Empty managed set → no rows (never fail open to all sectors).
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    protected function applyManagedSectorScope($query, string $column = 'sectorId')
    {
        $managed = $this->resolveManagedSectorIds();

        if ($managed === null) {
            return $query;
        }

        if (count($managed) === 0) {
            return $query->whereRaw('1 = 0');
        }

        return $query->whereIn($column, $managed);
    }

    /**
     * Resolve effective sector filter from request + Stage A.
     * - Admin: request sectorId / sectorIds as-is (null = all)
     * - Non-admin with sectorId not in managed set: empty list (no rows)
     * - Non-admin without sectorId: managed set
     *
     * @return array<int>|null null = unrestricted; [] = deny all; otherwise allowed IDs
     */
    protected function resolveEffectiveSectorIdsFromRequest(
        $request,
        string $singleKey = 'sectorId',
        string $multiKey = 'sectorIds'
    ): ?array {
        $managed = $this->resolveManagedSectorIds();

        $requested = [];
        if ($request->filled($singleKey)) {
            $requested[] = (int) $request->input($singleKey);
        }
        if ($request->filled($multiKey)) {
            $raw = $request->input($multiKey);
            if (is_string($raw)) {
                $raw = array_filter(array_map('trim', explode(',', $raw)));
            }
            foreach ((array) $raw as $id) {
                $requested[] = (int) $id;
            }
        }
        $requested = array_values(array_unique(array_filter($requested, fn ($id) => $id > 0)));

        if ($managed === null) {
            return count($requested) > 0 ? $requested : null;
        }

        if (count($managed) === 0) {
            return [];
        }

        if (count($requested) === 0) {
            return $managed;
        }

        $allowed = array_values(array_intersect($requested, $managed));

        // Foreign sector requested → deny (empty), never expand to all managed
        return $allowed;
    }

    /**
     * Apply effective sector IDs (from resolveEffectiveSectorIdsFromRequest) to a query.
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @param  array<int>|null  $sectorIds
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    protected function applyEffectiveSectorIds($query, ?array $sectorIds, string $column = 'sectorId')
    {
        if ($sectorIds === null) {
            return $query;
        }

        if (count($sectorIds) === 0) {
            return $query->whereRaw('1 = 0');
        }

        if (count($sectorIds) === 1) {
            return $query->where($column, $sectorIds[0]);
        }

        return $query->whereIn($column, $sectorIds);
    }

    /**
     * Legacy: clamp to all managed sectors (admin bypass).
     * Empty managed set → no rows.
     */
    protected function applySectorFilter($query, $colName = 'sectorId')
    {
        return $this->applyManagedSectorScope($query, $colName);
    }

    private function adminFilter($userid): bool
    {
        $user = User::find($userid);

        if (! $user) {
            return false;
        }

        return (bool) $user->isAdmin || (bool) $user->isSuperAdmin;
    }

    /**
     * Clamp to a specific sectorId; deny (empty result) if not managed.
     * Previously failed open when sector was not in the user's set.
     */
    protected function additionalSectorFilter($query, $sectorId)
    {
        $sectorId = (int) $sectorId;
        $managed = $this->resolveManagedSectorIds();

        if ($managed === null) {
            return $query->where('sectorId', $sectorId);
        }

        if ($sectorId <= 0 || ! in_array($sectorId, $managed, true)) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where('sectorId', $sectorId);
    }

    /**
     * Empty filter: row is visible if ANY listed column is in the managed set (OR).
     * Used for transfers (fromSectorId / toSectorId) and receives (transferFrom / receiveStore).
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @param  array<int, string>  $columns
     * @param  array<int>|null  $sectorIds  null = resolve managed set (null managed = unrestricted)
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    protected function applyTouchingManagedSectors($query, array $columns, ?array $sectorIds = null)
    {
        $ids = $sectorIds ?? $this->resolveManagedSectorIds();

        if ($ids === null) {
            return $query;
        }

        $columns = array_values(array_filter($columns, fn ($column) => is_string($column) && $column !== ''));

        if (count($ids) === 0 || count($columns) === 0) {
            return $query->whereRaw('1 = 0');
        }

        return $query->where(function ($inner) use ($columns, $ids) {
            foreach ($columns as $index => $column) {
                if ($index === 0) {
                    $inner->whereIn($column, $ids);
                } else {
                    $inner->orWhereIn($column, $ids);
                }
            }
        });
    }

    /**
     * From/to request filters. Empty request ORs across both columns.
     * A clamped side rejects unmanaged IDs (empty result). An open side
     * accepts any ID but still ANDs applyTouchingManagedSectors so the list
     * never expands to company-wide.
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    protected function applyBidirectionalSectorFilters(
        $query,
        $request,
        string $fromKey,
        string $toKey,
        string $fromColumn,
        string $toColumn,
        bool $clampRequestedFrom = true,
        bool $clampRequestedTo = true
    ) {
        $managed = $this->resolveManagedSectorIds();
        $from = $request->filled($fromKey) ? (int) $request->input($fromKey) : null;
        $to = $request->filled($toKey) ? (int) $request->input($toKey) : null;

        if ($from !== null && $from <= 0) {
            $from = null;
        }
        if ($to !== null && $to <= 0) {
            $to = null;
        }

        if ($managed === null) {
            if ($from !== null) {
                $query->where($fromColumn, $from);
            }
            if ($to !== null) {
                $query->where($toColumn, $to);
            }

            return $query;
        }

        if (count($managed) === 0) {
            return $query->whereRaw('1 = 0');
        }

        if ($clampRequestedFrom && $from !== null && ! in_array($from, $managed, true)) {
            return $query->whereRaw('1 = 0');
        }
        if ($clampRequestedTo && $to !== null && ! in_array($to, $managed, true)) {
            return $query->whereRaw('1 = 0');
        }

        if ($from !== null) {
            $query->where($fromColumn, $from);
        }
        if ($to !== null) {
            $query->where($toColumn, $to);
        }

        $this->applyTouchingManagedSectors($query, [$fromColumn, $toColumn], $managed);

        return $query;
    }

    /**
     * Clamp rows whose related quarantine entry origin or destination is in the
     * given (or managed) sector set.
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @param  array<int>|null  $sectorIds
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    protected function applyRelatedQuarantineTouchScope($query, string $relation, ?array $sectorIds = null)
    {
        $ids = $sectorIds ?? $this->resolveManagedSectorIds();

        if ($ids === null) {
            return $query;
        }

        if (count($ids) === 0) {
            return $query->whereRaw('1 = 0');
        }

        return $query->whereHas($relation, function ($inner) use ($ids) {
            $inner->where(function ($touch) use ($ids) {
                $touch->whereIn('sectorId', $ids)
                    ->orWhereIn('quarantineSectorId', $ids);
            });
        });
    }

    /**
     * 403 when a non-admin targets a sector outside UserManagesSectors.
     */
    protected function assertManagedSector($sectorId): void
    {
        $managed = $this->resolveManagedSectorIds();

        if ($managed === null) {
            return;
        }

        $id = (int) $sectorId;
        if ($id <= 0 || ! in_array($id, $managed, true)) {
            $this->denySectorAccess();
        }
    }

    /**
     * 403 unless at least one of the document's sector IDs is managed.
     *
     * @param  array<int|string|null>  $sectorIds
     */
    protected function assertDocumentTouchesManagedSectors(array $sectorIds): void
    {
        $managed = $this->resolveManagedSectorIds();

        if ($managed === null) {
            return;
        }

        if (count($managed) === 0) {
            $this->denySectorAccess();
        }

        $ids = array_values(array_unique(array_filter(
            array_map(static fn ($id) => (int) $id, $sectorIds),
            static fn ($id) => $id > 0
        )));

        if (count(array_intersect($ids, $managed)) === 0) {
            $this->denySectorAccess();
        }
    }

    /**
     * Merge Stage A into service filter arrays as sectorIds (including []).
     */
    protected function mergeEffectiveSectorIdsIntoFilters(
        array $filters,
        $request,
        string $singleKey = 'sectorId',
        string $multiKey = 'sectorIds'
    ): array {
        $effective = $this->resolveEffectiveSectorIdsFromRequest($request, $singleKey, $multiKey);

        if ($effective === null) {
            return $filters;
        }

        unset($filters[$singleKey]);
        $filters[$multiKey] = $effective;

        return $filters;
    }

    /**
     * Apply sectorId / sectorIds from a filters array onto a query.
     *
     * @param  \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder  $query
     * @return \Illuminate\Database\Eloquent\Builder|\Illuminate\Database\Query\Builder
     */
    protected function applySectorIdsFromFilters($query, array $filters, string $column = 'sectorId')
    {
        if (array_key_exists('sectorIds', $filters) && is_array($filters['sectorIds'])) {
            return $this->applyEffectiveSectorIds($query, $filters['sectorIds'], $column);
        }

        if (! empty($filters['sectorId'])) {
            return $this->applyEffectiveSectorIds($query, [(int) $filters['sectorId']], $column);
        }

        return $query;
    }

    protected function denySectorAccess(): never
    {
        throw new HttpResponseException(response()->json([
            'success' => false,
            'message' => 'You do not have access to this sector.',
        ], 403));
    }
}
