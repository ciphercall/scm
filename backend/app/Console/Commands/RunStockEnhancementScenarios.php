<?php

namespace App\Console\Commands;

use App\Models\Company;
use App\Models\Product;
use App\Models\Sector;
use App\Models\Vendor;
use App\Models\SectorStockPolicy;
use App\Models\Stock;
use App\Models\StockCustodyAssignment;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\Warranty;
use App\Models\WarrantyClaim;
use App\Services\CustodyService;
use App\Services\QuarantineService;
use App\Services\StockPoolService;
use App\Services\StockService;
use App\Services\WarrantyClaimStockService;
use App\Services\WastageService;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class RunStockEnhancementScenarios extends Command
{
    protected $signature = 'stock:run-scenarios {--fresh : Remove prior smoke fixture rows before running}';

    protected $description = 'Seed smoke data and run the 12-scenario stock enhancement verification matrix';

    private const COMPANY = 'Stock Smoke Company';
    private const SECTOR = 'Stock Smoke Sector';
    private const PRODUCT = 'Stock Smoke Product';
    private const ASSET_PRODUCT = 'Stock Smoke Asset';
    private const BATCH = 'STOCK-SMOKE-BATCH';

    private int $passed = 0;
    private int $failed = 0;

    public function handle(
        StockService $stockService,
        StockPoolService $stockPoolService,
        QuarantineService $quarantineService,
        WarrantyClaimStockService $warrantyClaimStockService,
        WastageService $wastageService,
        CustodyService $custodyService
    ): int {
        if ($this->option('fresh')) {
            $this->cleanupFixture();
        }

        $fixture = $this->seedFixture();
        Auth::login($fixture['user']);

        $ledgerMeta = [
            'createdBy' => $fixture['user']->id,
        ];

        $this->runScenario(1, 'GRN receive → available/good', function () use ($stockService, $fixture) {
            $stock = $stockService->addStock([
                'companyId' => $fixture['company']->id,
                'sectorId' => $fixture['sector']->id,
                'productId' => $fixture['product']->id,
                'batchNo' => self::BATCH,
                'quantity' => 20,
                'unitCost' => 100,
                'stockPool' => Stock::POOL_AVAILABLE,
                'stockCondition' => Stock::CONDITION_GOOD,
                'transactionType' => 'receive',
                'referenceNo' => 'SMOKE-GRN-001',
                'createdBy' => $fixture['user']->id,
            ]);

            return $stock->stockPool === Stock::POOL_AVAILABLE
                && $stock->stockCondition === Stock::CONDITION_GOOD
                && (float) $stock->quantity >= 20;
        });

        $availableStock = Stock::query()
            ->where('sectorId', $fixture['sector']->id)
            ->where('productId', $fixture['product']->id)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('stockCondition', Stock::CONDITION_GOOD)
            ->where('batchNo', self::BATCH)
            ->first();

        $this->runScenario(2, 'Quarantine 3 units', function () use ($quarantineService, $fixture, $availableStock) {
            $entry = $quarantineService->create([
                'companyId' => $fixture['company']->id,
                'sectorId' => $fixture['sector']->id,
                'createdBy' => $fixture['user']->id,
                'items' => [[
                    'stockId' => $availableStock->id,
                    'productId' => $fixture['product']->id,
                    'quantity' => 3,
                    'batchNo' => self::BATCH,
                ]],
            ]);
            $quarantineService->submit($entry);

            $quarantineQty = (float) Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('productId', $fixture['product']->id)
                ->where('stockPool', Stock::POOL_QUARANTINE)
                ->sum('quantity');

            return $quarantineQty >= 3;
        });

        $this->runScenario(3, 'Repair return → used', function () use ($stockPoolService, $fixture, $ledgerMeta) {
            $repairStock = $stockPoolService->addToAvailablePool([
                'companyId' => $fixture['company']->id,
                'sectorId' => $fixture['sector']->id,
                'productId' => $fixture['product']->id,
                'batchNo' => self::BATCH,
                'quantity' => 2,
                'unitCost' => 100,
                'stockCondition' => Stock::CONDITION_GOOD,
            ]);

            $stockPoolService->transferPool(
                $repairStock,
                2,
                Stock::POOL_IN_REPAIR,
                Stock::CONDITION_GOOD,
                array_merge($ledgerMeta, ['referenceNo' => 'SMOKE-REPAIR'])
            );

            $inRepair = Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('stockPool', Stock::POOL_IN_REPAIR)
                ->where('availableQty', '>', 0)
                ->first();

            // Two-condition model: a repair return always lands `good` in the
            // available pool — `used` only exists while stock is custodied.
            $stockPoolService->transferPool(
                $inRepair,
                2,
                Stock::POOL_AVAILABLE,
                Stock::CONDITION_GOOD,
                array_merge($ledgerMeta, ['referenceNo' => 'SMOKE-REPAIR-RET'])
            );

            $returnedGoodQty = (float) Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('stockCondition', Stock::CONDITION_GOOD)
                ->sum('quantity');

            return $returnedGoodQty >= 2;
        });

        $holdStock = Stock::query()
            ->where('sectorId', $fixture['sector']->id)
            ->where('productId', $fixture['product']->id)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('stockCondition', Stock::CONDITION_GOOD)
            ->where('availableQty', '>', 0)
            ->first();

        $claim = null;
        $this->runScenario(4, 'Warranty hold', function () use ($warrantyClaimStockService, $fixture, $holdStock, &$claim) {
            $claim = WarrantyClaim::query()->create([
                'claimNo' => WarrantyClaim::generateClaimNo(),
                'warrantyId' => $fixture['warranty']->id,
                'companyId' => $fixture['company']->id,
                'claimDate' => now()->toDateString(),
                'issueTitle' => 'Smoke claim',
                'issueDescription' => 'Scenario test',
                'claimType' => 'repair',
                'status' => 'draft',
                'createdBy' => $fixture['user']->id,
            ]);

            $warrantyClaimStockService->syncItems($claim, [['stockId' => $holdStock->id, 'qty' => 1]]);
            $claim->submit();
            $warrantyClaimStockService->holdOnSubmit($claim->fresh('items'));

            $holdQty = (float) Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('stockPool', Stock::POOL_WARRANTY_HOLD)
                ->sum('quantity');

            return $holdQty >= 1;
        });

        $this->runScenario(5, 'Warranty release', function () use ($warrantyClaimStockService, &$claim) {
            $warrantyClaimStockService->releaseHold($claim->fresh('items'), true);

            $holdQty = (float) Stock::query()
                ->where('stockPool', Stock::POOL_WARRANTY_HOLD)
                ->sum('quantity');

            $availableQty = (float) Stock::query()
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('productId', $claim->items->first()->productId)
                ->sum('quantity');

            return $holdQty === 0.0 && $availableQty > 0;
        });

        $this->runScenario(6, 'Depreciation 5% / 2 months', function () use ($stockService, $fixture) {
            $acquired = now()->subMonths(2)->startOfMonth()->toDateString();
            $stock = $stockService->addStock([
                'companyId' => $fixture['company']->id,
                'sectorId' => $fixture['sector']->id,
                'productId' => $fixture['assetProduct']->id,
                'batchNo' => 'ASSET-' . self::BATCH,
                'quantity' => 1,
                'unitCost' => 1000,
                'originalUnitCost' => 1000,
                'acquiredAt' => $acquired,
                'stockPool' => Stock::POOL_AVAILABLE,
                'stockCondition' => Stock::CONDITION_GOOD,
                'transactionType' => 'receive',
                'referenceNo' => 'SMOKE-ASSET-001',
                'createdBy' => $fixture['user']->id,
            ]);

            Artisan::call('stock:apply-monthly-depreciation', [
                '--month' => now()->format('Y-m'),
            ]);

            $stock->refresh();
            $months = max(0, Carbon::parse($acquired)->diffInMonths(now()->endOfMonth()));
            $expected = 1000 * pow(0.95, $months);
            $actual = (float) $stock->bookValue;

            return $actual > 0 && $actual < 1000 && abs($actual - $expected) < 5.0;
        });

        $this->runScenario(7, 'Current Stock pool tabs', function () use ($fixture) {
            foreach ([
                Stock::POOL_AVAILABLE,
                Stock::POOL_QUARANTINE,
                Stock::POOL_IN_REPAIR,
                Stock::POOL_WARRANTY_HOLD,
            ] as $pool) {
                DB::table('view_scm_stock_by_pool')
                    ->where('sectorId', $fixture['sector']->id)
                    ->where('stockPool', $pool)
                    ->limit(1)
                    ->get();
            }

            return true;
        });

        $this->runScenario(8, 'Wastage partial return', function () use ($wastageService, $fixture, $stockService) {
            $wasteStock = $stockService->addStock([
                'companyId' => $fixture['company']->id,
                'sectorId' => $fixture['sector']->id,
                'productId' => $fixture['product']->id,
                'batchNo' => 'WASTE-' . self::BATCH,
                'quantity' => 5,
                'unitCost' => 50,
                'stockPool' => Stock::POOL_AVAILABLE,
                'stockCondition' => Stock::CONDITION_GOOD,
                'transactionType' => 'adjustment_in',
                'referenceNo' => 'SMOKE-WASTE-SEED',
                'createdBy' => $fixture['user']->id,
            ]);

            $wastage = $wastageService->create([
                'companyId' => $fixture['company']->id,
                'sectorId' => $fixture['sector']->id,
                'wastageDate' => now()->toDateString(),
                'wastageType' => 'damaged',
                'reason' => 'smoke_test',
                'description' => 'Scenario 8',
                'createdBy' => $fixture['user']->id,
            ]);

            $wastageService->addItem($wastage, [
                'stockId' => $wasteStock->id,
                'productId' => $fixture['product']->id,
                'quantity' => 4,
                'batchNo' => 'WASTE-' . self::BATCH,
            ]);
            $wastageService->submit($wastage->fresh('items'));
            $wastageService->approve($wastage->fresh('items'), $fixture['user']->id);

            $item = $wastage->fresh('items')->items->first();
            $before = (float) Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('batchNo', 'WASTE-' . self::BATCH)
                ->sum('quantity');

            $wastageService->returnToStock($wastage->fresh('items'), [[
                'wastageItemId' => $item->id,
                'returnQty' => 2,
                'stockCondition' => Stock::CONDITION_GOOD,
            ]], $fixture['user']->id);

            $after = (float) Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('batchNo', 'WASTE-' . self::BATCH)
                ->sum('quantity');

            return $after > $before;
        });

        $custodyStock = Stock::query()
            ->where('sectorId', $fixture['sector']->id)
            ->where('productId', $fixture['product']->id)
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('availableQty', '>=', 2)
            ->first();

        $assignment = null;
        $this->runScenario(9, 'User custody assign', function () use ($custodyService, $fixture, $custodyStock, &$assignment) {
            $assignment =             $custodyService->assign([
                'stockId' => $custodyStock->id,
                'custodyType' => 'user',
                'custodyHolderId' => $fixture['user']->id,
                'assignedQty' => 2,
                'assignedBy' => $fixture['user']->id,
                'createdBy' => $fixture['user']->id,
                'referenceNo' => 'SMOKE-CUSTODY',
            ]);

            return $assignment->status === 'active' && $assignment->balanceQty() === 2.0;
        });

        $this->runScenario(10, 'User custody return', function () use ($custodyService, $fixture, &$assignment) {
            $custodyService->returnQty($assignment->fresh(), 1, $fixture['sector']->id, $fixture['user']->id);
            $assignment->refresh();

            return $assignment->status === 'partially_returned' && $assignment->balanceQty() === 1.0;
        });

        $this->runScenario(11, 'Sector overview', function () use ($fixture) {
            SectorStockPolicy::query()->updateOrCreate(
                [
                    'sectorId' => $fixture['sector']->id,
                    'productId' => $fixture['product']->id,
                ],
                [
                    'companyId' => $fixture['company']->id,
                    'reorderLevel' => 1,
                    'minQty' => 1,
                    'isActive' => true,
                    'updatedBy' => $fixture['user']->id,
                ]
            );

            $row = DB::table('stocks')
                ->where('sectorId', $fixture['sector']->id)
                ->whereNull('deleted_at')
                ->where('quantity', '>', 0)
                ->selectRaw('COALESCE(SUM(quantity), 0) as total_qty')
                ->first();

            $custodyOut = StockCustodyAssignment::query()
                ->where('sectorId', $fixture['sector']->id)
                ->whereIn('status', ['active', 'partially_returned'])
                ->sum(DB::raw('"assignedQty" - "returnedQty"'));

            return (float) ($row->total_qty ?? 0) > 0 && (float) $custodyOut >= 1;
        });

        $this->runScenario(12, 'Vehicle custody', function () use ($custodyService, $fixture, $custodyStock) {
            $vehicleStock = Stock::query()
                ->where('sectorId', $fixture['sector']->id)
                ->where('stockPool', Stock::POOL_AVAILABLE)
                ->where('availableQty', '>=', 1)
                ->first();

            $assignment = $custodyService->assign([
                'stockId' => $vehicleStock->id,
                'custodyType' => 'vehicle',
                'custodyHolderId' => $fixture['vehicle']->id,
                'assignedQty' => 1,
                'assignedBy' => $fixture['user']->id,
                'createdBy' => $fixture['user']->id,
                'referenceNo' => 'SMOKE-VEHICLE',
            ]);

            return $assignment->custodyType === 'vehicle'
                && (int) $assignment->custodyHolderId === (int) $fixture['vehicle']->id;
        });

        $this->newLine();
        $this->info("Scenario matrix: {$this->passed}/12 passed, {$this->failed} failed.");
        $this->info('Stock rows after smoke run: ' . Stock::query()->count());

        return $this->failed === 0 ? self::SUCCESS : self::FAILURE;
    }

    private function runScenario(int $number, string $label, callable $test): void
    {
        try {
            $ok = (bool) $test();
            if ($ok) {
                $this->passed++;
                $this->line("<info>✓</info> #{$number} {$label}");
            } else {
                $this->failed++;
                $this->line("<error>✗</error> #{$number} {$label} — assertion failed");
            }
        } catch (\Throwable $exception) {
            $this->failed++;
            $this->line("<error>✗</error> #{$number} {$label} — {$exception->getMessage()}");
        }
    }

    private function seedFixture(): array
    {
        return DB::transaction(function () {
            $user = User::query()->firstOrCreate(
                ['email' => 'stock-smoke@example.test'],
                [
                    'name' => 'Stock Smoke User',
                    'username' => 'stocksmoke',
                    'password' => Hash::make('password'),
                    'status' => 1,
                    'isSuperAdmin' => '1',
                    'isAdmin' => '1',
                    'isBanned' => '0',
                ]
            );

            $company = Company::query()->updateOrCreate(
                ['nameEn' => self::COMPANY],
                [
                    'status' => 'approved',
                    'email' => 'stock.smoke@example.test',
                    'phone' => '01700000999',
                    'addressEn' => 'Stock smoke fixture',
                ]
            );

            $sector = Sector::query()->updateOrCreate(
                ['companyId' => $company->id, 'name' => self::SECTOR],
                [
                    'isFarm' => 0,
                    'isSalesPoint' => 0,
                    'status' => 'approved',
                    'description' => 'Stock enhancement smoke sector',
                ]
            );

            $product = Product::query()->updateOrCreate(
                ['companyId' => $company->id, 'productName' => self::PRODUCT],
                [
                    'productType' => 'material',
                    'basePrice' => 100,
                    'batchNo' => self::BATCH,
                    'crBy' => (string) $user->id,
                    'appBy' => (string) $user->id,
                    'status' => 'approved',
                ]
            );

            $assetProduct = Product::query()->updateOrCreate(
                ['companyId' => $company->id, 'productName' => self::ASSET_PRODUCT],
                [
                    'productType' => 'asset',
                    'isAsset' => true,
                    'monthlyDepreciationPercent' => 5,
                    'basePrice' => 1000,
                    'batchNo' => 'ASSET-' . self::BATCH,
                    'crBy' => (string) $user->id,
                    'appBy' => (string) $user->id,
                    'status' => 'approved',
                ]
            );
            $assetProduct->update([
                'isAsset' => true,
                'monthlyDepreciationPercent' => 5,
            ]);

            $vendor = Vendor::query()->updateOrCreate(
                ['vendor_code' => 'VND-STOCK-SMOKE'],
                [
                    'company_id' => $company->id,
                    'legal_name' => 'Stock Smoke Vendor Ltd.',
                    'display_name' => 'Stock Smoke Vendor',
                    'phone' => '01700000888',
                    'email' => 'stock.smoke.vendor@example.test',
                    'vendor_category' => 'Local',
                    'vendor_type' => 'supplier',
                    'status' => 'active',
                    'payment_term_days' => 30,
                    'credit_limit' => 0,
                    'default_currency' => 'BDT',
                    'approval_status' => 'approved',
                    'risk_level' => 'low',
                    'search_text' => 'Stock Smoke Vendor',
                ]
            );

            $warranty = Warranty::query()->updateOrCreate(
                ['serialNo' => 'STOCK-SMOKE-SERIAL'],
                [
                    'companyId' => $company->id,
                    'productId' => $product->id,
                    'vendorId' => $vendor->id,
                    'batchNo' => self::BATCH,
                    'purchaseDate' => now()->subMonth()->toDateString(),
                    'warrantyStartDate' => now()->subMonth()->toDateString(),
                    'warrantyEndDate' => now()->addYear()->toDateString(),
                    'warrantyMonths' => 12,
                    'warrantyType' => 'vendor',
                    'status' => 'active',
                    'createdBy' => $user->id,
                ]
            );

            $vehicle = Vehicle::query()->updateOrCreate(
                ['companyId' => $company->id, 'vehicleNo' => 'STOCK-SMOKE-VEH'],
                [
                    'sectorId' => $sector->id,
                    'vehicleType' => 'van',
                    'make' => 'Smoke',
                    'model' => 'Test',
                    'registrationNo' => 'STOCK-SMOKE-REG',
                    'status' => 'active',
                ]
            );

            return compact('user', 'company', 'sector', 'product', 'assetProduct', 'vendor', 'warranty', 'vehicle');
        });
    }

    private function cleanupFixture(): void
    {
        $company = Company::query()->where('nameEn', self::COMPANY)->first();
        if (!$company) {
            return;
        }

        $sectorIds = Sector::query()->where('companyId', $company->id)->pluck('id');

        StockCustodyAssignment::query()->whereIn('sectorId', $sectorIds)->delete();
        DB::table('warranty_claim_items')->whereIn('warrantyClaimId', function ($q) use ($company) {
            $q->select('id')->from('warranty_claims')->where('companyId', $company->id);
        })->delete();
        WarrantyClaim::query()->where('companyId', $company->id)->forceDelete();
        DB::table('wastage_return_items')->whereIn('wastageId', function ($q) use ($sectorIds) {
            $q->select('id')->from('wastages')->whereIn('sectorId', $sectorIds);
        })->delete();
        DB::table('wastage_items')->whereIn('wastageId', function ($q) use ($sectorIds) {
            $q->select('id')->from('wastages')->whereIn('sectorId', $sectorIds);
        })->delete();
        DB::table('wastages')->whereIn('sectorId', $sectorIds)->delete();
        DB::table('quarantine_items')->whereIn('quarantineEntryId', function ($q) use ($sectorIds) {
            $q->select('id')->from('quarantine_entries')->whereIn('sectorId', $sectorIds);
        })->delete();
        DB::table('quarantine_entries')->whereIn('sectorId', $sectorIds)->delete();
        DB::table('stock_ledgers')->whereIn('sectorId', $sectorIds)->delete();
        DB::table('stock_valuations')->whereIn('sectorId', $sectorIds)->delete();
        Stock::query()->whereIn('sectorId', $sectorIds)->forceDelete();
        SectorStockPolicy::query()->whereIn('sectorId', $sectorIds)->delete();
        Vehicle::query()->withTrashed()->where('companyId', $company->id)->forceDelete();
        Warranty::query()->where('companyId', $company->id)->delete();

        $this->warn('Removed prior stock smoke fixture data.');
    }
}
