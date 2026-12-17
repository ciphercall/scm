# Backend Implementation - Batch 10: Stock Management Module

> **See also:** [stock-management.md](./stock-management.md) for the June 2026 enhancement (stock pools, good/used conditions, custody, sector policies, depreciation, warranty hold).

## 2026-08-13 — Stock alert product-hierarchy filters

`StockAlertController::index` and `snoozed` use `applyProductHierarchyFilter(..., 'product')` so category/sub/child apply through the alert's product row (`productId` still exact-match).

## 2026-07-19 — getOrCreateStock identity

`StockService::getOrCreateStock` looks up rows by `unique_stock_location_pool` columns only (`productId`, `sectorId`, `batchNo`, `lotNo`, `stockCondition`, `stockPool`), with `lockForUpdate` and unique-violation retry. `expiryDate` is optional payload metadata, not a lookup key (fixes RTV Receive Replacement colliding with existing GRN stock).

## 2026-08-10 — Stage A sector clamp on stock reads

Inventory GETs no longer treat a missing `sectorId` as company-wide for non-admins. Controllers use `SectorFilter` (`resolveManagedSectorIds` / `applyEffectiveSectorIds`) so results are limited to `UserManagesSectors` (optional `user_data_access` intersect). Admin/Super Admin bypass. Details: [ACCESS_CONTROL.md](./ACCESS_CONTROL.md).

## Overview
This batch implements the core Stock Management system including stock records, stock ledger for movement history, stock valuation methods (FIFO, LIFO, Weighted Average), and stock alerts for reorder points.

Current backend note: active stock runtime is sector-based and uses `vendors` for procurement-side related entities. Historical warehouse/bin examples below should be read as sector-scoped planning content unless explicitly updated.

Current optimization notes:

- `GET /api/v2/stock/dashboard` now consolidates the stock dashboard into one page-family endpoint instead of the frontend fanning out across summary, alert, reservation, ledger, valuation, and expiry calls on initial load
- the dashboard summary, pressure, and expiry sections now read from `view_scm_stock_sector_summary`, `view_scm_stock_pressure_points`, and `view_scm_expiring_stock`
- dashboard headline counts for active alerts and reservation exposure no longer undercount when client-side list limits would otherwise truncate the live alert or reservation rows
- stock snapshot-style collection endpoints must remain distinct from stock-detail routes; the live API now constrains generic `/api/v2/stock/{stock}` routes with `whereNumber('stock')` so feeds such as `current-snapshot` cannot be mis-bound as a stock ID

**Phase**: 5 (Inventory Management)  
**Estimated Time**: 3-4 days  
**Dependencies**: Batch 09 (QC & Putaway)

---

## Production posting contract note (May 2026)

Regression refresh date: May 7, 2026.

- `ProductionService::recordOutput` immediately creates finished-goods stock and a `production_in` ledger entry for the good quantity.
- The same `recordOutput` call records raw-material consumption by updating `WorkOrderStock`/`WorkOrderItem`, creating `work_order_stock_movements`, and writing non-live-balance `production_out` ledger rows under the `wip` stock pool.
- `POST /api/v2/work-orders/{workOrder}/complete` finalizes any un-consumed issued material and returns leftover local stock to the source sector.
- `POST /api/v2/production-outputs/{output}/reverse` (or the equivalent work-order output reversal) rolls back finished-goods stock and raw-material consumption using idempotent guardrails.

---

## Stock transfer `accountHeadId` (July 2026)

- `stock_transfers.accountHeadId` is nullable FK → `account_ledger_name.id`.
- Store/update validation: `nullable|integer|exists:account_ledger_name,id` (`StoreTransferRequest` / `UpdateTransferRequest`).
- Do not accept placeholder ids; frontend must load ledgers from `GET /api/v2/acc-ledger-name/selector?companyId=…` (source-sector company).

---

## Checklist

### 1. Database Migrations

#### 1.1 Create stocks Migration
- [ ] Create migration: `php artisan make:migration create_stocks_table --create=stocks`
```php
Schema::create('stocks', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    
    // Quantities
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('reservedQty', 15, 4)->default(0);  // Allocated for orders
    $table->decimal('availableQty', 15, 4)->default(0);  // quantity - reservedQty
    $table->decimal('inTransitQty', 15, 4)->default(0);  // In transfer
    $table->decimal('onOrderQty', 15, 4)->default(0);  // Pending POs
    $table->string('uom')->nullable();
    
    // Lot/Batch Tracking
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->string('serialNo')->nullable();
    $table->date('manufactureDate')->nullable();
    $table->date('expiryDate')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'available',
        'reserved',
        'quarantine',
        'damaged',
        'expired',
        'in_qc'
    ])->default('available');
    
    // Last Activity
    $table->timestamp('lastMovementAt')->nullable();
    $table->string('lastMovementType')->nullable();
    
    $table->timestamps();
    $table->softDeletes();
    
    $table->unique(['productId', 'sectorId', 'batchNo', 'lotNo'], 'unique_stock_location');
    $table->index(['productId', 'sectorId', 'status']);
    $table->index('expiryDate');
});
```

#### 1.2 Create stock_ledgers Migration
- [ ] Create migration: `php artisan make:migration create_stock_ledgers_table --create=stock_ledgers`
```php
Schema::create('stock_ledgers', function (Blueprint $table) {
    $table->id();
    $table->string('referenceNo');  // Document number (GRN, Issue, Transfer, etc.)
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    
    // Transaction Info
    $table->date('transactionDate');
    $table->enum('transactionType', [
        'receive',          // GRN
        'issue',            // Material Issue
        'transfer_in',      // Stock Transfer In
        'transfer_out',     // Stock Transfer Out
        'return_in',        // Return from department
        'return_out',       // Return to vendor
        'adjustment_in',    // Positive adjustment
        'adjustment_out',   // Negative adjustment
        'production_in',    // Production output
        'production_out',   // Raw material consumption
        'wastage',          // Wastage/scrap
        'opening',          // Opening balance
        'disposal',         // Disposal
        'reserved',         // Reservation
        'unreserved'        // Release reservation
    ]);
    
    // Document Reference
    $table->string('documentType')->nullable();  // GRN, Issue, Transfer, etc.
    $table->unsignedBigInteger('documentId')->nullable();
    
    // Quantities
    $table->decimal('inQty', 15, 4)->default(0);
    $table->decimal('outQty', 15, 4)->default(0);
    $table->decimal('balanceQty', 15, 4);  // Running balance
    $table->string('uom')->nullable();
    
    // Cost
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    $table->decimal('balanceValue', 15, 2)->default(0);
    
    // Lot/Batch
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    
    // Related Entities
    $table->foreignId('vendorId')->nullable()->constrained('vendors');
    $table->foreignId('customerId')->nullable()->constrained('customers');
    $table->foreignId('departmentId')->nullable()->constrained('sectors');
    $table->foreignId('projectId')->nullable()->constrained('projects');
    
    $table->text('remarks')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->index(['productId', 'transactionDate']);
    $table->index(['sectorId', 'transactionDate']);
    $table->index(['transactionType', 'transactionDate']);
    $table->index('referenceNo');
});
```

#### 1.3 Create stock_valuations Migration
- [ ] Create migration: `php artisan make:migration create_stock_valuations_table --create=stock_valuations`
```php
Schema::create('stock_valuations', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->date('valuationDate');
    
    // Valuation Method
    $table->enum('method', ['fifo', 'lifo', 'weighted_average', 'standard', 'specific'])->default('weighted_average');
    
    // Current Values
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // FIFO/LIFO Layers (JSON for cost layers)
    $table->json('costLayers')->nullable();
    
    // Standard Costing
    $table->decimal('standardCost', 15, 2)->nullable();
    $table->decimal('variance', 15, 2)->nullable();
    
    // Period Info
    $table->date('periodStart');
    $table->date('periodEnd');
    $table->boolean('isPeriodClosed')->default(false);
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->unique(['productId', 'sectorId', 'valuationDate']);
});
```

#### 1.4 Create stock_alerts Migration
- [ ] Create migration: `php artisan make:migration create_stock_alerts_table --create=stock_alerts`
```php
Schema::create('stock_alerts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->nullable()->constrained('sectors');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->enum('alertType', [
        'low_stock',
        'out_of_stock',
        'overstock',
        'expiring_soon',
        'expired',
        'slow_moving',
        'dead_stock'
    ]);
    
    $table->decimal('currentQty', 15, 4);
    $table->decimal('thresholdQty', 15, 4)->nullable();  // Reorder point
    $table->decimal('reorderQty', 15, 4)->nullable();    // Suggested reorder qty
    $table->date('expiryDate')->nullable();
    $table->integer('daysToExpiry')->nullable();
    
    $table->text('message')->nullable();
    $table->enum('severity', ['low', 'medium', 'high', 'critical'])->default('medium');
    
    $table->enum('status', ['active', 'acknowledged', 'resolved', 'ignored'])->default('active');
    $table->foreignId('acknowledgedBy')->nullable()->constrained('users');
    $table->timestamp('acknowledgedAt')->nullable();
    $table->foreignId('resolvedBy')->nullable()->constrained('users');
    $table->timestamp('resolvedAt')->nullable();
    
    $table->foreignId('createdBy')->nullable()->constrained('users');
    $table->timestamps();
    
    $table->index(['alertType', 'status']);
    $table->index(['productId', 'sectorId', 'status']);
});
```

#### 1.5 Create stock_reservations Migration
- [ ] Create migration: `php artisan make:migration create_stock_reservations_table --create=stock_reservations`
```php
Schema::create('stock_reservations', function (Blueprint $table) {
    $table->id();
    $table->foreignId('stockId')->constrained('stocks');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Document Reference
    $table->string('documentType');  // SalesOrder, WorkOrder, MaterialIssue
    $table->unsignedBigInteger('documentId');
    $table->string('documentNo');
    
    $table->decimal('reservedQty', 15, 4);
    $table->decimal('issuedQty', 15, 4)->default(0);
    $table->decimal('pendingQty', 15, 4);  // reservedQty - issuedQty
    
    $table->enum('status', ['active', 'partially_issued', 'fulfilled', 'cancelled'])->default('active');
    
    $table->date('requiredDate')->nullable();
    $table->text('remarks')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamp('expiresAt')->nullable();
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['documentType', 'documentId']);
    $table->index(['productId', 'status']);
});
```

---

### 2. Models

#### 2.1 Create Stock Model
- [ ] Relationships:
    - `product()`, `sector()`, `company()`
  - `ledgerEntries()`, `reservations()`, `valuation()`
- [ ] Methods:
  - `getAvailableQty()` - Calculate available = qty - reserved
  - `reserve()`, `release()` - Manage reservations
  - `addQty()`, `deductQty()` - Stock adjustments
    - `transfer()` - Move to a different sector
  - `isLowStock()`, `isExpiringSoon()`, `isExpired()`
  - `getExpiringStock()`, `getExpiredStock()` (scopes)

#### 2.2 Create StockLedger Model
- [ ] Relationships:
    - `product()`, `sector()`, `company()`, `stock()`
  - `vendor()`, `customer()`, `department()`, `project()`, `creator()`
- [ ] Methods:
  - `static record()` - Create ledger entry
  - `getDocument()` - Polymorphic document relationship
  - `calculateRunningBalance()`

#### 2.3 Create StockValuation Model
- [ ] Relationships: `product()`, `sector()`, `company()`, `creator()`
- [ ] Methods:
  - `calculateFifo()`, `calculateLifo()`, `calculateWeightedAverage()`
  - `addCostLayer()`, `consumeCostLayer()`
  - `getValuation()`, `closePeriod()`

#### 2.4 Create StockAlert Model
- [ ] Relationships: `product()`, `sector()`, `company()`, `acknowledgedBy()`, `resolvedBy()`
- [ ] Methods:
  - `acknowledge()`, `resolve()`, `ignore()`
  - Static: `generateAlerts()`, `checkLowStock()`, `checkExpiring()`

#### 2.5 Create StockReservation Model
- [ ] Relationships: `stock()`, `product()`, `sector()`, `creator()`
- [ ] Methods:
  - `getDocument()` - Polymorphic
  - `issue()`, `cancel()`, `isExpired()`

---

### 3. Services

#### 3.1 Create StockService
```php
class StockService
{
    // Stock Management
    public function getStock(int $productId, int $sectorId): ?Stock
    // Identity = unique_stock_location_pool:
    // (productId, sectorId, batchNo, lotNo, stockCondition, stockPool).
    // expiryDate is stored on the row but MUST NOT be used for lookup.
    public function getOrCreateStock(array $data): Stock
    public function updateStock(Stock $stock, array $data): Stock
    
    // Quantity Operations
    public function addStock(array $params): Stock  // product, sector, qty, cost, batch, etc.
    public function deductStock(array $params): Stock
    public function transferStock(Stock $stock, int $toSectorId, float $qty): Stock
    public function adjustStock(Stock $stock, float $newQty, string $reason): Stock
    
    // Reservations
    public function reserveStock(Stock $stock, float $qty, string $docType, int $docId): StockReservation
    public function releaseReservation(StockReservation $reservation): void
    public function issueFromReservation(StockReservation $reservation, float $qty): void
    
    // Queries
    public function getStockByProduct(int $productId): Collection
    public function getStockBySector(int $sectorId): Collection
    public function getLowStock(int $companyId): Collection
    public function getExpiringStock(int $days = 30): Collection
    public function getExpiredStock(): Collection
    
    // Reports
    public function getStockSummary(array $filters): Collection
    public function getStockMovementReport(array $filters): Collection
    public function getStockAgingReport(int $sectorId): Collection
}
```

#### 3.2 Create StockLedgerService
```php
class StockLedgerService
{
    // Record Entries
    public function record(array $data): StockLedger
    public function recordReceive(GoodsReceiveNote $grn): Collection
    public function recordIssue(MaterialIssue $issue): Collection
    public function recordTransfer(StockTransfer $transfer): Collection
    public function recordAdjustment(Stock $stock, float $qty, string $type, string $reason): StockLedger
    public function recordOpening(Stock $stock, float $qty, float $cost): StockLedger
    
    // Queries
    public function getLedger(int $productId, ?int $sectorId = null, ?array $dateRange = null): Collection
    public function getByDocument(string $docType, int $docId): Collection
    public function getRunningBalance(int $productId, int $sectorId, \DateTime $asOfDate): float
    
    // Reports
    public function getMovementSummary(array $filters): array
    public function getDailyMovements(int $sectorId, \DateTime $date): Collection
}
```

#### 3.3 Create StockValuationService
```php
class StockValuationService
{
    // Valuation
    public function calculateValuation(int $productId, int $sectorId, string $method): StockValuation
    public function recalculateAll(int $companyId, \DateTime $asOfDate): void
    
    // Methods
    public function calculateFifo(int $productId, int $sectorId): array
    public function calculateLifo(int $productId, int $sectorId): array
    public function calculateWeightedAverage(int $productId, int $sectorId): float
    public function getStandardCost(int $productId): float
    
    // Cost Layers (for FIFO/LIFO)
    public function addCostLayer(int $productId, int $sectorId, float $qty, float $cost, string $ref): void
    public function consumeCostLayer(int $productId, int $sectorId, float $qty, string $method): array
    
    // Reports
    public function getInventoryValuationReport(array $filters): Collection
    public function getPeriodEndValuation(int $companyId, \DateTime $periodEnd): Collection
    public function closePeriod(int $companyId, \DateTime $periodEnd): void
}
```

#### 3.4 Create StockAlertService
```php
class StockAlertService
{
    // Generate Alerts
    public function generateAlerts(int $companyId): Collection
    public function checkLowStock(int $companyId): Collection
    public function checkOutOfStock(int $companyId): Collection
    public function checkOverstock(int $companyId): Collection
    public function checkExpiring(int $companyId, int $days = 30): Collection
    public function checkExpired(int $companyId): Collection
    public function checkSlowMoving(int $companyId, int $days = 90): Collection
    
    // Actions
    public function acknowledge(StockAlert $alert, int $userId): StockAlert
    public function resolve(StockAlert $alert, int $userId): StockAlert
    public function ignore(StockAlert $alert, int $userId): StockAlert
    
    // Notifications
    public function sendAlertNotifications(): void
    public function getAlertRecipients(StockAlert $alert): Collection
    
    // Dashboard
    public function getAlertSummary(int $companyId): array
    public function getActiveAlerts(int $companyId): Collection
}
```

---

### 4. Controllers

#### 4.1 Create StockController
```php
public function index(Request $request)
public function show(Stock $stock)
public function getByProduct(Product $product)
public function getBySector(Sector $sector)

// Stock Operations
public function adjust(AdjustStockRequest $request, Stock $stock)
// Manual Inventory UI: POST /stock/{stock}/adjust — remarks required; referenceNo optional (auto ADJ-…).
// See STOCK_ADJUSTMENT_MANUAL.md (not legacy stock_adjustments / count-adjustments).
public function transfer(TransferStockRequest $request, Stock $stock)

// Reservations
public function reserve(ReserveStockRequest $request, Stock $stock)
public function releaseReservation(StockReservation $reservation)

// Reports
public function summary(Request $request)
public function movement(Request $request)
public function aging(Request $request)
public function lowStock()
public function expiring(Request $request)
public function expired()

// Export
public function export(Request $request)
public function exportLedger(Request $request)
```

#### 4.2 Create StockLedgerController
```php
public function index(Request $request)
public function show(StockLedger $stockLedger)
public function getByProduct(Request $request, Product $product)
public function getBySector(Request $request, Sector $sector)
public function getByDocument(Request $request)
public function dailyMovements(Request $request)
public function export(Request $request)
```

#### 4.3 Create StockValuationController
```php
public function index(Request $request)
public function calculate(CalculateValuationRequest $request)
public function valuationReport(Request $request)
public function closePeriod(ClosePeriodRequest $request)
```

#### 4.4 Create StockAlertController
```php
public function index(Request $request)
public function show(StockAlert $stockAlert)
public function generate(Request $request)
public function acknowledge(StockAlert $stockAlert)
public function resolve(StockAlert $stockAlert)
public function ignore(StockAlert $stockAlert)
public function summary()
public function settings(Request $request)  // Alert thresholds
```

---

### 5. Form Requests

- [ ] AdjustStockRequest
- [ ] TransferStockRequest
- [ ] ReserveStockRequest
- [ ] CalculateValuationRequest
- [ ] ClosePeriodRequest

---

### 6. API Resources

- [ ] StockResource
- [ ] StockLedgerResource
- [ ] StockValuationResource
- [ ] StockAlertResource
- [ ] StockReservationResource
- [ ] StockSummaryResource

---

### 7. Routes

```php
// Stock
Route::prefix('stock')->group(function () {
    Route::get('/', [StockController::class, 'index']);
    Route::get('/reservations', [StockController::class, 'reservations']);
    Route::get('/{stock}', [StockController::class, 'show']);
    Route::get('/product/{product}', [StockController::class, 'getByProduct']);
    Route::get('/sector/{sector}', [StockController::class, 'getBySector']);
    
    Route::post('/{stock}/adjust', [StockController::class, 'adjust']);
    Route::post('/{stock}/transfer', [StockController::class, 'transfer']);
    Route::post('/{stock}/reserve', [StockController::class, 'reserve']);
    Route::delete('/reservations/{reservation}', [StockController::class, 'releaseReservation']);
    
    Route::get('/reports/summary', [StockController::class, 'summary']);
    Route::get('/reports/movement', [StockController::class, 'movement']);
    Route::get('/reports/aging', [StockController::class, 'aging']);
    Route::get('/reports/low-stock', [StockController::class, 'lowStock']);
    Route::get('/reports/expiring', [StockController::class, 'expiring']);
    Route::get('/reports/expired', [StockController::class, 'expired']);
    
    Route::get('/export', [StockController::class, 'export']);
});

// Stock Ledger
Route::prefix('stock-ledger')->group(function () {
    Route::get('/', [StockLedgerController::class, 'index']);
    Route::get('/{stockLedger}', [StockLedgerController::class, 'show']);
    Route::get('/product/{product}', [StockLedgerController::class, 'getByProduct']);
    Route::get('/sector/{sector}', [StockLedgerController::class, 'getBySector']);
    Route::get('/document', [StockLedgerController::class, 'getByDocument']);
    Route::get('/daily-movements', [StockLedgerController::class, 'dailyMovements']);
    Route::get('/export', [StockLedgerController::class, 'export']);
});

// Valuation
Route::prefix('stock-valuation')->group(function () {
    Route::get('/', [StockValuationController::class, 'index']);
    Route::post('/calculate', [StockValuationController::class, 'calculate']);
    Route::get('/report', [StockValuationController::class, 'valuationReport']);
    Route::post('/close-period', [StockValuationController::class, 'closePeriod']);
});

// Alerts
Route::prefix('stock-alerts')->group(function () {
    Route::get('/', [StockAlertController::class, 'index']);
    Route::get('/summary', [StockAlertController::class, 'summary']);
    Route::get('/{stockAlert}', [StockAlertController::class, 'show']);
    Route::post('/generate', [StockAlertController::class, 'generate']);
    Route::post('/{stockAlert}/acknowledge', [StockAlertController::class, 'acknowledge']);
    Route::post('/{stockAlert}/resolve', [StockAlertController::class, 'resolve']);
    Route::post('/{stockAlert}/ignore', [StockAlertController::class, 'ignore']);
    Route::get('/settings', [StockAlertController::class, 'settings']);
});
```

---

### 8. Scheduled Jobs

```php
// app/Console/Kernel.php
protected function schedule(Schedule $schedule)
{
    // Generate stock alerts daily
    $schedule->call(function () {
        app(StockAlertService::class)->generateAlerts(/* all companies */);
    })->dailyAt('06:00');
    
    // Send alert notifications
    $schedule->call(function () {
        app(StockAlertService::class)->sendAlertNotifications();
    })->dailyAt('08:00');
    
    // Recalculate valuations monthly
    $schedule->call(function () {
        app(StockValuationService::class)->recalculateAll(/* params */);
    })->monthlyOn(1, '00:00');
}
```

---

### 9. Permissions

```php
'stock.view', 'stock.view_all', 'stock.adjust', 'stock.transfer', 'stock.reserve',
'stock.reports', 'stock.export',

'stock_ledger.view', 'stock_ledger.export',

'stock_valuation.view', 'stock_valuation.calculate', 'stock_valuation.close_period',

'stock_alert.view', 'stock_alert.generate', 'stock_alert.acknowledge',
'stock_alert.resolve', 'stock_alert.ignore', 'stock_alert.settings',
```

---

### 10. Testing

- [ ] Stock created from putaway
- [ ] Stock ledger entries created
- [ ] Stock adjustments work
- [ ] Stock reservations work
- [ ] FIFO valuation calculation
- [ ] Weighted average calculation
- [ ] Low stock alerts generated
- [ ] Expiring stock alerts
- [ ] Stock transfer between sectors
- [ ] Running balance accurate

---

## Files to Create

```
database/migrations/
├── 2026_01_28_000053_create_stocks_table.php
├── 2026_01_28_000054_create_stock_ledgers_table.php
├── 2026_01_28_000055_create_stock_valuations_table.php
├── 2026_01_28_000056_create_stock_alerts_table.php
└── 2026_01_28_000057_create_stock_reservations_table.php

app/Models/
├── Stock.php
├── StockLedger.php
├── StockValuation.php
├── StockAlert.php
└── StockReservation.php

app/Services/
├── StockService.php
├── StockLedgerService.php
├── StockValuationService.php
└── StockAlertService.php

app/Http/Controllers/Api/
├── StockController.php
├── StockLedgerController.php
├── StockValuationController.php
└── StockAlertController.php
```

---

## Completion Criteria

- [ ] Stock records created
- [ ] Ledger tracks all movements
- [ ] Valuation methods working
- [ ] FIFO cost layers maintained
- [ ] Alerts auto-generated
- [ ] Reservations functional
- [ ] Reports accurate
- [ ] Stock transfer works
- [ ] Scheduled jobs running

---

## Next Batch
After completing this batch, proceed to: **BACKEND_BATCH_11_TRANSFER_ISSUE_RETURN.md**
