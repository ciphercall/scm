<?php

namespace App\Services\Integration;

use App\Models\StockCustodyAssignment;
use App\Models\Vehicle;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

class TransportVehicleEnsureService
{
    public function __construct(
        private readonly TransportVehicleClient $client
    ) {
    }

    /**
     * @param  array<string, mixed>  $transportVehicle
     * @return array{vehicle: Vehicle, hasOpenCustody: bool, custodyAssignments: Collection<int, StockCustodyAssignment>}
     */
    public function ensure(int $companyId, array $transportVehicle, ?int $sectorId = null): array
    {
        $externalId = (int) ($transportVehicle['id'] ?? 0);
        if ($externalId <= 0) {
            throw ValidationException::withMessages([
                'externalTransportId' => ['A valid transport vehicle id is required.'],
            ]);
        }

        $vehicleNo = trim((string) ($transportVehicle['tVehicleNo'] ?? $transportVehicle['numberPlate'] ?? ''));
        $plate = trim((string) ($transportVehicle['numberPlate'] ?? $transportVehicle['tVehicleNo'] ?? ''));

        if ($vehicleNo === '') {
            $vehicleNo = 'TRANSPORT-' . $externalId;
        }
        if ($plate === '') {
            $plate = $vehicleNo;
        }

        $vehicle = Vehicle::query()
            ->where('companyId', $companyId)
            ->where('externalTransportId', $externalId)
            ->first();

        if (!$vehicle) {
            $vehicle = Vehicle::query()
                ->where('companyId', $companyId)
                ->where(function ($query) use ($plate, $vehicleNo) {
                    $query->where('registrationNo', $plate)
                        ->orWhere('vehicleNo', $vehicleNo)
                        ->orWhere('vehicleNo', $plate)
                        ->orWhere('registrationNo', $vehicleNo);
                })
                ->first();
        }

        if ($vehicle) {
            // Never downgrade a real name to the generated "TRANSPORT-{id}"
            // fallback — an empty payload must not erase a good plate.
            $vehicle->fill([
                'externalTransportId' => $externalId,
                'vehicleNo' => $this->preferRealName($vehicle->vehicleNo, $vehicleNo),
                'registrationNo' => $this->preferRealName($vehicle->registrationNo, $plate),
                'status' => 'active',
                'sectorId' => $sectorId ?? $vehicle->sectorId,
            ]);
            $vehicle->save();
        } else {
            $vehicle = Vehicle::query()->create([
                'companyId' => $companyId,
                'externalTransportId' => $externalId,
                'vehicleNo' => $vehicleNo,
                'registrationNo' => $plate,
                'status' => 'active',
                'sectorId' => $sectorId,
            ]);
        }

        $assignments = $this->openCustodyAssignments($companyId, (int) $vehicle->id);

        return [
            'vehicle' => $vehicle->fresh(),
            'hasOpenCustody' => $assignments->isNotEmpty(),
            'custodyAssignments' => $assignments,
        ];
    }

    /**
     * Resolve transport vehicle payload by external id (from active list or provided body).
     *
     * @param  array<string, mixed>|null  $provided
     * @return array<string, mixed>
     */
    public function resolveTransportPayload(int $externalId, ?array $provided = null): array
    {
        if (is_array($provided) && (int) ($provided['id'] ?? 0) === $externalId) {
            if (trim((string) ($provided['tVehicleNo'] ?? $provided['numberPlate'] ?? '')) !== '') {
                return $provided;
            }

            // Provided payload matched the id but carries no vehicle number —
            // try the live list before falling back to the TRANSPORT-{id}
            // generated name.
            try {
                foreach ($this->client->getActiveList() as $row) {
                    if ((int) ($row['id'] ?? 0) === $externalId) {
                        return array_merge($provided, array_filter([
                            'tVehicleNo' => $row['tVehicleNo'] ?? null,
                            'numberPlate' => $row['numberPlate'] ?? null,
                            'purchaseDate' => $provided['purchaseDate'] ?? $row['purchaseDate'] ?? null,
                        ]));
                    }
                }
            } catch (\Throwable) {
                // Transport API unreachable — keep the provided payload; the
                // caller generates the TRANSPORT-{id} fallback as before.
            }

            return $provided;
        }

        foreach ($this->client->getActiveList() as $row) {
            if ((int) ($row['id'] ?? 0) === $externalId) {
                return $row;
            }
        }

        throw ValidationException::withMessages([
            'externalTransportId' => ['Transport vehicle was not found in the active list.'],
        ]);
    }

    /**
     * Keep the stored name when the incoming value is just the generated
     * "TRANSPORT-{id}" fallback and the stored one is a real name.
     */
    private function preferRealName(?string $existing, string $incoming): string
    {
        $existing = trim((string) $existing);
        $incomingIsFallback = preg_match('/^TRANSPORT-\d+$/i', trim($incoming)) === 1;
        $existingIsReal = $existing !== '' && preg_match('/^TRANSPORT-\d+$/i', $existing) !== 1;

        return $incomingIsFallback && $existingIsReal ? $existing : $incoming;
    }

    /**
     * All ids that may key vehicle custody for a given reference id.
     *
     * stock_custody_assignments.custodyHolderId historically stores either the
     * local vehicles.id (quarantine record-stock modal, vehicle-stock assign
     * page) or the external transport id (material issues — material_issues.
     * vehicleId is the transport-API id). Custody lookups must accept both.
     *
     * @return array<int, int>
     */
    public function custodyHolderIds(int $anyVehicleId, ?int $companyId = null): array
    {
        $ids = [$anyVehicleId];

        $vehicles = Vehicle::query()
            ->when($companyId, fn ($q) => $q->where('companyId', $companyId))
            ->where(function ($query) use ($anyVehicleId) {
                $query->where('id', $anyVehicleId)
                    ->orWhere('externalTransportId', $anyVehicleId);
            })
            ->get(['id', 'externalTransportId']);

        foreach ($vehicles as $vehicle) {
            $ids[] = (int) $vehicle->id;
            if ($vehicle->externalTransportId) {
                $ids[] = (int) $vehicle->externalTransportId;
            }
        }

        return array_values(array_unique(array_filter($ids, fn ($id) => (int) $id > 0)));
    }

    /**
     * Holder ids for a vehicle identified by its EXTERNAL transport id (the id
     * the transport API / vehicle dropdowns / material_issues.vehicleId use).
     *
     * custodyHolderIds() matches `id = X OR externalTransportId = X`, which is
     * ambiguous when the number is an external id: it also pulls in whichever
     * OTHER vehicle happens to have local id = X (and that vehicle's external
     * id), so one vehicle's custody balance ends up including a different
     * vehicle's rows. Here only the vehicle whose externalTransportId matches
     * is resolved: [externalId, local vehicles.id].
     *
     * @return array<int, int>
     */
    public function custodyHolderIdsForExternalId(int $externalId, ?int $companyId = null): array
    {
        $ids = [$externalId];

        $vehicles = Vehicle::query()
            ->when($companyId, fn ($q) => $q->where('companyId', $companyId))
            ->where('externalTransportId', $externalId)
            ->get(['id']);

        foreach ($vehicles as $vehicle) {
            $ids[] = (int) $vehicle->id;
        }

        return array_values(array_unique(array_filter($ids, fn ($id) => (int) $id > 0)));
    }

    /**
     * @return Collection<int, StockCustodyAssignment>
     */
    public function openCustodyAssignments(int $companyId, int $vehicleId): Collection
    {
        return StockCustodyAssignment::query()
            ->with(['product:id,productName,productId', 'stock', 'sector:id,name'])
            ->where('companyId', $companyId)
            ->where('custodyType', 'vehicle')
            ->whereIn('custodyHolderId', $this->custodyHolderIds($vehicleId, $companyId))
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereHas('stock')
            ->orderByDesc('assignedAt')
            ->get()
            ->filter(fn (StockCustodyAssignment $row) => $row->balanceQty() > 0)
            ->values();
    }
}