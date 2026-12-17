<?php

namespace Tests\Unit;

use App\Models\Company;
use App\Models\MaterialIssue;
use App\Models\MaterialIssueItem;
use App\Models\Product;
use App\Models\Project;
use App\Models\Sector;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\StockLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Vehicle;
use App\Services\MaterialIssueService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Vehicle-issue destination sector: material_issues.vehicleId stores the
 * external transport-API id, so resolving the destination through
 * Vehicle::whereKey(vehicleId) hits whatever unrelated local vehicle row
 * happens to share that PK (usually sectorId = "Transport") — or misses
 * entirely and falls back to the source. Diesel issues then alternated
 * between "Diesel Store" and "Transport" on identical submissions.
 *
 * Vehicle custody must always land in the issuing (source) sector; the
 * custody assignment carries the vehicle holder identity separately.
 */
class VehicleIssueDestinationSectorTest extends TestCase
{
    use RefreshDatabase;

    private MaterialIssueService $issueService;

    protected function setUp(): void
    {
        parent::setUp();
        $this->issueService = app(MaterialIssueService::class);
    }

    public function test_vehicle_issue_lands_in_issuing_sector_when_transport_id_collides_with_local_vehicle_pk(): void
    {
        [$company, $source, $transport, $product, $user, $stock] = $this->fixture();

        // A local vehicles row whose PK collides with the external transport
        // id we issue to. It is a different real vehicle, parked in the
        // transport sector — the exact collision that sent production rows to
        // "Transport (Farm)".
        $colliding = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'DM-DA-12-1458',
            'registrationNo' => 'DM-DA-12-1458',
            'externalTransportId' => 99991,
            'sectorId' => $transport->id,
        ]);

        [$issue, $item] = $this->runVehicleIssue($source, $product, $user, (int) $colliding->id, 5);

        $this->assertIssuedCustodyInSector($issue, $item, $source, (int) $colliding->id);
    }

    public function test_vehicle_issue_lands_in_issuing_sector_when_transport_id_has_no_local_pk(): void
    {
        [$company, $source, $transport, $product, $user, $stock] = $this->fixture();

        [$issue, $item] = $this->runVehicleIssue($source, $product, $user, 999999, 5);

        $this->assertIssuedCustodyInSector($issue, $item, $source, 999999);
    }

    public function test_repeated_identical_vehicle_issues_all_land_in_issuing_sector(): void
    {
        [$company, $source, $transport, $product, $user, $stock] = $this->fixture();

        $colliding = Vehicle::query()->create([
            'companyId' => $company->id,
            'vehicleNo' => 'DM-DA-12-6403',
            'registrationNo' => 'DM-DA-12-6403',
            'externalTransportId' => 99992,
            'sectorId' => $transport->id,
        ]);

        $transportId = (int) $colliding->id;
        $issueIds = [];

        for ($i = 0; $i < 4; $i++) {
            [$issue, $item] = $this->runVehicleIssue($source, $product, $user, $transportId, 4);
            $issueIds[] = $issue->id;

            $this->assertIssuedCustodyInSector($issue, $item, $source, $transportId);
        }

        // No issue_used_in row for these issues may sit in another sector.
        $stray = StockLedger::query()
            ->where('transactionType', 'issue_used_in')
            ->where('documentType', MaterialIssue::class)
            ->whereIn('documentId', $issueIds)
            ->where('sectorId', '!=', $source->id)
            ->count();
        $this->assertSame(0, $stray);
    }

    public function test_project_issue_still_lands_in_project_sector(): void
    {
        [$company, $source, $transport, $product, $user, $stock] = $this->fixture();

        $projectSector = Sector::query()->create([
            'name' => 'Project Site',
            'companyId' => $company->id,
        ]);
        $project = Project::query()->create([
            'projectCode' => 'PRJ-TEST-1',
            'projectName' => 'Site Works',
            'companyId' => $company->id,
            'sectorId' => $projectSector->id,
            'createdBy' => $user->id,
        ]);

        $issue = $this->issueService->create([
            'sectorId' => $source->id,
            'issueType' => 'project',
            'issueTypeId' => $project->id,
            'issueDate' => now()->toDateString(),
            'requestedBy' => $user->id,
            'createdBy' => $user->id,
        ]);
        $item = $this->issueService->addItem($issue, [
            'productId' => $product->id,
            'requestedQty' => 2,
            'stockId' => $stock->id,
            'batchNo' => $stock->batchNo,
            'lotNo' => $stock->lotNo,
        ]);
        $this->issueService->submit($issue);
        $this->issueService->approve($issue->fresh(), $user->id);
        $this->issueService->issue($issue->fresh(), $user->id, [['id' => $item->id, 'qty' => 2]]);

        $inRow = StockLedger::query()
            ->where('transactionType', 'issue_used_in')
            ->where('documentType', MaterialIssue::class)
            ->where('documentId', $issue->id)
            ->first();

        $this->assertNotNull($inRow);
        $this->assertSame($projectSector->id, (int) $inRow->sectorId);
    }

    /**
     * @return array{0: MaterialIssue, 1: MaterialIssueItem}
     */
    private function runVehicleIssue(Sector $source, Product $product, User $user, int $transportId, float $qty): array
    {
        $issue = $this->issueService->create([
            'sectorId' => $source->id,
            'issueType' => 'vehicle',
            'issueTypeId' => $transportId,
            'issueDate' => now()->toDateString(),
            'requestedBy' => $user->id,
            'createdBy' => $user->id,
        ]);

        $item = $this->issueService->addItem($issue, [
            'productId' => $product->id,
            'requestedQty' => $qty,
            'stockId' => $this->freshSourceStock($source, $product)->id,
        ]);

        $this->issueService->submit($issue);
        $this->issueService->approve($issue->fresh(), $user->id);
        $this->issueService->issue($issue->fresh(), $user->id, [['id' => $item->id, 'qty' => $qty]]);

        return [$issue->fresh(['items']), $item->fresh()];
    }

    /**
     * The used-stock row, its issue_used_in ledger row, and the custody
     * assignment must all sit in the issuing sector — never in whichever
     * sector a coincidental vehicles.id collision points at.
     */
    private function assertIssuedCustodyInSector(MaterialIssue $issue, MaterialIssueItem $item, Sector $source, int $transportId): void
    {
        $this->assertNotNull($item->usedStockId);

        $usedStock = Stock::query()->whereKey($item->usedStockId)->first();
        $this->assertNotNull($usedStock);
        $this->assertSame($source->id, (int) $usedStock->sectorId);
        $this->assertSame(Stock::CONDITION_USED, $usedStock->stockCondition);
        $this->assertSame(Stock::POOL_IN_CUSTODY, $usedStock->stockPool);

        $inRow = StockLedger::query()
            ->where('transactionType', 'issue_used_in')
            ->where('documentType', MaterialIssue::class)
            ->where('documentId', $issue->id)
            ->first();
        $this->assertNotNull($inRow);
        $this->assertSame($source->id, (int) $inRow->sectorId);
        $this->assertSame((int) $item->usedStockId, (int) $inRow->stockId);

        $assignment = StockCustodyAssignment::query()
            ->where('sourceDocumentType', MaterialIssue::class)
            ->where('sourceDocumentId', $issue->id)
            ->latest('id')
            ->first();
        $this->assertNotNull($assignment);
        $this->assertSame($source->id, (int) $assignment->sectorId);
        $this->assertSame('vehicle', $assignment->custodyType);
        $this->assertSame($transportId, (int) $assignment->custodyHolderId);
    }

    private function freshSourceStock(Sector $source, Product $product): Stock
    {
        return Stock::query()
            ->where('productId', $product->id)
            ->where('sectorId', $source->id)
            ->where('stockCondition', Stock::CONDITION_GOOD)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('availableQty', '>', 0)
            ->orderByDesc('availableQty')
            ->firstOrFail();
    }

    /**
     * @return array{0: Company, 1: Sector, 2: Sector, 3: Product, 4: User, 5: Stock}
     */
    private function fixture(): array
    {
        $company = Company::query()->create(['nameEn' => 'Vehicle Issue Sector Co']);
        $source = Sector::query()->create(['name' => 'Diesel Store', 'companyId' => $company->id]);
        $transport = Sector::query()->create(['name' => 'Transport (Farm)', 'companyId' => $company->id]);
        $unit = Unit::query()->create(['name' => 'Liter']);
        $product = Product::query()->create(['productName' => 'Diesel', 'unitId' => $unit->id]);
        $user = User::factory()->create();

        $stock = Stock::query()->create([
            'productId' => $product->id,
            'sectorId' => $source->id,
            'companyId' => $company->id,
            'quantity' => 500,
            'reservedQty' => 0,
            'availableQty' => 500,
            'uomId' => $unit->id,
            'unitCost' => 100,
            'totalValue' => 50000,
            'stockCondition' => Stock::CONDITION_GOOD,
            'stockPool' => Stock::POOL_AVAILABLE,
            'status' => 'available',
        ]);

        return [$company, $source, $transport, $product, $user, $stock];
    }
}
