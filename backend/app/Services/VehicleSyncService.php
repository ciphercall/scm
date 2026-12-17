<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Sector;
use App\Models\User;
use App\Models\UserManagesSectors;
use App\Models\Vehicle;
use App\Services\Integration\TransportVehicleClient;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class VehicleSyncService
{
    public function __construct(
        private readonly TransportVehicleClient $client
    ) {
    }

    /**
     * Mirror SCM vehicles from the transport active list.
     *
     * @return array{created:int,updated:int,deactivated:int,total:int,companyId:int,skipped:bool,message:string}
     */
    public function syncFromTransport(?int $companyId, ?User $user): array
    {
        $companyId = $this->resolveCompanyId($companyId, $user);

        try {
            $rows = $this->client->getActiveList();
        } catch (\Throwable $e) {
            Log::warning('Transport vehicle sync failed, no changes made', [
                'error' => $e->getMessage(),
                'companyId' => $companyId,
            ]);

            return $this->skippedResult(
                $companyId,
                'Transport API unreachable (' . $e->getMessage() . '). Sync skipped; existing local vehicle data retained.'
            );
        }

        if ($rows === []) {
            Log::warning('Transport vehicle sync skipped because the active list was empty', [
                'companyId' => $companyId,
            ]);

            return $this->skippedResult(
                $companyId,
                'Transport active list returned no vehicles. Sync skipped; existing local vehicle data retained.'
            );
        }

        $created = 0;
        $updated = 0;
        $deactivated = 0;
        $seenIds = [];

        DB::transaction(function () use ($rows, $companyId, &$created, &$updated, &$deactivated, &$seenIds) {
            foreach ($rows as $row) {
                if (! is_array($row)) {
                    continue;
                }

                $externalId = (int) ($row['id'] ?? 0);
                if ($externalId <= 0) {
                    continue;
                }

                $seenIds[] = $externalId;

                $tVehicleNo = trim((string) ($row['tVehicleNo'] ?? ''));
                $numberPlate = trim((string) ($row['numberPlate'] ?? ''));

                $vehicleNo = $tVehicleNo !== ''
                    ? $tVehicleNo
                    : ($numberPlate !== '' ? $numberPlate : 'TRANSPORT-' . $externalId);
                $registrationNo = $numberPlate !== ''
                    ? $numberPlate
                    : ($tVehicleNo !== '' ? $tVehicleNo : null);

                /** @var Vehicle|null $vehicle */
                $vehicle = Vehicle::withTrashed()
                    ->where('companyId', $companyId)
                    ->where('externalTransportId', $externalId)
                    ->first();

                if (! $vehicle) {
                    $vehicle = $this->findByNames($companyId, $tVehicleNo, $numberPlate);
                }

                if ($vehicle) {
                    $restored = $vehicle->trashed();
                    if ($restored) {
                        $vehicle->restore();
                    }

                    $payload = [
                        'externalTransportId' => $externalId,
                        'status' => 'active',
                    ];

                    $hasUpstreamName = $tVehicleNo !== '' || $numberPlate !== '';

                    if ($hasUpstreamName && $this->vehicleNoIsAvailable($companyId, $vehicleNo, (int) $vehicle->id)) {
                        $payload['vehicleNo'] = $vehicleNo;
                    } elseif ($hasUpstreamName) {
                        Log::warning('Vehicle sync kept the existing vehicle number because the transport number is already taken', [
                            'companyId' => $companyId,
                            'externalTransportId' => $externalId,
                            'vehicleNo' => $vehicleNo,
                            'vehicleId' => $vehicle->id,
                        ]);
                    }

                    if ($registrationNo !== null) {
                        $payload['registrationNo'] = $registrationNo;
                    }

                    $vehicle->fill($payload);

                    $changed = $vehicle->isDirty();
                    if ($changed) {
                        $vehicle->save();
                    }

                    if ($restored || $changed) {
                        $updated++;
                    }
                } else {
                    $resolvedVehicleNo = $this->vehicleNoIsAvailable($companyId, $vehicleNo)
                        ? $vehicleNo
                        : 'TRANSPORT-' . $externalId;

                    if (! $this->vehicleNoIsAvailable($companyId, $resolvedVehicleNo)) {
                        $resolvedVehicleNo = 'TRANSPORT-' . $externalId . '-' . substr(sha1($vehicleNo), 0, 6);
                    }

                    Vehicle::query()->create([
                        'companyId' => $companyId,
                        'externalTransportId' => $externalId,
                        'vehicleNo' => $resolvedVehicleNo,
                        'registrationNo' => $registrationNo,
                        'status' => 'active',
                    ]);
                    $created++;
                }
            }

            $seenIds = array_values(array_unique($seenIds));

            // Anything previously synced from transport that is no longer in the
            // active list goes inactive. Manual vehicles (no external id) are
            // never touched. An empty seen set means no usable upstream rows, so
            // the sweep is skipped rather than wiping the company's mirror.
            if ($seenIds !== []) {
                $deactivated = (int) Vehicle::query()
                    ->where('companyId', $companyId)
                    ->whereNotNull('externalTransportId')
                    ->where('status', '!=', 'inactive')
                    ->whereNotIn('externalTransportId', $seenIds)
                    ->update(['status' => 'inactive']);
            }
        });

        $total = count($seenIds);

        if ($total === 0) {
            Log::warning('Transport vehicle sync skipped because the active list had no usable rows', [
                'companyId' => $companyId,
            ]);

            return $this->skippedResult(
                $companyId,
                'Transport active list contained no usable vehicles. Sync skipped; existing local vehicle data retained.'
            );
        }

        return [
            'created' => $created,
            'updated' => $updated,
            'deactivated' => $deactivated,
            'total' => $total,
            'companyId' => $companyId,
            'skipped' => false,
            'message' => "Vehicle sync complete. Total from transport: {$total}; created: {$created}; updated: {$updated}; deactivated: {$deactivated}.",
        ];
    }

    /**
     * Companies the user may sync vehicles for (super admins: every live company).
     *
     * @return int[]
     */
    public function accessibleCompanyIds(?User $user): array
    {
        if ($user === null) {
            $singleCompanyId = $this->singleCompanyId();

            return $singleCompanyId === null ? [] : [$singleCompanyId];
        }

        if ($this->isSuperAdmin($user)) {
            return Company::query()
                ->orderBy('id')
                ->pluck('id')
                ->map(fn ($id) => (int) $id)
                ->values()
                ->all();
        }

        $ids = $this->userCompanyIds($user);

        if ($ids === []) {
            $singleCompanyId = $this->singleCompanyId();

            return $singleCompanyId === null ? [] : [$singleCompanyId];
        }

        return $ids;
    }

    /**
     * Whether the user may read/sync the given company's vehicles.
     */
    public function canUseCompany(User $user, int $companyId): bool
    {
        if ($companyId <= 0 || Company::query()->find($companyId) === null) {
            return false;
        }

        if ($this->isSuperAdmin($user)) {
            return true;
        }

        return in_array($companyId, $this->accessibleCompanyIds($user), true);
    }

    /**
     * Companies offered for the vehicle-sync company picker.
     */
    public function syncableCompanies(?User $user): Collection
    {
        $ids = $this->accessibleCompanyIds($user);

        if ($ids === []) {
            return new Collection();
        }

        return Company::query()
            ->whereIn('id', $ids)
            ->orderBy('nameEn')
            ->get(['id', 'nameEn', 'nameBn', 'status']);
    }

    /**
     * Remember the company the user picked for vehicle sync.
     */
    public function setDefaultCompany(User $user, int $companyId): void
    {
        if (Company::query()->find($companyId) === null) {
            throw ValidationException::withMessages([
                'companyId' => ['The selected company is invalid.'],
            ]);
        }

        if (! $this->canUseCompany($user, $companyId)) {
            throw ValidationException::withMessages([
                'companyId' => ['You do not have access to the requested company.'],
            ]);
        }

        $user->forceFill(['defaultCompanyId' => $companyId])->save();
    }

    /**
     * First non-null wins: explicit id, remembered default, user company,
     * managed sector company, then the single company when the table has one row.
     */
    private function resolveCompanyId(?int $companyId, ?User $user): int
    {
        if ($companyId !== null && $companyId > 0) {
            if ($user === null) {
                // Server-side automation (scheduled sync): an explicit company id
                // is trusted without a permission check.
                return $companyId;
            }

            if ($this->canUseCompany($user, $companyId)) {
                return $companyId;
            }

            throw ValidationException::withMessages([
                'companyId' => ['You do not have access to the requested company.'],
            ]);
        }

        $sectorIds = [];
        $sectorCompanyIds = [];
        $defaultCompanyId = $user?->defaultCompanyId;

        if ($user !== null) {
            $sectorIds = $this->managedSectorIds($user);
            $sectorCompanyIds = $this->sectorCompanyIds($sectorIds);

            if (
                is_numeric($defaultCompanyId)
                && (int) $defaultCompanyId > 0
                && $this->canUseCompany($user, (int) $defaultCompanyId)
            ) {
                return (int) $defaultCompanyId;
            }

            $userCompanyId = $user->getAttributes()['companyId'] ?? null;
            if (is_numeric($userCompanyId) && (int) $userCompanyId > 0) {
                return (int) $userCompanyId;
            }

            if (count($sectorCompanyIds) === 1) {
                return (int) $sectorCompanyIds[0];
            }
        }

        $singleCompanyId = $this->singleCompanyId();
        if ($singleCompanyId !== null) {
            return $singleCompanyId;
        }

        Log::warning('Vehicle sync company resolution failed', [
            'userId' => $user?->id,
            'isSuperAdmin' => $user !== null && $this->isSuperAdmin($user),
            'isAdmin' => $user !== null && (bool) ($user->isAdmin ?? false),
            'sectorIds' => $sectorIds,
            'sectorCompanyIds' => $sectorCompanyIds,
            'companyCount' => Company::query()->count(),
            'defaultCompanyId' => is_numeric($defaultCompanyId) ? (int) $defaultCompanyId : null,
        ]);

        throw ValidationException::withMessages([
            'companyId' => ['Unable to resolve a company for vehicle sync.'],
        ]);
    }

    /**
     * Sector ids the user explicitly manages.
     *
     * @return int[]
     */
    private function managedSectorIds(User $user): array
    {
        return UserManagesSectors::query()
            ->where('userId', $user->id)
            ->pluck('sectorId')
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Distinct non-null company ids of the given sectors.
     *
     * @param  int[]  $sectorIds
     * @return int[]
     */
    private function sectorCompanyIds(array $sectorIds): array
    {
        if ($sectorIds === []) {
            return [];
        }

        return Sector::query()
            ->whereIn('id', $sectorIds)
            ->whereNotNull('companyId')
            ->pluck('companyId')
            ->map(fn ($id) => (int) $id)
            ->filter(fn ($id) => $id > 0)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * Companies the authenticated user belongs to through any supported link.
     *
     * @return int[]
     */
    private function userCompanyIds(User $user): array
    {
        $ids = $this->sectorCompanyIds($this->managedSectorIds($user));

        $userCompanyId = $user->getAttributes()['companyId'] ?? null;
        if (is_numeric($userCompanyId) && (int) $userCompanyId > 0) {
            array_unshift($ids, (int) $userCompanyId);
        }

        return array_values(array_unique($ids));
    }

    private function singleCompanyId(): ?int
    {
        if (Company::query()->count() !== 1) {
            return null;
        }

        $companyId = Company::query()->value('id');

        return $companyId === null ? null : (int) $companyId;
    }

    private function isSuperAdmin(User $user): bool
    {
        return (bool) ($user->isSuperAdmin ?? false);
    }

    private function skippedResult(int $companyId, string $message): array
    {
        return [
            'created' => 0,
            'updated' => 0,
            'deactivated' => 0,
            'total' => (int) Vehicle::query()
                ->where('companyId', $companyId)
                ->whereNotNull('externalTransportId')
                ->count(),
            'companyId' => $companyId,
            'skipped' => true,
            'message' => $message,
        ];
    }

    private function vehicleNoIsAvailable(int $companyId, string $vehicleNo, ?int $ignoreVehicleId = null): bool
    {
        return ! Vehicle::withTrashed()
            ->where('companyId', $companyId)
            ->where('vehicleNo', $vehicleNo)
            ->when($ignoreVehicleId !== null, fn ($query) => $query->where('id', '!=', $ignoreVehicleId))
            ->exists();
    }

    /**
     * Manual rows adopted into the transport mirror: same company, matched by
     * plate or vehicle number (mirrors TransportVehicleEnsureService). Only
     * unlinked rows are eligible so an existing transport mirror is never
     * re-pointed to a different external id.
     */
    private function findByNames(int $companyId, string $tVehicleNo, string $numberPlate): ?Vehicle
    {
        $candidates = array_values(array_unique(array_filter(
            [$numberPlate, $tVehicleNo],
            fn ($value) => $value !== ''
        )));

        if ($candidates === []) {
            return null;
        }

        return Vehicle::query()
            ->where('companyId', $companyId)
            ->whereNull('externalTransportId')
            ->where(function ($query) use ($candidates) {
                $query->whereIn('registrationNo', $candidates)
                    ->orWhereIn('vehicleNo', $candidates);
            })
            ->orderBy('id')
            ->first();
    }
}
