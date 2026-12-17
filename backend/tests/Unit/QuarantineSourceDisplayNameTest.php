<?php

namespace Tests\Unit;

use App\Models\Company;
use App\Models\Product;
use App\Models\QuarantineEntry;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\Vehicle;
use App\Services\QuarantineSourceDisplayResolver;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class QuarantineSourceDisplayNameTest extends TestCase
{
    use RefreshDatabase;

    private QuarantineSourceDisplayResolver $resolver;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        $this->resolver = app(QuarantineSourceDisplayResolver::class);
    }

    public function test_product_source_resolves_name_and_sku(): void
    {
        $product = Product::query()->create([
            'productName' => 'Vaccine Carrier',
        ])->fresh();

        $entry = $this->entryFor(Product::class, $product->id, (string) $product->id);
        $this->resolver->apply([$entry]);

        $this->assertSame("Vaccine Carrier · {$product->productId}", $entry->getAttribute('sourceDisplayName'));
    }

    public function test_stock_source_resolves_product_name_and_sku(): void
    {
        [$company, $sector] = $this->makeCompanySector();
        $product = Product::query()->create([
            'productName' => 'Cutting Disk- 4"',
        ])->fresh();
        $stock = Stock::query()->create([
            'productId' => $product->id,
            'sectorId' => $sector->id,
            'companyId' => $company->id,
            'quantity' => 5,
        ]);

        $entry = $this->entryFor(Stock::class, $stock->id, "stock:{$stock->id}", 'stock_used');
        $this->resolver->apply([$entry]);

        $this->assertSame("Cutting Disk- 4\" · {$product->productId}", $entry->getAttribute('sourceDisplayName'));
    }

    public function test_vehicle_with_real_name_uses_it(): void
    {
        [$company] = $this->makeCompanySector();
        $vehicle = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'DM-DA-12-6403',
            'registrationNo' => 'DM-DA-12-6403',
            'externalTransportId' => 34,
        ]);

        $entry = $this->entryFor(Vehicle::class, $vehicle->id, 'TRANSPORT-34', 'vehicle');
        $this->resolver->apply([$entry]);

        $this->assertSame('DM-DA-12-6403', $entry->getAttribute('sourceDisplayName'));
    }

    public function test_vehicle_falls_back_to_sibling_name(): void
    {
        // (companyId, externalTransportId) is unique, so cross-company
        // siblings carry the real plate for the same transport vehicle.
        [$company] = $this->makeCompanySector();
        $otherCompany = Company::query()->create(['nameEn' => 'Other Co']);
        Vehicle::query()->create([
            'companyId' => $otherCompany->id,
            'vehicleNo' => 'DM-DA-12-6403',
            'externalTransportId' => 34,
        ]);
        $fallback = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'TRANSPORT-34',
            'externalTransportId' => 34,
        ]);

        $entry = $this->entryFor(Vehicle::class, $fallback->id, 'TRANSPORT-34', 'vehicle');
        $this->resolver->apply([$entry]);

        $this->assertSame('DM-DA-12-6403', $entry->getAttribute('sourceDisplayName'));
    }

    public function test_vehicle_strips_picker_label_prefix(): void
    {
        [$company] = $this->makeCompanySector();
        $vehicle = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => '34 — DM-DA-12-6403',
            'externalTransportId' => 34,
        ]);

        $entry = $this->entryFor(Vehicle::class, $vehicle->id, '34 — DM-DA-12-6403', 'vehicle');
        $this->resolver->apply([$entry]);

        $this->assertSame('DM-DA-12-6403', $entry->getAttribute('sourceDisplayName'));
    }

    public function test_vehicle_resolves_via_transport_api_when_no_local_name(): void
    {
        Http::fake([
            '*' => Http::response([
                'success' => true,
                'data' => [
                    ['id' => 57, 'tVehicleNo' => 'DM-DA-11-9908', 'numberPlate' => 'DM-DA-11-9908'],
                ],
            ]),
        ]);

        [$company] = $this->makeCompanySector();
        $vehicle = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'TRANSPORT-57',
            'externalTransportId' => 57,
        ]);

        $entry = $this->entryFor(Vehicle::class, $vehicle->id, 'TRANSPORT-57', 'vehicle');
        $this->resolver->apply([$entry]);

        $this->assertSame('DM-DA-11-9908', $entry->getAttribute('sourceDisplayName'));
    }

    public function test_vehicle_keeps_reference_when_nothing_resolves(): void
    {
        Http::fake(['*' => Http::response(['success' => true, 'data' => []])]);

        [$company] = $this->makeCompanySector();
        $vehicle = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'TRANSPORT-99',
            'externalTransportId' => 99,
        ]);

        $entry = $this->entryFor(Vehicle::class, $vehicle->id, 'TRANSPORT-99', 'vehicle');
        $this->resolver->apply([$entry]);

        $this->assertSame('TRANSPORT-99', $entry->getAttribute('sourceDisplayName'));
    }

    public function test_readable_reference_is_kept_for_named_sources(): void
    {
        $entry = $this->entryFor(Sector::class, 41, 'Head Office', 'sector');
        $this->resolver->apply([$entry]);

        $this->assertSame('Head Office', $entry->getAttribute('sourceDisplayName'));
    }

    public function test_entity_source_resolves_when_reference_is_opaque(): void
    {
        [, $sector] = $this->makeCompanySector();
        $sector->update(['name' => 'Feed Mill-1 (Farm)']);

        $entry = $this->entryFor(Sector::class, $sector->id, (string) $sector->id, 'sector');
        $this->resolver->apply([$entry]);

        $this->assertSame('Feed Mill-1 (Farm)', $entry->getAttribute('sourceDisplayName'));
    }

    /**
     * @return array{0: Company, 1: Sector}
     */
    private function makeCompanySector(): array
    {
        $company = Company::query()->create(['nameEn' => 'QSD Co']);
        $sector = Sector::query()->create(['name' => 'Test Store', 'companyId' => $company->id]);

        return [$company, $sector];
    }

    private function entryFor(?string $sourceType, ?int $sourceId, ?string $reference, string $source = 'stock_good'): QuarantineEntry
    {
        return new QuarantineEntry([
            'source' => $source,
            'sourceType' => $sourceType,
            'sourceId' => $sourceId,
            'sourceReference' => $reference,
        ]);
    }
}
