<?php

namespace Tests\Unit;

use App\Models\Company;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\CustodyService;
use App\Services\Integration\TransportVehicleEnsureService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

/**
 * Vehicle custody is historically keyed by two different id spaces:
 * material issues write custodyHolderId = material_issues.vehicleId (the
 * external transport-API id) while the quarantine record-stock modal and
 * the vehicle-stock assign page write the local vehicles.id. Every custody
 * read path must therefore resolve both ids for a holder.
 */
class VehicleCustodyHolderKeyingTest extends TestCase
{
    use RefreshDatabase;

    private TransportVehicleEnsureService $ensureService;

    protected function setUp(): void
    {
        parent::setUp();

        Cache::flush();
        $this->ensureService = app(TransportVehicleEnsureService::class);
    }

    public function test_holder_ids_cover_both_id_spaces(): void
    {
        [$company] = $this->makeCompanySector();
        $vehicle = $this->makeVehicle($company, 34);

        $byLocal = $this->ensureService->custodyHolderIds($vehicle->id, $company->id);
        $this->assertEqualsCanonicalizing([$vehicle->id, 34], $byLocal);

        $byExternal = $this->ensureService->custodyHolderIds(34, $company->id);
        $this->assertEqualsCanonicalizing([$vehicle->id, 34], $byExternal);

        $this->assertSame([99999], $this->ensureService->custodyHolderIds(99999, $company->id));
    }

    public function test_open_custody_matches_external_keyed_rows(): void
    {
        [$company, $sector] = $this->makeCompanySector();
        $product = Product::query()->create(['productName' => 'Filter F 002']);
        $vehicle = $this->makeVehicle($company, 34);
        $user = User::factory()->create();

        $stock = $this->makeCustodyStock($product, $sector, $company, 3);

        // Material-issue custody is keyed by the EXTERNAL transport id — the
        // quarantine lookup (which uses the local vehicles.id) must see it.
        $this->makeAssignment(
            $company,
            $sector,
            $product,
            $stock,
            $user,
            (int) $vehicle->externalTransportId,
            3
        );

        $rows = $this->ensureService->openCustodyAssignments($company->id, $vehicle->id);

        $this->assertCount(1, $rows);
        $this->assertSame($product->id, $rows->first()->productId);
    }

    public function test_open_custody_excludes_returned_assignments(): void
    {
        [$company, $sector] = $this->makeCompanySector();
        $product = Product::query()->create(['productName' => 'Filter F 002']);
        $vehicle = $this->makeVehicle($company, 34);
        $user = User::factory()->create();
        $stock = $this->makeCustodyStock($product, $sector, $company, 0);

        $this->makeAssignment(
            $company,
            $sector,
            $product,
            $stock,
            $user,
            (int) $vehicle->externalTransportId,
            2,
            ['returnedQty' => 2, 'status' => 'returned']
        );

        $this->assertCount(
            0,
            $this->ensureService->openCustodyAssignments($company->id, $vehicle->id)
        );
    }

    // public function test_record_unrecorded_entity_stock_rejects_settled_custody(): void
    // {
    //     [$company, $sector] = $this->makeCompanySector();
    //     $product = Product::query()->create(['productName' => 'Filter F 002']);
    //     $vehicle = $this->makeVehicle($company, 34);
    //     $user = User::factory()->create();
    //     $stock = $this->makeCustodyStock($product, $sector, $company, 0);

    //     // Fully drained historical assignment keyed by the transport id —
    //     // booking the opening balance again would double-count it.
    //     $this->makeAssignment(
    //         $company,
    //         $sector,
    //         $product,
    //         $stock,
    //         $user,
    //         (int) $vehicle->externalTransportId,
    //         2,
    //         ['returnedQty' => 2, 'status' => 'returned']
    //     );

    //     $this->expectException(ValidationException::class);
    //     $this->expectExceptionMessage('opening balance');

    //     app(CustodyService::class)->recordUnrecordedEntityStock([
    //         'companyId' => $company->id,
    //         'sectorId' => $sector->id,
    //         'custodyType' => 'vehicle',
    //         'custodyHolderId' => $vehicle->id,
    //         'productId' => $product->id,
    //         'assignedQty' => 1,
    //         'assignedBy' => $user->id,
    //     ]);
    // }

    public function test_record_unrecorded_entity_stock_allows_rerecording_after_settlement(): void
{
    [$company, $sector] = $this->makeCompanySector();
    $product = Product::query()->create(['productName' => 'Filter F 002']);
    $vehicle = $this->makeVehicle($company, 34);
    $user = User::factory()->create();
    $stock = $this->makeCustodyStock($product, $sector, $company, 0);

    // Fully drained historical assignment keyed by the transport id.
    $this->makeAssignment(
        $company, $sector, $product, $stock, $user,
        (int) $vehicle->externalTransportId, 2,
        ['returnedQty' => 2, 'status' => 'returned']
    );

    $assignment = app(CustodyService::class)->recordUnrecordedEntityStock([
        'companyId' => $company->id,
        'sectorId' => $sector->id,
        'custodyType' => 'vehicle',
        'custodyHolderId' => $vehicle->id,
        'productId' => $product->id,
        'assignedQty' => 1,
        'assignedBy' => $user->id,
    ]);

    $this->assertSame($product->id, $assignment->productId);
    $this->assertEquals(1, (float) $assignment->assignedQty);
    $this->assertNotNull($assignment->stockId);
    $this->assertCount(
        1,
        $this->ensureService->openCustodyAssignments($company->id, $vehicle->id)
    );
}

    /**
     * @return array{0: Company, 1: Sector}
     */
    private function makeCompanySector(): array
    {
        $company = Company::query()->create(['nameEn' => 'Keying Test Co']);
        $sector = Sector::query()->create(['name' => 'Test Store', 'companyId' => $company->id]);

        return [$company, $sector];
    }

    private function makeVehicle(Company $company, int $externalId): Vehicle
    {
        return Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'DM-DA-12-6403',
            'registrationNo' => 'DM-DA-12-6403',
            'externalTransportId' => $externalId,
        ]);
    }

    private function makeCustodyStock(Product $product, Sector $sector, Company $company, float $qty): Stock
    {
        return Stock::query()->create([
            'productId' => $product->id,
            'sectorId' => $sector->id,
            'companyId' => $company->id,
            'quantity' => $qty,
            'stockCondition' => Stock::CONDITION_USED,
            'stockPool' => Stock::POOL_IN_CUSTODY,
            'status' => 'reserved',
        ]);
    }

    private function makeAssignment(
        Company $company,
        Sector $sector,
        Product $product,
        Stock $stock,
        User $user,
        int $holderId,
        float $qty,
        array $overrides = []
    ): StockCustodyAssignment {
        return StockCustodyAssignment::query()->create(array_merge([
            'companyId' => $company->id,
            'custodyType' => 'vehicle',
            'custodyHolderId' => $holderId,
            'productId' => $product->id,
            'sectorId' => $sector->id,
            'stockId' => $stock->id,
            'assignedQty' => $qty,
            'returnedQty' => 0,
            'unitCost' => 10,
            'stockCondition' => 'used',
            'status' => 'active',
            'assignedAt' => now(),
            'assignedBy' => $user->id,
        ], $overrides));
    }
}
