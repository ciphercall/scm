<?php

namespace App\Services;

use App\Models\ApprovalCapability;
use App\Models\Company;
use App\Models\Role;
use App\Models\RoleApprovalCapability;
use App\Models\User;
use App\Models\UserApprovalCapability;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class ApprovalCapabilityService
{
    public const VENDOR_PAYMENT_APPROVAL_LIMIT = 'vendor_payment.approval_limit';

    public function getCatalog(): Collection
    {
        return ApprovalCapability::query()
            ->orderBy('label')
            ->get();
    }

    public function syncRoleAssignments(Role $role, array $assignments): void
    {
        $normalized = $this->normalizeAssignments($assignments);

        RoleApprovalCapability::query()
            ->where('roleId', $role->id)
            ->delete();

        if ($normalized === []) {
            return;
        }

        $now = now();

        RoleApprovalCapability::query()->insert(array_map(function (array $assignment) use ($role, $now) {
            return [
                'roleId' => $role->id,
                'approvalCapabilityId' => $assignment['approvalCapabilityId'],
                'companyId' => $assignment['companyId'],
                'value' => $assignment['value'],
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }, $normalized));
    }

    public function syncUserAssignments(User $user, array $assignments): void
    {
        $normalized = $this->normalizeAssignments($assignments);

        UserApprovalCapability::query()
            ->where('userId', $user->id)
            ->delete();

        if ($normalized === []) {
            return;
        }

        $now = now();

        UserApprovalCapability::query()->insert(array_map(function (array $assignment) use ($user, $now) {
            return [
                'userId' => $user->id,
                'approvalCapabilityId' => $assignment['approvalCapabilityId'],
                'companyId' => $assignment['companyId'],
                'value' => $assignment['value'],
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }, $normalized));
    }

    public function getRoleAssignments(Role $role): Collection
    {
        return $role->approvalCapabilityAssignments()
            ->with(['approvalCapability', 'company'])
            ->get();
    }

    public function getUserAssignments(User $user): Collection
    {
        return $user->approvalCapabilityAssignments()
            ->with(['approvalCapability', 'company'])
            ->get();
    }

    public function getEffectiveAssignments(User $user): Collection
    {
        if ((bool) ($user->isSuperAdmin ?? false)) {
            return collect();
        }

        $permissionNames = collect($user->rolePermissionNames());

        $userAssignments = $this->getUserAssignments($user)
            ->map(fn (UserApprovalCapability $assignment) => [
                'approvalCapabilityId' => $assignment->approvalCapabilityId,
                'companyId' => $assignment->companyId,
                'companyName' => $assignment->company?->nameEn,
                'value' => $assignment->value,
                'sourceType' => 'user',
                'definition' => $assignment->approvalCapability,
            ]);

        $roleAssignments = $user->roles2()
            ->with('approvalCapabilityAssignments.approvalCapability', 'approvalCapabilityAssignments.company')
            ->get()
            ->flatMap(function (Role $role) {
                return $role->approvalCapabilityAssignments->map(fn (RoleApprovalCapability $assignment) => [
                    'approvalCapabilityId' => $assignment->approvalCapabilityId,
                    'companyId' => $assignment->companyId,
                    'companyName' => $assignment->company?->nameEn,
                    'value' => $assignment->value,
                    'sourceType' => 'role',
                    'definition' => $assignment->approvalCapability,
                ]);
            });

        return $userAssignments
            ->concat($roleAssignments)
            ->filter(function (array $assignment) use ($permissionNames) {
                $definition = $assignment['definition'];

                return $definition
                    && (bool) $definition->isActive
                    && $permissionNames->contains($definition->parentPermission);
            })
            ->groupBy(function (array $assignment) {
                return implode('|', [
                    $assignment['approvalCapabilityId'],
                    $assignment['companyId'] ?? 'global',
                    $assignment['sourceType'],
                ]);
            })
            ->map(function (Collection $bucket) {
                $first = $bucket->first();
                $definition = $first['definition'];
                $value = $this->aggregateBucketValue($definition, $bucket->pluck('value'));

                return [
                    'approvalCapabilityId' => $definition->id,
                    'key' => $definition->key,
                    'label' => $definition->label,
                    'description' => $definition->description,
                    'parentPermission' => $definition->parentPermission,
                    'valueType' => $definition->valueType,
                    'aggregationStrategy' => $definition->aggregationStrategy,
                    'scopeType' => $definition->scopeType,
                    'options' => $definition->options ?? [],
                    'companyId' => $first['companyId'],
                    'companyName' => $first['companyName'],
                    'sourceType' => $first['sourceType'],
                    'value' => $this->formatValueForOutput($definition, $value),
                ];
            })
            ->values();
    }

    public function resolveUserCapability(User $user, string $capabilityKey, ?int $companyId = null): ?array
    {
        if ((bool) ($user->isSuperAdmin ?? false)) {
            return [
                'key' => $capabilityKey,
                'isBypassed' => true,
            ];
        }

        $effectiveAssignments = $this->getEffectiveAssignments($user)
            ->where('key', $capabilityKey)
            ->values();

        $preferences = [
            ['sourceType' => 'user', 'companyId' => $companyId],
            ['sourceType' => 'role', 'companyId' => $companyId],
            ['sourceType' => 'user', 'companyId' => null],
            ['sourceType' => 'role', 'companyId' => null],
        ];

        foreach ($preferences as $preference) {
            $match = $effectiveAssignments->first(function (array $assignment) use ($preference) {
                if ($assignment['sourceType'] !== $preference['sourceType']) {
                    return false;
                }

                if ($preference['companyId'] === null) {
                    return $assignment['companyId'] === null;
                }

                return (int) $assignment['companyId'] === (int) $preference['companyId'];
            });

            if ($match) {
                return $match;
            }
        }

        return null;
    }

    private function normalizeAssignments(array $assignments): array
    {
        if ($assignments === []) {
            return [];
        }

        $capabilityIds = collect($assignments)
            ->pluck('approvalCapabilityId')
            ->filter(fn ($value) => $value !== null && $value !== '')
            ->map(fn ($value) => (int) $value)
            ->unique()
            ->values();

        $definitions = ApprovalCapability::query()
            ->whereIn('id', $capabilityIds)
            ->get()
            ->keyBy('id');

        $companyIds = collect($assignments)
            ->pluck('companyId')
            ->filter(fn ($value) => $value !== null && $value !== '')
            ->map(fn ($value) => (int) $value)
            ->unique()
            ->values();

        $validCompanyIds = Company::query()
            ->whereIn('id', $companyIds)
            ->pluck('id')
            ->map(fn ($value) => (int) $value)
            ->all();

        $rows = [];

        foreach ($assignments as $index => $assignment) {
            $capabilityId = isset($assignment['approvalCapabilityId']) ? (int) $assignment['approvalCapabilityId'] : 0;
            $definition = $definitions->get($capabilityId);

            if (!$definition) {
                throw ValidationException::withMessages([
                    "approvalCapabilities.$index.approvalCapabilityId" => ['Select a valid approval capability.'],
                ]);
            }

            if (!(bool) $definition->isActive) {
                throw ValidationException::withMessages([
                    "approvalCapabilities.$index.approvalCapabilityId" => ['The selected approval capability is inactive.'],
                ]);
            }

            $companyId = null;
            if (array_key_exists('companyId', $assignment) && $assignment['companyId'] !== null && $assignment['companyId'] !== '') {
                $companyId = (int) $assignment['companyId'];

                if (!in_array($companyId, $validCompanyIds, true)) {
                    throw ValidationException::withMessages([
                        "approvalCapabilities.$index.companyId" => ['Select a valid company scope.'],
                    ]);
                }
            }

            $value = $this->normalizeValue($definition, $assignment['value'] ?? null, $index);
            $rows[$capabilityId . '|' . ($companyId ?? 'global')] = [
                'approvalCapabilityId' => $capabilityId,
                'companyId' => $companyId,
                'value' => $value,
            ];
        }

        return array_values($rows);
    }

    private function normalizeValue(ApprovalCapability $definition, mixed $rawValue, int $index): string
    {
        $options = $definition->options ?? [];

        return match ($definition->valueType) {
            'decimal' => $this->normalizeDecimalValue($rawValue, $options, $index),
            'integer' => $this->normalizeIntegerValue($rawValue, $options, $index),
            default => $this->normalizeStringValue($rawValue, $index),
        };
    }

    private function normalizeDecimalValue(mixed $rawValue, array $options, int $index): string
    {
        if (!is_numeric($rawValue)) {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => ['Enter a numeric value for this approval capability.'],
            ]);
        }

        $value = round((float) $rawValue, 2);
        $min = array_key_exists('min', $options) ? (float) $options['min'] : null;
        $max = array_key_exists('max', $options) ? (float) $options['max'] : null;

        if ($min !== null && $value < $min) {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => [sprintf('The value must be at least %.2f.', $min)],
            ]);
        }

        if ($max !== null && $value > $max) {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => [sprintf('The value may not exceed %.2f.', $max)],
            ]);
        }

        return number_format($value, 2, '.', '');
    }

    private function normalizeIntegerValue(mixed $rawValue, array $options, int $index): string
    {
        if (filter_var($rawValue, FILTER_VALIDATE_INT) === false) {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => ['Enter a whole number for this approval capability.'],
            ]);
        }

        $value = (int) $rawValue;
        $min = array_key_exists('min', $options) ? (int) $options['min'] : null;
        $max = array_key_exists('max', $options) ? (int) $options['max'] : null;

        if ($min !== null && $value < $min) {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => [sprintf('The value must be at least %d.', $min)],
            ]);
        }

        if ($max !== null && $value > $max) {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => [sprintf('The value may not exceed %d.', $max)],
            ]);
        }

        return (string) $value;
    }

    private function normalizeStringValue(mixed $rawValue, int $index): string
    {
        $value = trim((string) $rawValue);

        if ($value === '') {
            throw ValidationException::withMessages([
                "approvalCapabilities.$index.value" => ['Enter a value for this approval capability.'],
            ]);
        }

        return $value;
    }

    private function aggregateBucketValue(ApprovalCapability $definition, Collection $values): string
    {
        $strategy = $definition->aggregationStrategy ?: 'first';

        return match ($definition->valueType) {
            'decimal' => $this->aggregateDecimalValues($values, $strategy),
            'integer' => $this->aggregateIntegerValues($values, $strategy),
            default => (string) $values->filter(fn ($value) => $value !== null && $value !== '')->first(),
        };
    }

    private function aggregateDecimalValues(Collection $values, string $strategy): string
    {
        $numbers = $values
            ->map(fn ($value) => round((float) $value, 2))
            ->values();

        $resolved = match ($strategy) {
            'min' => $numbers->min(),
            'max' => $numbers->max(),
            default => $numbers->first(),
        };

        return number_format((float) $resolved, 2, '.', '');
    }

    private function aggregateIntegerValues(Collection $values, string $strategy): string
    {
        $numbers = $values
            ->map(fn ($value) => (int) $value)
            ->values();

        $resolved = match ($strategy) {
            'min' => $numbers->min(),
            'max' => $numbers->max(),
            default => $numbers->first(),
        };

        return (string) $resolved;
    }

    private function formatValueForOutput(ApprovalCapability $definition, string $value): float|int|string
    {
        return match ($definition->valueType) {
            'decimal' => (float) $value,
            'integer' => (int) $value,
            default => $value,
        };
    }
}