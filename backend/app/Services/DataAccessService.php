<?php

namespace App\Services;

use App\Models\UserDataAccess;
use Illuminate\Database\Eloquent\Builder;

class DataAccessService
{
    public function __construct()
    {
    }

    /**
     * @return array<int, int>
     */
    public function getUserAccessibleIds(int $userId, string $accessType): array
    {
        return UserDataAccess::query()
            ->where('userId', $userId)
            ->where('accessType', $accessType)
            ->where('canView', true)
            ->pluck('accessId')
            ->map(fn ($id) => (int) $id)
            ->all();
    }

    public function canUserAccess(int $userId, string $accessType, int $accessId, string $action): bool
    {
        $access = UserDataAccess::query()
            ->where('userId', $userId)
            ->where('accessType', $accessType)
            ->where('accessId', $accessId)
            ->first();

        if (!$access) {
            return false;
        }

        return match ($action) {
            'view' => (bool) $access->canView,
            'create' => (bool) $access->canCreate,
            'edit' => (bool) $access->canEdit,
            'delete' => (bool) $access->canDelete,
            'approve' => (bool) $access->canApprove,
            default => false,
        };
    }

    public function applyAccessFilter(Builder $query, int $userId, string $accessType): Builder
    {
        $accessIds = $this->getUserAccessibleIds($userId, $accessType);

        if ($accessIds === []) {
            return $query->whereRaw('1 = 0');
        }

        $column = match ($accessType) {
            'sector' => 'sectorId',
            'zone' => 'zoneId',
            'company' => 'companyId',
            'project' => 'projectId',
            default => null,
        };

        if (!$column) {
            return $query->whereRaw('1 = 0');
        }

        return $query->whereIn($column, $accessIds);
    }
}
