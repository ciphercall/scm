<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Employee;
use App\Models\Product;
use App\Models\Project;
use App\Models\QuarantineEntry;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\Vehicle;
use App\Services\Integration\TransportVehicleClient;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/**
 * Resolves a human-readable `sourceDisplayName` for quarantine entries.
 *
 * quarantine_entries.sourceReference holds whatever the creating client sent —
 * for stock sources that's a bare product id or a "stock:{id}" token, and for
 * vehicle sources it's usually the generated "TRANSPORT-{id}" fallback instead
 * of the real number plate. Index/details/print surfaces render this resolved
 * name instead of the raw reference.
 */
class QuarantineSourceDisplayResolver
{
    private const TRANSPORT_MAP_CACHE_KEY = 'scm:transport_active_vehicle_names';
    private const TRANSPORT_MAP_TTL = 600;
    private const TRANSPORT_MAP_NEGATIVE_TTL = 60;

    /** sourceTypes whose stored reference is always an opaque identifier. */
    private const OPAQUE_SOURCE_TYPES = ['Product', 'Stock', 'Vehicle'];

    public function __construct(
        private readonly TransportVehicleClient $transportClient
    ) {
    }

    /**
     * @param  iterable<int, QuarantineEntry>  $entries
     */
    public function apply(iterable $entries): void
    {
        $entries = collect($entries)->filter();

        if ($entries->isEmpty()) {
            return;
        }

        $groups = $entries
            ->filter(fn (QuarantineEntry $entry) => $entry->sourceType && $entry->sourceId)
            ->groupBy(fn (QuarantineEntry $entry) => class_basename((string) $entry->sourceType));

        $labels = $this->loadLabels($groups);

        foreach ($entries as $entry) {
            $entry->setAttribute('sourceDisplayName', $this->displayNameFor($entry, $labels));
        }
    }

    /**
     * @param  Collection<string, Collection<int, QuarantineEntry>>  $groups
     * @return array<string, array<int, string>>
     */
    private function loadLabels(Collection $groups): array
    {
        $labels = [];

        if ($ids = $this->ids($groups->get('Product'))) {
            $labels['Product'] = Product::query()
                ->whereIn('id', $ids)
                ->get(['id', 'productName', 'productId'])
                ->mapWithKeys(fn (Product $product) => [$product->id => $this->productLabel($product)])
                ->all();
        }

        if ($ids = $this->ids($groups->get('Stock'))) {
            $labels['Stock'] = Stock::query()
                ->with(['product:id,productName,productId'])
                ->whereIn('id', $ids)
                ->get()
                ->mapWithKeys(fn (Stock $stock) => [
                    $stock->id => $stock->product ? $this->productLabel($stock->product) : null,
                ])
                ->all();
        }

        if ($ids = $this->ids($groups->get('Vehicle'))) {
            $labels['Vehicle'] = $this->resolveVehicleNames($ids);
        }

        if ($ids = $this->ids($groups->get('Sector'))) {
            $labels['Sector'] = Sector::query()->whereIn('id', $ids)->pluck('name', 'id')->all();
        }

        if ($ids = $this->ids($groups->get('Department'))) {
            $labels['Department'] = Department::query()->whereIn('id', $ids)->pluck('name', 'id')->all();
        }

        if ($ids = $this->ids($groups->get('Employee'))) {
            $labels['Employee'] = Employee::query()
                ->whereIn('id', $ids)
                ->get(['id', 'first_name', 'last_name'])
                ->mapWithKeys(fn (Employee $employee) => [
                    $employee->id => trim("{$employee->first_name} {$employee->last_name}"),
                ])
                ->all();
        }

        if ($ids = $this->ids($groups->get('Project'))) {
            $labels['Project'] = Project::query()->whereIn('id', $ids)->pluck('projectName', 'id')->all();
        }

        return $labels;
    }

    /**
     * @param  array<string, array<int, string|null>>  $labels
     */
    private function displayNameFor(QuarantineEntry $entry, array $labels): ?string
    {
        $reference = trim((string) ($entry->sourceReference ?? ''));
        $type = class_basename((string) ($entry->sourceType ?? ''));
        $resolved = $labels[$type][(int) $entry->sourceId] ?? null;

        if (is_string($resolved) && trim($resolved) !== '') {
            $resolved = trim($resolved);
        } else {
            $resolved = null;
        }

        if (in_array($type, self::OPAQUE_SOURCE_TYPES, true)) {
            return $resolved ?? ($reference !== '' ? $reference : null);
        }

        if ($resolved !== null && ($reference === '' || $this->isOpaqueReference($reference))) {
            return $resolved;
        }

        return $reference !== '' ? $reference : null;
    }

    private function isOpaqueReference(string $reference): bool
    {
        return (bool) preg_match('/^(\d+|stock:\d+|TRANSPORT-\d+)$/i', $reference);
    }

    private function productLabel(Product $product): string
    {
        $name = trim((string) ($product->productName ?? ''));

        if ($name === '') {
            return '';
        }

        $sku = trim((string) ($product->productId ?? ''));

        return $sku !== '' ? "{$name} · {$sku}" : $name;
    }

    /**
     * @param  array<int, int>  $vehicleIds
     * @return array<int, string|null>
     */
    private function resolveVehicleNames(array $vehicleIds): array
    {
        $vehicles = Vehicle::query()->whereIn('id', $vehicleIds)->get();

        $externalIds = $vehicles->pluck('externalTransportId')->filter()->unique()->values()->all();
        $siblings = $externalIds
            ? Vehicle::query()->whereIn('externalTransportId', $externalIds)->get()->groupBy('externalTransportId')
            : collect();

        $labels = [];
        $needsTransport = false;

        foreach ($vehicles as $vehicle) {
            $name = $this->cleanVehicleName($vehicle->vehicleNo)
                ?? $this->cleanVehicleName($vehicle->registrationNo);

            if ($name === null && $vehicle->externalTransportId) {
                $candidates = $siblings->get($vehicle->externalTransportId, collect())
                    ->sortBy(fn (Vehicle $sibling) => ((int) $sibling->companyId === (int) $vehicle->companyId ? 0 : 1_000_000) + $sibling->id);

                foreach ($candidates as $sibling) {
                    if ((int) $sibling->id === (int) $vehicle->id) {
                        continue;
                    }

                    $name = $this->cleanVehicleName($sibling->vehicleNo)
                        ?? $this->cleanVehicleName($sibling->registrationNo);

                    if ($name !== null) {
                        break;
                    }
                }
            }

            if ($name === null && $vehicle->externalTransportId) {
                $needsTransport = true;
            }

            $labels[$vehicle->id] = $name;
        }

        if ($needsTransport) {
            $transportNames = $this->transportNameMap();

            foreach ($vehicles as $vehicle) {
                if (($labels[$vehicle->id] ?? null) === null && $vehicle->externalTransportId) {
                    $labels[$vehicle->id] = $transportNames[(int) $vehicle->externalTransportId] ?? null;
                }
            }
        }

        return $labels;
    }

    /**
     * Returns the vehicle name when it is a real (non-generated) one, else null.
     * Strips "{transportId} — " label artifacts left over from picker labels.
     */
    private function cleanVehicleName(?string $name): ?string
    {
        $name = trim((string) $name);

        if ($name === '' || preg_match('/^TRANSPORT-\d+$/i', $name)) {
            return null;
        }

        $name = trim((string) preg_replace('/^\d+\s*—\s*/', '', $name));

        return $name === '' || preg_match('/^TRANSPORT-\d+$/i', $name) ? null : $name;
    }

    /**
     * @return array<int, string> transport vehicle id => display name
     */
    private function transportNameMap(): array
    {
        $cached = Cache::get(self::TRANSPORT_MAP_CACHE_KEY);

        if (is_array($cached)) {
            return $cached;
        }

        try {
            $rows = $this->transportClient->getActiveList();
        } catch (\Throwable) {
            // Short negative cache so a transport outage doesn't stall every request.
            Cache::put(self::TRANSPORT_MAP_CACHE_KEY, [], self::TRANSPORT_MAP_NEGATIVE_TTL);

            return [];
        }

        $map = [];

        foreach ($rows as $row) {
            $id = (int) ($row['id'] ?? 0);
            $name = trim((string) ($row['numberPlate'] ?? $row['tVehicleNo'] ?? ''));

            if ($id > 0 && $name !== '') {
                $map[$id] = $name;
            }
        }

        Cache::put(self::TRANSPORT_MAP_CACHE_KEY, $map, self::TRANSPORT_MAP_TTL);

        return $map;
    }

    /**
     * @param  Collection<int, QuarantineEntry>|null  $entries
     * @return array<int, int>
     */
    private function ids(?Collection $entries): array
    {
        if (!$entries) {
            return [];
        }

        return $entries
            ->pluck('sourceId')
            ->filter(fn ($id) => (int) $id > 0)
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();
    }
}
