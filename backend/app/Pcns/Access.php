<?php

namespace App\Pcns;

use App\Models\User;
use App\Services\DataAccessService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * SCM access rules for PCNS.
 *
 * - Active user: status=1, not banned (isBanned != '1'), not soft deleted.
 * - Permissions: custom RBAC tables (roles / permissions / user_has_roles /
 *   role_has_permissions). Super admins bypass everything; admins bypass every
 *   permission except `notification.manage` (rule editing stays explicit);
 *   everyone else is checked through User::hasRolePermission().
 * - Companies: super admins and admins see every active company; everyone
 *   else gets user_data_access (accessType=company, canView) + the companies
 *   of the sectors the user manages + users.defaultCompanyId.
 * - Records without a company use the reserved `default` ref, which is mapped
 *   in the hub catalog and added to super-admin company lists (the only users
 *   who may view company-less records) so the hub accepts the ref.
 */
final class Access
{
    public static function active($u): bool
    {
        return $u
            && (int) $u->status === 1
            && (int) ($u->isBanned ?? 0) !== 1
            && empty($u->deleted_at);
    }

    public static function isSuperAdmin($u): bool
    {
        return (int) ($u->isSuperAdmin ?? 0) === 1;
    }

    public static function isAdmin($u): bool
    {
        return (int) ($u->isAdmin ?? 0) === 1;
    }

    public static function allows($u, string $permission): bool
    {
        if (! self::active($u)) {
            return false;
        }
        if (
            self::isSuperAdmin($u)
            || (self::isAdmin($u) && $permission !== 'notification.manage')
        ) {
            return true;
        }
        if ($permission === '') {
            return false;
        }

        return $u->hasRolePermission($permission);
    }

    /**
     * The companies a user may see, mirroring App\Services\DataAccessService.
     * Super admins and admins see every active company; other users get the
     * data-access + managed-sector + default-company scope. Super admins also
     * receive the reserved `default` ref so company-less records resolve.
     *
     * @return Collection<int, object{id:int|string,name:string}>
     */
    public static function companies($u): Collection
    {
        $q = DB::table('companies as c')
            ->whereNull('c.deleted_at')
            ->select('c.id', 'c.nameEn as name');

        if (! self::isSuperAdmin($u) && ! self::isAdmin($u)) {
            $ids = self::companyIds($u);
            if ($ids === []) {
                return collect();
            }
            $q->whereIn('c.id', $ids);
        }

        $companies = $q->orderBy('c.id')->get();
        if (self::isSuperAdmin($u)) {
            $companies->push((object) ['id' => 'default', 'name' => 'Default']);
        }

        return $companies;
    }

    /** @return array<int, int> */
    public static function companyIds($u): array
    {
        $ids = array_map(
            'intval',
            (new DataAccessService())->getUserAccessibleIds((int) $u->id, 'company')
        );
        $ids = array_merge($ids, DB::table('user_manages_sectors as us')
            ->join('sectors as s', 's.id', '=', 'us.sectorId')
            ->whereNull('s.deleted_at')
            ->whereNotNull('s.companyId')
            ->where('us.userId', $u->id)
            ->pluck('s.companyId')
            ->map(fn ($id) => (int) $id)
            ->all());
        if (! empty($u->defaultCompanyId)) {
            $ids[] = (int) $u->defaultCompanyId;
        }

        return array_values(array_unique(array_filter($ids, fn ($id) => $id > 0)));
    }

    public static function inCompany($user, $companyId): bool
    {
        foreach (self::companies($user) as $company) {
            if ((int) $company->id === (int) $companyId) {
                return true;
            }
        }

        return false;
    }

    /**
     * Record visibility for a deep link: the event's notify permission plus
     * company scope. Records without a company are super-admin only.
     */
    public static function canView($user, string $routeKey, $record): bool
    {
        if (! self::active($user) || ! $record) {
            return false;
        }
        $permissions = Events::routePermissions($routeKey);
        if ($permissions !== []) {
            $ok = false;
            foreach ($permissions as $permission) {
                if (self::allows($user, $permission)) {
                    $ok = true;
                    break;
                }
            }
            if (! $ok) {
                return false;
            }
        }
        $companyId = $record->company_id ?? null;
        if (! $companyId) {
            return self::isSuperAdmin($user);
        }

        return self::inCompany($user, $companyId);
    }

    /**
     * Resolve the recipients of a rule for a record: role / user / requester /
     * approver targets, sector scoping, and a final canView filter.
     */
    public static function resolve($rule, string $eventKey, $record): Collection
    {
        $def = Events::get($eventKey);
        if (! $def) {
            return collect();
        }
        $targets = DB::table('pcns_rule_recipients')->where('rule_id', $rule->id)->get();
        $approverPermission = $def['approver_permission'] ?? null;
        $users = User::query()
            ->where('status', 1)
            ->whereNull('deleted_at')
            ->where(function ($q) use ($targets, $record, $approverPermission) {
                $q->whereIn('id', $targets->where('kind', 'user')->pluck('ref'));
                $q->orWhereIn(
                    'id',
                    DB::table('user_has_roles')
                        ->select('userId')
                        ->whereIn('roleId', $targets->where('kind', 'role')->pluck('ref')),
                );
                if ($targets->contains('kind', 'requester') && ($record->cr_by ?? null)) {
                    $q->orWhere('id', $record->cr_by);
                }
                if ($targets->contains('kind', 'approver')) {
                    $q->orWhere('isSuperAdmin', '1')->orWhere('isAdmin', '1');
                    if ($approverPermission) {
                        $q->orWhereIn(
                            'id',
                            DB::table('user_has_roles as ur')
                                ->join('role_has_permissions as rp', 'rp.roleId', '=', 'ur.roleId')
                                ->join('permissions as p', 'p.id', '=', 'rp.permissionId')
                                ->where('p.name', $approverPermission)
                                ->select('ur.userId'),
                        );
                    }
                }
            });
        if ($rule->sector_id && ! empty($record->company_id)) {
            $users->whereIn(
                'id',
                DB::table('user_manages_sectors as us')
                    ->join('sectors as s', 's.id', '=', 'us.sectorId')
                    ->where('s.companyId', $record->company_id)
                    ->where('s.id', $rule->sector_id)
                    ->whereNull('s.deleted_at')
                    ->select('us.userId'),
            );
        }

        return $users->get()
            ->filter(fn ($u) => self::active($u) && self::canView($u, $def['route_key'] ?? '', $record))
            ->values();
    }

    /** Pick lists for the rule editor (scoped to the manager's companies). */
    public static function lookupLists($u, array $companyIds): array
    {
        return [
            'roles' => DB::table('roles')->get(['id', 'roleName as name']),
            'users' => User::query()
                ->where('status', 1)
                ->whereNull('deleted_at')
                ->orderBy('id')
                ->get(['id', 'name']),
            'sectors' => DB::table('sectors')
                ->whereNull('deleted_at')
                ->when(! self::isSuperAdmin($u), fn ($q) => $q->whereIn('companyId', $companyIds ?: [0]))
                ->orderBy('id')
                ->get(['id', 'name', 'companyId']),
        ];
    }

    /** Hub catalog sync: every user with the active flag the hub enforces. */
    public static function catalogUsers(): array
    {
        return DB::table('users')
            ->orderBy('id')
            ->get(['id', 'name', 'status', 'isBanned', 'deleted_at'])
            ->map(fn ($u) => [
                'id' => (int) $u->id,
                'name' => mb_substr((string) ($u->name ?? ('User '.$u->id)), 0, 150),
                'active' => self::active($u),
            ])
            ->all();
    }

    /**
     * Hub catalog sync: local company ids map to hub global companies, plus
     * the reserved `default` ref used when a record has no companyId.
     */
    public static function catalogCompanies(): array
    {
        $companies = DB::table('companies')
            ->whereNull('deleted_at')
            ->orderBy('id')
            ->get(['id', 'nameEn'])
            ->map(fn ($c) => [
                'local_company_id' => (string) $c->id,
                'name' => mb_substr((string) ($c->nameEn ?? ('Company '.$c->id)), 0, 150),
            ])
            ->all();

        $companies[] = ['local_company_id' => 'default', 'name' => 'Default'];

        return $companies;
    }
}
