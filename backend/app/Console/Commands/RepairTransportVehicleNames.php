<?php

namespace App\Console\Commands;

use App\Models\QuarantineEntry;
use App\Models\Vehicle;
use App\Services\Integration\TransportVehicleClient;
use Illuminate\Console\Command;

class RepairTransportVehicleNames extends Command
{
    protected $signature = 'scm:repair-transport-vehicle-names
                            {--vehicle= : Repair a single vehicles.id}
                            {--company= : Only repair vehicles of this companyId}
                            {--dry-run : Report the repairs without writing}';

    protected $description = 'Repair vehicles rows that hold generated TRANSPORT-{id} or "id — plate" label names, and refresh quarantine source references';

    public function handle(TransportVehicleClient $client): int
    {
        $rows = $client->getActiveList();

        $live = [];
        foreach ($rows as $row) {
            $id = (int) ($row['id'] ?? 0);
            $vehicleNo = trim((string) ($row['tVehicleNo'] ?? ''));
            $plate = trim((string) ($row['numberPlate'] ?? ''));

            if ($id > 0 && ($vehicleNo !== '' || $plate !== '')) {
                $live[$id] = [
                    'vehicleNo' => $vehicleNo !== '' ? $vehicleNo : $plate,
                    'registrationNo' => $plate !== '' ? $plate : $vehicleNo,
                ];
            }
        }

        if (empty($live)) {
            $this->warn('Transport active list returned no usable vehicles — nothing repaired.');

            return self::SUCCESS;
        }

        $query = Vehicle::query()
            ->whereNotNull('externalTransportId')
            ->orderBy('id');

        if ($vehicleId = $this->option('vehicle')) {
            $query->where('id', (int) $vehicleId);
        }

        if ($companyId = $this->option('company')) {
            $query->where('companyId', (int) $companyId);
        }

        $dryRun = (bool) $this->option('dry-run');
        $repaired = 0;
        $skippedHealthy = 0;
        $skippedNoLive = 0;
        $referencesFixed = 0;

        foreach ($query->get() as $vehicle) {
            $externalId = (int) $vehicle->externalTransportId;
            $current = trim((string) ($vehicle->vehicleNo ?? ''));

            if (!$this->needsRepair($current)) {
                $skippedHealthy++;
                continue;
            }

            $target = $live[$externalId] ?? null;

            if ($target === null) {
                $this->line("vehicle #{$vehicle->id} ({$current}, ext {$externalId}): no live transport row — skipped");
                $skippedNoLive++;
                continue;
            }

            $newVehicleNo = $target['vehicleNo'];
            $newPlate = $target['registrationNo'];

            if ($current === $newVehicleNo && trim((string) $vehicle->registrationNo) === $newPlate) {
                $skippedHealthy++;
                continue;
            }

            $this->line("vehicle #{$vehicle->id} (ext {$externalId}): {$current} -> {$newVehicleNo}");

            if (!$dryRun) {
                try {
                    $vehicle->update([
                        'vehicleNo' => $newVehicleNo,
                        'registrationNo' => $newPlate,
                    ]);

                    $referencesFixed += QuarantineEntry::query()
                        ->where('sourceType', Vehicle::class)
                        ->where('sourceId', $vehicle->id)
                        ->update(['sourceReference' => $newVehicleNo]);
                } catch (\Throwable $exception) {
                    $this->warn("vehicle #{$vehicle->id}: repair failed — {$exception->getMessage()}");
                    $skippedNoLive++;
                    continue;
                }
            }

            $repaired++;
        }

        $this->info(sprintf(
            '%s repaired=%d skipped_healthy=%d skipped_no_live=%d quarantine_refs=%d',
            $dryRun ? '[dry-run]' : '[done]',
            $repaired,
            $skippedHealthy,
            $skippedNoLive,
            $referencesFixed
        ));

        return self::SUCCESS;
    }

    private function needsRepair(string $name): bool
    {
        if ($name === '') {
            return true;
        }

        if (preg_match('/^TRANSPORT-\d+$/i', $name)) {
            return true;
        }

        // "{transportId} — {plate}" artifacts stored from picker labels.
        return (bool) preg_match('/^\d+\s*—\s*\S+$/u', $name);
    }
}
