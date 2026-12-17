# Backend Implementation - Batch 03: Product & Vendor Master Enhancement

## Overview
This batch enhances the existing Product and Vendor models with additional fields required for the SCM system, including batch tracking, warranty, QC requirements, vendor AVL, and ratings.

Current runtime rule:

- Procurement suppliers must use the `vendors` master.
- `dealers` remains a separate sales-side entity and should not be used as the purchase-side supplier table for new runtime code.

March 29, 2026 follow-up:

- product update validation is now method-sensitive so partial updates no longer inherit create-only required rules for `productName`, `productType`, or `basePrice`
- `ProductResource` now normalizes `brand` into `{ id, name }` plus `brandName`, which keeps live frontend dropdowns and list rendering compatible with both legacy string storage and resolved brand records

April 21, 2026 live runtime follow-up:

- `brands` is now a real SCM master backed by `brands`, `App\Models\Brand`, and `App\Http\Controllers\Api\BrandController`
- migrations `2026_04_21_120000_create_brands_table.php`, `2026_04_21_120100_add_brand_id_to_products_table.php`, and `2026_04_21_120200_scope_brands_to_categories.php` normalize legacy brand strings, persist `products.brandId`, and then scope each brand to a single `brands.categoryId`
- the live contract is now `category -> brand -> product`: brands belong to categories, products keep `brandId`, and product create or update rejects any brand whose `categoryId` does not match the selected `products.categoryId`
- the legacy brand-string fallback remains for compatibility, but any newly resolved brand string now creates or reuses a brand only inside the selected category; create flows require a category-scoped brand assignment
- `GET /api/v2/brands` now accepts `categoryId` for category-scoped reads, and brand create or update requires `categoryId`
- `ProductResource` now exposes `brandId`, `brand`, and `brandName` from the resolved brand relation whenever available, including the brand's owning category context
- the RBAC catalog now includes `brand.create`, `brand.read`, `brand.update`, `brand.delete`, and `brand.print`; after pulling these changes, run `php artisan db:seed --class=PermissionSeeder`

**Phase**: 1 (Foundation & Master Data Enhancement)  
**Estimated Time**: 1-2 days  
**Dependencies**: Batch 01, Batch 02

July 2026 data-entry template:

- Flat product import sheet (operator-core columns + sample DB rows) for Google Sheets / Excel: [`PRODUCT_DATA_ENTRY_SHEET.md`](PRODUCT_DATA_ENTRY_SHEET.md) and [`templates/SCM_Product_Data_Entry_Template.xlsx`](templates/SCM_Product_Data_Entry_Template.xlsx)
- Hierarchy is captured as name columns on each product row (Category → SubCategory → ChildCategory → Brand); programmatic DB import script is a follow-up

July 2026 Vendor List import:

- Bulk upsert of 209 vendors into scm-staging (`company_id=3`): [`VENDOR_DATA_IMPORT.md`](VENDOR_DATA_IMPORT.md), Artisan `scm:import-vendors`, source under [`templates/imports/`](templates/imports/)

July 2026 product hierarchy import + fresh DB:

- Import categories/sub/child/products from Transport live dump + wipe transactional tables: [`PRODUCT_DATA_IMPORT.md`](PRODUCT_DATA_IMPORT.md)

---

## Checklist

### 1. Database Migrations

#### 1.1 Enhance Products Table
- [ ] Create migration: `php artisan make:migration add_scm_fields_to_products_table --table=products`
```php
Schema::table('products', function (Blueprint $table) {
    // Identification
    $table->string('brand')->nullable()->after('productName');
    $table->string('variant')->nullable()->after('brand');
    $table->string('barcode')->nullable()->after('productCode');
    $table->string('qrCode')->nullable()->after('barcode');
    
    // Batch & Tracking
    $table->string('defaultBatchNo')->nullable();
    $table->boolean('hasBatchTracking')->default(false);
    $table->boolean('hasExpiryTracking')->default(false);
    $table->boolean('hasSerialTracking')->default(false);
    $table->integer('shelfLifeDays')->nullable();  // Default shelf life
    
    // Stock Levels
    $table->integer('reorderLevel')->default(0);
    $table->integer('minQuantity')->default(0);
    $table->integer('maxQuantity')->default(0);
    $table->integer('safetyStock')->default(0);
    $table->integer('leadTimeDays')->default(0);
    
    // Quality Control
    $table->boolean('qcRequired')->default(false);
    $table->json('qcParameters')->nullable();  // Default QC checklist
    $table->enum('qcSamplingMethod', ['full', 'random', 'aql', 'skip_lot'])->nullable();
    
    // Storage
    $table->string('storageCondition')->nullable();  // Cold, Dry, Humidity controlled
    $table->decimal('storageTemp', 5, 2)->nullable();  // Required temp (celsius)
    $table->string('handlingInstructions')->nullable();
    
    // Warranty
    $table->integer('warrantyMonths')->default(0);
    $table->json('warrantyPolicy')->nullable();
    $table->boolean('hasWarranty')->default(false);
    
    // Dimensions & Weight (for logistics)
    $table->decimal('weight', 10, 3)->nullable();  // in KG
    $table->string('weightUnit')->default('kg');
    $table->decimal('length', 10, 2)->nullable();  // in CM
    $table->decimal('width', 10, 2)->nullable();
    $table->decimal('height', 10, 2)->nullable();
    $table->string('dimensionUnit')->default('cm');
    
    // Costing
    $table->enum('costingMethod', ['fifo', 'lifo', 'average', 'specific'])->default('average');
    $table->decimal('lastPurchasePrice', 15, 2)->default(0);
    $table->decimal('averagePurchasePrice', 15, 2)->default(0);
    
    // Classification
    $table->enum('abcClass', ['A', 'B', 'C'])->nullable();  // ABC analysis
    $table->boolean('isConsumable')->default(false);
    $table->boolean('isAsset')->default(false);
    $table->boolean('isService')->default(false);
    
    // Vendor Relation
    $table->foreignId('preferredVendorId')->nullable()->constrained('vendors');
    
    // Add indexes
    $table->index('barcode');
    $table->index('brand');
    $table->index('abcClass');
});
```

#### 1.2 Enhance Vendors Table
- [ ] Create migration: `php artisan make:migration add_scm_fields_to_vendors_table --table=vendors`
```php
Schema::table('vendors', function (Blueprint $table) {
    // Vendor Identification
    $table->string('supplierCode')->nullable()->unique()->after('id');
    $table->enum('vendorType', ['manufacturer', 'distributor', 'retailer', 'service', 'importer'])->default('distributor');
    
    // Tax & Compliance
    $table->string('tinNo')->nullable();  // Tax ID
    $table->string('vatNo')->nullable();  // VAT registration
    $table->string('binNo')->nullable();  // Business ID
    $table->string('tradeLicenseNo')->nullable();
    $table->date('tradeLicenseExpiry')->nullable();
    
    // Banking
    $table->json('bankInfo')->nullable();  // Bank accounts array
    /*
    {
        "accounts": [
            {
                "bankName": "...",
                "branchName": "...",
                "accountName": "...",
                "accountNo": "...",
                "routingNo": "...",
                "swiftCode": "...",
                "isPrimary": true
            }
        ]
    }
    */
    
    // Payment Terms
    $table->string('paymentTerms')->nullable();  // Net 30, Net 60, etc.
    $table->integer('paymentTermDays')->default(30);
    $table->decimal('creditLimit', 15, 2)->default(0);
    $table->decimal('currentBalance', 15, 2)->default(0);  // Outstanding payable
    
    // Approval & Rating
    $table->boolean('isApprovedVendor')->default(false);
    $table->date('approvalDate')->nullable();
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->decimal('rating', 3, 2)->default(0);  // 0-5 scale
    $table->integer('totalOrders')->default(0);
    $table->integer('totalDeliveries')->default(0);
    $table->decimal('onTimeDeliveryRate', 5, 2)->default(0);  // Percentage
    $table->decimal('qualityRating', 3, 2)->default(0);  // QC pass rate
    $table->decimal('defectRate', 5, 2)->default(0);  // Percentage
    
    // Lead Time
    $table->integer('averageLeadTime')->default(0);  // Days
    $table->integer('minLeadTime')->nullable();
    $table->integer('maxLeadTime')->nullable();
    
    // Categories/Products
    $table->json('productCategories')->nullable();  // Categories vendor supplies
    $table->boolean('isLocalVendor')->default(true);
    $table->string('countryOfOrigin')->default('BD');
    
    // Contact Enhancements
    $table->string('primaryContactName')->nullable();
    $table->string('primaryContactPhone')->nullable();
    $table->string('primaryContactEmail')->nullable();
    $table->string('salesContactName')->nullable();
    $table->string('salesContactPhone')->nullable();
    $table->string('accountsContactName')->nullable();
    $table->string('accountsContactPhone')->nullable();
    $table->string('website')->nullable();
    
    // Address (enhanced)
    $table->text('billingAddress')->nullable();
    $table->text('shippingAddress')->nullable();
    
    // Notes & Documents
    $table->text('internalNotes')->nullable();
    $table->json('documents')->nullable();  // Registration docs, certificates
    $table->json('certifications')->nullable();  // ISO, etc.
    
    // Add indexes
    $table->index('supplierCode');
    $table->index('isApprovedVendor');
    $table->index('rating');
    $table->index('vendorType');
});
```

#### 1.3 Create Approved Vendor List (AVL) Table
- [ ] Create migration: `php artisan make:migration create_approved_vendor_lists_table --create=approved_vendor_lists`
```php
Schema::create('approved_vendor_lists', function (Blueprint $table) {
    $table->id();
  $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('categoryId')->nullable()->constrained('categories');
    $table->foreignId('productId')->nullable()->constrained('products');
    $table->foreignId('companyId')->constrained('companies');
    $table->date('approvalDate');
    $table->date('expiryDate')->nullable();
    $table->enum('status', ['active', 'suspended', 'expired', 'blacklisted'])->default('active');
    $table->text('reason')->nullable();
    $table->foreignId('approvedBy')->constrained('users');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->unique(['vendorId', 'categoryId', 'productId', 'companyId'], 'avl_unique');
});
```

#### 1.4 Create Vendor Product Prices Table
- [ ] Create migration: `php artisan make:migration create_vendor_product_prices_table --create=vendor_product_prices`
```php
Schema::create('vendor_product_prices', function (Blueprint $table) {
    $table->id();
  $table->foreignId('vendorId')->constrained('vendors');
    $table->foreignId('productId')->constrained('products');
    $table->decimal('unitPrice', 15, 2);
    $table->decimal('minOrderQty', 15, 4)->default(1);
    $table->string('currency')->default('BDT');
    $table->date('effectiveFrom');
    $table->date('effectiveTo')->nullable();
    $table->text('priceBreaks')->nullable();  // JSON: qty ranges with prices
    $table->boolean('isContractPrice')->default(false);
    $table->string('contractNo')->nullable();
    $table->boolean('isActive')->default(true);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    
    $table->index(['vendorId', 'productId', 'isActive']);
});
```

#### 1.5 Create QC Parameters Master Table
- [ ] Create migration: `php artisan make:migration create_qc_parameters_table --create=qc_parameters`
```php
Schema::create('qc_parameters', function (Blueprint $table) {
    $table->id();
    $table->string('parameterCode')->unique();
    $table->string('parameterName');
    $table->string('parameterNameBn')->nullable();
    $table->foreignId('categoryId')->nullable()->constrained('categories');
    $table->foreignId('productId')->nullable()->constrained('products');
    $table->enum('dataType', ['boolean', 'numeric', 'text', 'select', 'range']);
    $table->json('options')->nullable();  // For select type
    $table->decimal('minValue', 15, 4)->nullable();  // For numeric/range
    $table->decimal('maxValue', 15, 4)->nullable();
    $table->string('unit')->nullable();  // measurement unit
    $table->decimal('tolerance', 5, 2)->nullable();  // % tolerance
    $table->boolean('isMandatory')->default(true);
    $table->boolean('failOnOutOfRange')->default(true);
    $table->integer('displayOrder')->default(0);
    $table->boolean('isActive')->default(true);
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

---

### 2. Model Updates

#### 2.1 Update Product Model
- [ ] Add new fillable fields
- [ ] Add new relationships:
  - `preferredVendor()` - belongsTo Vendor
  - `vendorPrices()` - hasMany VendorProductPrice
  - `qcParameters()` - hasMany QcParameter
  - `approvedVendors()` - belongsToMany Vendor through ApprovedVendorList
- [ ] Add new accessors:
  - `getIsLowStockAttribute()` - Check if below reorder level
  - `getIsNearExpiryAttribute()` - Check if has expiring batches
- [ ] Add new methods:
  - `getLatestPurchasePrice($vendorId = null)`
  - `getApprovedVendorList()`
  - `requiresQc()`

#### 2.2 Update Vendor Model
- [ ] Add new fillable fields
- [ ] Add new relationships:
  - `approvedProducts()` - belongsToMany Product through ApprovedVendorList
  - `approvedCategories()` - belongsToMany Category through ApprovedVendorList
  - `productPrices()` - hasMany VendorProductPrice
  - `purchaseOrders()` - hasMany PurchaseOrder (will exist later)
  - `leadTimeHistory()` - hasMany VendorLeadTimeHistory
  - `priceHistory()` - hasMany PurchasePriceHistory
- [ ] Add new accessors:
  - `getOverallRatingAttribute()` - Calculate composite rating
  - `getBankAccountsAttribute()` - Parse bank info JSON
- [ ] Add new methods:
  - `updatePerformanceMetrics()`
  - `calculateRating()`
  - `isApprovedFor($categoryId, $productId = null)`
  - `getAverageLeadTime($months = 12)`

#### 2.3 Create ApprovedVendorList Model
- [ ] Create model: `php artisan make:model ApprovedVendorList`
- [ ] Add relationships:
  - `vendor()` - belongsTo Vendor
  - `category()` - belongsTo Category
  - `product()` - belongsTo Product
  - `company()` - belongsTo Company
  - `approver()` - belongsTo User
- [ ] Add scopes: `scopeActive`, `scopeByVendor`, `scopeByCategory`

#### 2.4 Create VendorProductPrice Model
- [ ] Create model: `php artisan make:model VendorProductPrice`
- [ ] Add relationships:
  - `vendor()` - belongsTo Vendor
  - `product()` - belongsTo Product
- [ ] Add methods:
  - `getPriceForQuantity($qty)` - Apply price breaks
  - `isEffective()` - Check if currently effective

#### 2.5 Create QcParameter Model
- [ ] Create model: `php artisan make:model QcParameter`
- [ ] Add relationships:
  - `category()` - belongsTo Category
  - `product()` - belongsTo Product
- [ ] Add methods:
  - `validateValue($value)` - Check if value is within acceptable range
  - `isWithinTolerance($value)` - Check tolerance

---

### 3. Controllers

#### 3.1 Update ProductController
- [ ] Update `store()` and `update()` to handle new fields
- [ ] Add `getLowStock()` - Get products below reorder level
- [ ] Add `getQcRequired()` - Get products requiring QC
- [ ] Add `getVendorPrices($productId)` - Get all vendor prices

#### 3.2 Update VendorController
- [ ] Update `store()` and `update()` to handle new fields
- [ ] Add `getApprovedVendors()` - Get AVL vendors
- [ ] Add `updateRating($vendorId)` - Recalculate vendor rating
- [ ] Add `getPerformanceReport($vendorId)` - Get performance metrics

#### 3.3 Create ApprovedVendorListController
- [ ] Create controller: `php artisan make:controller Api/ApprovedVendorListController --api`
- [ ] Implement CRUD + `approve()`, `suspend()`, `getByVendor()`, `getByCategory()`

#### 3.4 Create VendorProductPriceController
- [ ] Create controller: `php artisan make:controller Api/VendorProductPriceController --api`
- [ ] Implement CRUD + `getByVendor()`, `getByProduct()`, `getEffective()`

#### 3.5 Create QcParameterController
- [ ] Create controller: `php artisan make:controller Api/QcParameterController --api`
- [ ] Implement CRUD + `getByCategory()`, `getByProduct()`

---

### 4. Form Requests

- [ ] Update StoreProductRequest with new fields
- [ ] Update UpdateProductRequest with new fields
- [ ] Update StoreVendorRequest with new fields
- [ ] Create StoreApprovedVendorListRequest
- [ ] Create StoreVendorProductPriceRequest
- [ ] Create StoreQcParameterRequest

---

### 5. API Resources

- [ ] Update ProductResource to include new fields
- [ ] Update VendorResource to include new fields
- [ ] Create ApprovedVendorListResource
- [ ] Create VendorProductPriceResource
- [ ] Create QcParameterResource
- [ ] Create VendorPerformanceResource (for reports)

---

### 6. Routes

- [ ] Add routes to `routes/api.php`:
```php
// Approved Vendor List (AVL)
Route::apiResource('approved-vendor-list', ApprovedVendorListController::class);
Route::post('approved-vendor-list/{avl}/suspend', [ApprovedVendorListController::class, 'suspend']);
Route::get('approved-vendor-list/vendor/{vendor}', [ApprovedVendorListController::class, 'getByVendor']);
Route::get('approved-vendor-list/category/{category}', [ApprovedVendorListController::class, 'getByCategory']);

// Vendor Product Prices
Route::apiResource('vendor-product-prices', VendorProductPriceController::class);
Route::get('vendor-product-prices/vendor/{vendor}', [VendorProductPriceController::class, 'getByVendor']);
Route::get('vendor-product-prices/product/{product}', [VendorProductPriceController::class, 'getByProduct']);
Route::get('vendor-product-prices/effective', [VendorProductPriceController::class, 'getEffective']);

// QC Parameters
Route::apiResource('qc-parameters', QcParameterController::class)
  ->middlewareFor(['index', 'show'], 'permission:qc_parameter.read')
  ->middlewareFor('store', 'permission:qc_parameter.create')
  ->middlewareFor('update', 'permission:qc_parameter.update')
  ->middlewareFor('destroy', 'permission:qc_parameter.delete');
Route::get('qc-parameters/category/{category}', [QcParameterController::class, 'getByCategory']);
Route::get('qc-parameters/product/{product}', [QcParameterController::class, 'getByProduct']);

// Brands
Route::apiResource('brands', BrandController::class)
  ->middlewareFor(['index', 'show'], 'permission:brand.read')
  ->middlewareFor('store', 'permission:brand.create')
  ->middlewareFor('update', 'permission:brand.update')
  ->middlewareFor('destroy', 'permission:brand.delete');

// Vendor Performance (additional endpoints)
Route::get('vendors/{vendor}/performance', [VendorController::class, 'getPerformanceReport']);
Route::post('vendors/{vendor}/update-rating', [VendorController::class, 'updateRating']);

// Product Low Stock
Route::get('products/low-stock', [ProductController::class, 'getLowStock']);
Route::get('products/qc-required', [ProductController::class, 'getQcRequired']);
```

---

### 7. Services

#### 7.1 Create VendorRatingService
- [ ] Create service: `app/Services/VendorRatingService.php`
- [ ] Implement methods:
  - `calculateOverallRating($vendorId)` - Calculate composite rating
  - `updateDeliveryMetrics($vendorId)` - Update on-time delivery rate
  - `updateQualityMetrics($vendorId)` - Update quality/defect rate
  - `getPerformanceTrend($vendorId, $months)` - Get performance over time

#### 7.2 Create ProductStockService
- [ ] Create service: `app/Services/ProductStockService.php`
- [ ] Implement methods:
  - `getLowStockProducts()` - Products below reorder level
  - `getSafetyStockBreaches()` - Products below safety stock
  - `getNearExpiryProducts($days)` - Products expiring soon

---

### 8. Seeders

#### 8.1 Update ProductSeeder
- [ ] Add sample products with new SCM fields

#### 8.2 Update VendorSeeder
- [ ] Add sample vendors with new fields
- [ ] Include the 90 Layer Vendors from requirements (as seed data)

#### 8.3 Create QcParameterSeeder
- [ ] Add common QC parameters:
  - Visual Inspection (boolean)
  - Weight Check (numeric with tolerance)
  - Dimension Check (numeric with min/max)
  - Packaging Condition (select: good/acceptable/damaged)
  - Temperature (numeric for cold chain items)
  - Expiry Date Valid (boolean)

---

### 9. Permissions

- [ ] Add new permissions:
```php
// AVL Management
'avl.view', 'avl.create', 'avl.edit', 'avl.delete', 'avl.approve', 'avl.suspend',

// Vendor Prices
'vendor_price.view', 'vendor_price.create', 'vendor_price.edit', 'vendor_price.delete',

// QC Parameters
'qc_parameter.view', 'qc_parameter.create', 'qc_parameter.edit', 'qc_parameter.delete',

// Brands
'brand.read', 'brand.create', 'brand.update', 'brand.delete', 'brand.print',

// Vendor Rating
'vendor_rating.view', 'vendor_rating.update',
```

---

### 10. Events & Listeners (Optional)

#### 10.1 Create VendorApproved Event
- [ ] Trigger when vendor added to AVL

#### 10.2 Create LowStockAlert Event
- [ ] Trigger when stock falls below reorder level

---

### 11. Testing

- [ ] Test product creation with new fields
- [ ] Test vendor creation with new fields
- [ ] Test AVL CRUD operations
- [ ] Test vendor product price calculation
- [ ] Test QC parameter validation logic
- [ ] Test vendor rating calculation
- [ ] Test low stock query

---

## Files to Create/Modify

### New Files:
```
database/migrations/
├── 2026_01_28_000018_add_scm_fields_to_products_table.php
├── 2026_01_28_000019_add_scm_fields_to_vendors_table.php
├── 2026_01_28_000020_create_approved_vendor_lists_table.php
├── 2026_01_28_000021_create_vendor_product_prices_table.php
├── 2026_01_28_000022_create_qc_parameters_table.php
├── 2026_04_21_120000_create_brands_table.php
└── 2026_04_21_120100_add_brand_id_to_products_table.php

app/Models/
├── Brand.php
├── ApprovedVendorList.php
├── VendorProductPrice.php
└── QcParameter.php

app/Http/Controllers/Api/
├── BrandController.php
├── ApprovedVendorListController.php
├── VendorProductPriceController.php
└── QcParameterController.php

app/Services/
├── VendorRatingService.php
└── ProductStockService.php

app/Http/Requests/
├── StoreApprovedVendorListRequest.php
├── StoreVendorProductPriceRequest.php
└── StoreQcParameterRequest.php

app/Http/Resources/
├── ApprovedVendorListResource.php
├── VendorProductPriceResource.php
├── QcParameterResource.php
└── VendorPerformanceResource.php
```

### Files to Modify:
```
app/Models/Product.php (add new fields and relationships)
app/Models/Vendor.php (add new fields and relationships)
app/Http/Controllers/Api/ProductController.php (add new methods)
app/Http/Controllers/Api/VendorController.php (add new methods)
app/Http/Requests/StoreProductRequest.php (add new validation)
app/Http/Requests/StoreVendorRequest.php (add new validation)
app/Http/Resources/ProductResource.php (add new fields)
app/Http/Resources/VendorResource.php (add new fields)
routes/api.php (add new routes)
database/seeders/PermissionSeeder.php (add new permissions)
```

---

## Completion Criteria

- [ ] Products have all new SCM fields
- [ ] Vendors have all new fields (TIN, VAT, bank info, rating, etc.)
- [x] Brand master works through `brands`, and products resolve brand IDs plus backward-compatible brand strings
- [ ] AVL system works (approve/suspend vendors)
- [ ] Vendor product prices work with price breaks
- [ ] QC parameters can be defined per category/product
- [ ] Vendor rating calculation works
- [ ] Low stock query returns correct products
- [ ] All API endpoints tested

---

## Next Batch
After completing this batch, proceed to: **BACKEND_BATCH_04_PRODUCT_REQUEST.md**

---

## 2026-09-07 � Sales vendor payable ledger sync

- Creating or updating a vendor (POST/PUT /api/v2/vendors) now best-effort pushes a vendor payable ledger to the SCM Accounts (sales) app through `SalesVendorLedgerSyncService` + `SalesVendorLedgerClient` (POST /api/sales-to-scm/vendor-ledger[/vendorId], payload `vendorId`/`vendorCode`/`vendorName`/`openingBalance`). No `companyId` is sent — vendor ledgers are not tied to any sales company, and `vendorName` is sent as `display_name(vendor_code)` so the sales grid shows `Name(CODE)`.
- New `vendors` columns: `opening_balance` (decimal, default 0), `sales_ledger_id`, `sales_synced_at` � migration `2026_09_07_000000_add_sales_ledger_columns_to_vendors_table.php`.
- `StoreVendorRequest` / `UpdateVendorRequest` accept `opening_balance`; `VendorResource` exposes it plus the sync tracking fields.
- The vendor response includes a top-level `sales_sync` result block; sync failures never roll back the vendor save (logged + surfaced to the UI).
- Update calls fall back to create on sales-side 404 so pre-integration vendors self-heal; `php artisan scm:sync-vendors-to-sales` backfills all vendors (--dry-run, `--vendor=`, `--company=`). Migration `2026_09_07_010000_dispatch_vendor_sales_ledger_backfill` additionally fans the full backfill out onto the `database` queue (one `SyncVendorToSalesLedgerJob` per vendor) so the server auto-syncs every vendor on the next `main` deploy with no .env or scheduler dependency.
- Env vars are optional - code defaults carry the production URL so the server needs no .env update (`SALES_API_BASE_URL`, `SALES_API_TIMEOUT`); disable only via `SALES_SYNC_ENABLED=false`. See [INTEGRATION_SALES_VENDOR_LEDGER.md](INTEGRATION_SALES_VENDOR_LEDGER.md).
- 2026-09-15: `opening_balance` accepts negative values end-to-end (sales `SalesToScmController` `min:0` removed) and is now set-once — `VendorService::updateVendor` silently keeps a non-zero stored value; the vendor form makes the input read-only once non-zero.

