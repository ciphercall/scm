# Backend Implementation - Batch 12: Wastage, Disposal, Vendor Return & Warranty Module

## 2026-08-15 — Index item eager-loads for expanded print

- `RepairOrderController::index` eager-loads `items.product` and `items.unit` so the Repair Order Print Report can render every line without N+1.
- `ScrapSaleController::index` eager-loads `items.product` and `items.unit`.
- `WastageController::index` eager-loads `items.product` (`WastageItem` stores UOM as a field).
- `VendorReturnController::index` already loaded `items.product` and `items.unit`; no change.

## 2026-08-13 — Wastage index product-hierarchy filters

`WastageController::index` applies `applyProductHierarchyFilter(..., 'items.product')` in addition to existing `sectorId` / `wastageType`.

## Overview
This batch implements Wastage recording, Disposal management, Return to Vendor (for defective goods), and Warranty tracking including warranty claims. These modules handle non-standard inventory movements and vendor accountability.

Current backend note: active inventory scope is sector-based and procurement-side supplier references must target `vendors`. The key schema snippets below have been normalized to the current runtime model.

## Current runtime status

Verified on May 21, 2026:

- vendor return approve resolves sector stock by **batch** when `vendor_return_items.batchNo` is set; otherwise FIFO among rows with sufficient `getAvailableQty()` (fixes wrong-row deduction when multiple batch rows exist)
- `StockService::removeStock` availability guard uses `getAvailableQty()` (`quantity - reservedQty`) for consistency with RTV validation
- regression: `php artisan test --filter=VendorReturnStockLedger` and `test_vendor_return_approval_deducts_stock`; ledger contract in [VENDOR_RETURN_STOCK_LEDGER.md](VENDOR_RETURN_STOCK_LEDGER.md)

Verified on March 25, 2026:

- wastage items now bind to sector stock rows and approval deducts stock through `stocks.quantity` and `stocks.availableQty`
- wastage submit/approve/cancel and disposal create/submit/approve/complete now enforce workflow-state validation and return `422` validation payloads for invalid transitions
- disposal completion now updates linked wastage records to `disposed` and creates a matching write-off record with recovery and loss values
- vendor return workflow guards are now enforced for submit, approve, ship, vendor receipt, credit-note resolution, close, and cancel
- vendor return **approve** posts stock and ledger through `StockService::removeStock` (`return_out`, idempotent `sourceKey` per line) — see [VENDOR_RETURN_STOCK_LEDGER.md](VENDOR_RETURN_STOCK_LEDGER.md)
- vendor return and warranty `vendorId` validation is aligned to the canonical `vendors` table rather than legacy dealer references
- warranty claim create, submit, acknowledge, complete, and reject now enforce state transitions and update warranty claim totals
- regression coverage added in `tests/Feature/Batch12WorkflowHardeningTest.php` and `tests/Feature/Batch12ApiTransitionGuardTest.php`

Warranty hardening (post-batch 12):

- warranty and warranty-claim route ordering fixed: `/reports/expiring`, `/reports/analytics`, `/by-serial`, and `/product/{product}` are now defined BEFORE `/{warranty}` to prevent the wildcard route from capturing them as a warranty ID
- permission middleware applied to all 19 warranty and warranty-claim routes (`warranty.read|create|update|approve|print` and `warranty_claim.read|create|update|approve`)
- `WarrantyController@index`: search filter added — queries `serialNo`, `batchNo`, `assetTag`, product name, and vendor name via `ilike`
- `WarrantyController@show`: expanded eager loading to include `company`, `purchaseOrder`, `grn`, `claims`, and `creator` alongside `product` and `vendor`
- `WarrantyController@store`: `companyId` is now nullable and auto-derived from the product's `companyId` when not supplied
- `WarrantyController@claimsIndex`: now paginated (was `->get()`) and returns `{ items, meta }` with a search filter

Latest focused verification:

- `./vendor/bin/phpunit tests/Feature/Batch12WorkflowHardeningTest.php tests/Feature/Batch12ApiTransitionGuardTest.php`
- Result: `OK (7 tests, 32 assertions)` inside the live PHP container

Route security hardening (post-batch 23):

- All 16 wastage routes now have `permission:wastage.*` middleware (were unprotected)
- All 16 disposal routes now have `permission:disposal.*` middleware (were unprotected)
- All 19 vendor return routes now have `permission:vendor_return.*` middleware (were unprotected)
- `WastageController@store` and `DisposalController@store`: `companyId` no longer required in request; derived from `Sector::findOrFail($request->sectorId)->companyId`
- `VendorReturnController@store` / `update`: `companyId` is derived from the selected sector; `grnId` is accepted as an optional source reference and `show()` now eager-loads the linked GRN with items for frontend prefill
- Wastage records now preserve the selected quarantine source through the existing `referenceType` / `referenceId` columns using `App\\Models\\QuarantineEntry`

April 5, 2026 vendor-return and warranty follow-up:

- `VendorReturnController@store` / `update` responses now refresh with `vendor`, `sector`, `company`, `grn.items.product`, `creator`, and `approvedByUser` so the frontend gets the same relation-complete payload after save that it gets on detail fetch.
- `WarrantyController@index` and `claimsIndex()` now search vendor `display_name`, `legal_name`, and `vendor_code` instead of the stale `name` field assumption.
- Warranty-claim list, detail, create, update, submit, acknowledge, complete, and reject responses now consistently eager-load `creator` plus the related `warranty.product` and `warranty.vendor` context.
- Focused regression coverage was added for vendor-return show payload prefill (`test_vendor_return_show_includes_grn_items_for_form_prefill`) and warranty-claim vendor display-name search (`test_warranty_claim_index_search_matches_vendor_display_name`) in `tests/Feature/Batch12ApiTransitionGuardTest.php`.

July 2026 vendor-return GRN discovery follow-up:

- `GET /api/v2/grn` (`GoodsReceiveNoteController@index`) now honors `sectorId` and `vendorId` on parent GRNs and on child chunk GRNs, matching the vendor-return create form query contract.
- `batchNo` and `lotNo` filters now search both parent `items` and `chunks.items` (previously chunk-only for those two fields).
- Regression coverage: `tests/Feature/GoodsReceiveNoteIndexFilterTest.php` (`php artisan test --filter=GoodsReceiveNoteIndexFilter`).

April 18, 2026 quick-action completion follow-up:

- Warranties now expose `POST /api/v2/warranties/{warranty}/transfer` for the live index modal instead of relying on a generic update call.
- Warranty transfer validates `name`, accepts optional `contact` and `remarks`, updates active warranties to `transferred`, and appends a concise transfer summary into warranty remarks.
- Warranty claims now expose `POST /api/v2/warranty-claims/{warrantyClaim}/cancel`; cancel requires remarks and is blocked once a claim is already completed.
- Focused transition coverage exists for the new transfer and claim-cancel endpoints in `tests/Feature/Batch12ApiTransitionGuardTest.php`.

**Phase**: 5 (Inventory Management) & 6 (Advanced Features)  
**Estimated Time**: 2-3 days  
**Dependencies**: Batch 11 (Transfer, Issue, Return)

---

## Checklist

### 1. Database Migrations

#### 1.1 Create wastages Migration
- [ ] Create migration: `php artisan make:migration create_wastages_table --create=wastages`
```php
Schema::create('wastages', function (Blueprint $table) {
    $table->id();
    $table->string('wastageNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    $table->date('wastageDate');
    
    // Type & Reason
    $table->enum('wastageType', [
        'expired',
        'damaged',
        'spoilage',
        'obsolete',
        'production_waste',
        'handling_damage',
        'natural_loss',
        'other'
    ]);
    
    $table->string('reason')->nullable();
    $table->text('description')->nullable();
    
    // Reference (optional - if from production, QC, etc.)
    $table->string('referenceType')->nullable();
    $table->unsignedBigInteger('referenceId')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Accountability
    $table->foreignId('responsibleUserId')->nullable()->constrained('users');
    $table->foreignId('departmentId')->nullable()->constrained('sectors');
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'pending_disposal',
        'disposed',
        'cancelled'
    ])->default('draft');
    
    // Attachments
    $table->json('photos')->nullable();
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['wastageType', 'wastageDate']);
});
```

#### 1.2 Create wastage_items Migration
- [ ] Create migration: `php artisan make:migration create_wastage_items_table --create=wastage_items`
```php
Schema::create('wastage_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('wastageId')->constrained('wastages')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('stockId')->nullable()->constrained('stocks');
    $table->foreignId('binId')->nullable()->constrained('bin_locations');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitCost', 15, 2)->default(0);
    $table->decimal('totalCost', 15, 2)->default(0);
    
    // Batch/Lot
    $table->string('batchNo')->nullable();
    $table->string('lotNo')->nullable();
    $table->date('expiryDate')->nullable();
    
    $table->enum('condition', [
        'expired',
        'damaged',
        'spoiled',
        'obsolete'
    ])->nullable();
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

#### 1.3 Create disposals Migration
- [ ] Create migration: `php artisan make:migration create_disposals_table --create=disposals`
```php
Schema::create('disposals', function (Blueprint $table) {
    $table->id();
    $table->string('disposalNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    
    // Link to Wastage (optional)
    $table->foreignId('wastageId')->nullable()->constrained('wastages');
    
    $table->date('disposalDate');
    
    // Disposal Method
    $table->enum('disposalMethod', [
        'scrap_sale',
        'destruction',
        'donation',
        'recycling',
        'auction',
        'write_off',
        'other'
    ]);
    
    $table->text('description')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('originalValue', 15, 2)->default(0);  // Book value
    $table->decimal('recoveryValue', 15, 2)->default(0);  // Scrap sale value
    $table->decimal('lossValue', 15, 2)->default(0);      // Write-off amount
    
    // Disposal Party (if sold)
    $table->string('disposedTo')->nullable();  // Buyer/Scrap dealer
    $table->string('disposedToContact')->nullable();
    $table->string('invoiceNo')->nullable();
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'in_progress',
        'completed',
        'cancelled'
    ])->default('draft');
    
    // Attachments
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    // Completion
    $table->foreignId('completedBy')->nullable()->constrained('users');
    $table->timestamp('completedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
});
```

#### 1.4 Create disposal_items Migration
- [ ] Create migration: `php artisan make:migration create_disposal_items_table --create=disposal_items`
```php
Schema::create('disposal_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('disposalId')->constrained('disposals')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('wastageItemId')->nullable()->constrained('wastage_items');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('bookValue', 15, 2)->default(0);
    $table->decimal('recoveryValue', 15, 2)->default(0);
    
    $table->string('batchNo')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

#### 1.5 Create vendor_returns Migration
- [ ] Create migration: `php artisan make:migration create_vendor_returns_table --create=vendor_returns`
```php
Schema::create('vendor_returns', function (Blueprint $table) {
    $table->id();
    $table->string('returnNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('sectorId')->constrained('sectors');
    $table->foreignId('vendorId')->constrained('vendors');
    
    // Reference
    $table->foreignId('poId')->nullable()->constrained('purchase_orders');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    $table->foreignId('qcInspectionId')->nullable()->constrained('qc_inspections');
    
    $table->date('returnDate');
    
    // Return Reason
    $table->enum('returnReason', [
        'defective',
        'damaged',
        'wrong_item',
        'excess_quantity',
        'quality_issue',
        'warranty_claim',
        'other'
    ]);
    
    $table->text('description')->nullable();
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    // Status
    $table->enum('status', [
        'draft',
        'pending_approval',
        'approved',
        'pending_pickup',
        'shipped',
        'received_by_vendor',
        'credit_received',
        'replacement_received',
        'closed',
        'cancelled'
    ])->default('draft');
    
    // Resolution
    $table->enum('expectedResolution', [
        'credit_note',
        'replacement',
        'refund',
        'repair'
    ])->nullable();
    
    $table->enum('actualResolution', [
        'credit_note',
        'replacement',
        'refund',
        'repair',
        'rejected_by_vendor'
    ])->nullable();
    
    // Credit Note Link
    $table->foreignId('creditNoteId')->nullable()->constrained('credit_notes');
    
    // Shipping
    $table->string('shipmentMethod')->nullable();
    $table->string('trackingNo')->nullable();
    $table->date('shipmentDate')->nullable();
    $table->date('vendorReceivedDate')->nullable();
    
    // Attachments
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    $table->text('vendorRemarks')->nullable();
    
    // Approval
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
    $table->index(['vendorId', 'status']);
});
```

#### 1.6 Create vendor_return_items Migration
- [ ] Create migration: `php artisan make:migration create_vendor_return_items_table --create=vendor_return_items`
```php
Schema::create('vendor_return_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('returnId')->constrained('vendor_returns')->onDelete('cascade');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('grnItemId')->nullable()->constrained('grn_items');
    $table->foreignId('poItemId')->nullable()->constrained('purchase_order_items');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitPrice', 15, 2)->default(0);
    $table->decimal('totalValue', 15, 2)->default(0);
    
    $table->string('batchNo')->nullable();
    $table->string('serialNo')->nullable();
    
    $table->string('defectDescription')->nullable();
    
    $table->enum('status', [
        'pending',
        'returned',
        'credited',
        'replaced',
        'rejected'
    ])->default('pending');
    
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

#### 1.7 Create warranties Migration
- [ ] Create migration: `php artisan make:migration create_warranties_table --create=warranties`
```php
Schema::create('warranties', function (Blueprint $table) {
    $table->id();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('productId')->constrained('products');
    $table->foreignId('vendorId')->constrained('vendors');
    
    // Reference
    $table->foreignId('poId')->nullable()->constrained('purchase_orders');
    $table->foreignId('grnId')->nullable()->constrained('goods_receive_notes');
    
    // Item Identification
    $table->string('serialNo')->nullable();
    $table->string('batchNo')->nullable();
    $table->string('assetTag')->nullable();  // If it's a fixed asset
    
    // Warranty Period
    $table->date('purchaseDate');
    $table->date('warrantyStartDate');
    $table->date('warrantyEndDate');
    $table->integer('warrantyMonths');
    
    // Coverage
    $table->enum('warrantyType', [
        'manufacturer',
        'vendor',
        'extended',
        'service_contract'
    ])->default('manufacturer');
    
    $table->json('coverageDetails')->nullable();  // What's covered
    $table->json('exclusions')->nullable();  // What's not covered
    $table->text('terms')->nullable();
    
    // Contact
    $table->string('vendorContact')->nullable();
    $table->string('serviceCenter')->nullable();
    $table->string('serviceCenterPhone')->nullable();
    
    // Status
    $table->enum('status', [
        'active',
        'expired',
        'voided',
        'transferred'
    ])->default('active');
    
    // Documents
    $table->json('warrantyDocuments')->nullable();
    $table->text('remarks')->nullable();
    
    // Tracking
    $table->integer('totalClaims')->default(0);
    $table->decimal('totalClaimValue', 15, 2)->default(0);
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['productId', 'status']);
    $table->index(['vendorId', 'warrantyEndDate']);
    $table->index('warrantyEndDate');
});
```

#### 1.8 Create scrap_buyers Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_scrap_buyers_table --create=scrap_buyers`
```php
Schema::create('scrap_buyers', function (Blueprint $table) {
    $table->id();
    $table->string('buyerCode')->unique();
    $table->string('buyerName');
    $table->string('contactPerson')->nullable();
    $table->string('phone')->nullable();
    $table->string('email')->nullable();
    $table->text('address')->nullable();
    $table->string('tinNo')->nullable();
    $table->string('vatNo')->nullable();
    $table->json('bankDetails')->nullable();
    $table->enum('status', ['active', 'inactive'])->default('active');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

#### 1.9 Create scrap_sales Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_scrap_sales_table --create=scrap_sales`
```php
Schema::create('scrap_sales', function (Blueprint $table) {
    $table->id();
    $table->string('saleNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    $table->foreignId('disposalId')->constrained('disposals');
    $table->foreignId('buyerId')->constrained('scrap_buyers');
    
    $table->date('saleDate');
    
    // Summary
    $table->integer('totalItems')->default(0);
    $table->decimal('totalQty', 15, 4)->default(0);
    $table->decimal('totalAmount', 15, 2)->default(0);
    $table->decimal('receivedAmount', 15, 2)->default(0);
    $table->decimal('pendingAmount', 15, 2)->default(0);
    
    $table->enum('paymentStatus', ['pending', 'partial', 'paid'])->default('pending');
    $table->enum('status', ['draft', 'confirmed', 'delivered', 'paid', 'cancelled'])->default('draft');
    
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
});
```

#### 1.10 Create scrap_sale_items Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_scrap_sale_items_table --create=scrap_sale_items`
```php
Schema::create('scrap_sale_items', function (Blueprint $table) {
    $table->id();
    $table->foreignId('scrapSaleId')->constrained('scrap_sales')->onDelete('cascade');
    $table->foreignId('disposalItemId')->nullable()->constrained('disposal_items');
    $table->foreignId('productId')->constrained('products');
    
    $table->decimal('quantity', 15, 4);
    $table->string('uom')->nullable();
    $table->decimal('unitPrice', 15, 2)->default(0);
    $table->decimal('totalAmount', 15, 2)->default(0);
    
    $table->string('batchNo')->nullable();
    $table->text('remarks')->nullable();
    $table->timestamps();
});
```

#### 1.11 Create write_offs Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_write_offs_table --create=write_offs`
```php
Schema::create('write_offs', function (Blueprint $table) {
    $table->id();
    $table->string('writeOffNo')->unique();
    $table->foreignId('companyId')->constrained('companies');
    
    $table->enum('writeOffType', ['product', 'asset', 'inventory_adjustment']);
    
    // Link to source
    $table->foreignId('disposalId')->nullable()->constrained('disposals');
    $table->foreignId('wastageId')->nullable()->constrained('wastages');
    $table->foreignId('productId')->nullable()->constrained('products');
    
    $table->date('writeOffDate');
    
    // Values
    $table->decimal('quantity', 15, 4)->default(0);
    $table->decimal('bookValue', 15, 2)->default(0);
    $table->decimal('recoveredValue', 15, 2)->default(0);
    $table->decimal('writeOffAmount', 15, 2)->default(0);
    
    $table->text('reason');
    
    // Accounting
    $table->foreignId('journalEntryId')->nullable();  // Link to accounting entry
    $table->boolean('isPosted')->default(false);
    
    $table->enum('status', ['draft', 'pending_approval', 'approved', 'posted', 'cancelled'])->default('draft');
    
    $table->foreignId('approvedBy')->nullable()->constrained('users');
    $table->timestamp('approvedAt')->nullable();
    $table->foreignId('createdBy')->constrained('users');
    $table->text('remarks')->nullable();
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['status', 'companyId']);
});
```

#### 1.12 Create disposal_certificates Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_disposal_certificates_table --create=disposal_certificates`
```php
Schema::create('disposal_certificates', function (Blueprint $table) {
    $table->id();
    $table->string('certificateNo')->unique();
    $table->foreignId('disposalId')->constrained('disposals');
    
    $table->date('certificateDate');
    $table->text('certificateDetails');
    
    $table->enum('disposalMethod', ['sold', 'destroyed', 'donated', 'auctioned', 'recycled']);
    
    // Witnesses
    $table->string('witnessName')->nullable();
    $table->string('witnessDesignation')->nullable();
    $table->string('witnessSignature')->nullable();
    
    // Secondary Witness
    $table->string('witness2Name')->nullable();
    $table->string('witness2Designation')->nullable();
    $table->string('witness2Signature')->nullable();
    
    $table->json('signatures')->nullable();  // Digital signature details
    $table->json('attachments')->nullable();  // Photos, documents
    
    $table->foreignId('issuedBy')->constrained('users');
    $table->timestamps();
    
    $table->index('disposalId');
});
```

#### 1.13 Create service_centers Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_service_centers_table --create=service_centers`
```php
Schema::create('service_centers', function (Blueprint $table) {
    $table->id();
    $table->string('centerCode')->unique();
    $table->string('centerName');
    $table->foreignId('vendorId')->nullable()->constrained('vendors');  // If vendor-specific
    
    $table->string('contactPerson')->nullable();
    $table->string('phone')->nullable();
    $table->string('email')->nullable();
    $table->text('address')->nullable();
    $table->string('city')->nullable();
    $table->string('country')->nullable();
    
    // Service Types
    $table->json('serviceTypes')->nullable();  // ['repair', 'replacement', etc.]
    $table->json('productCategories')->nullable();  // Categories they service
    
    $table->decimal('averageTurnaround', 5, 2)->nullable();  // Days
    $table->decimal('rating', 3, 2)->default(0);  // 0-5 rating
    
    $table->enum('status', ['active', 'inactive'])->default('active');
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
});
```

#### 1.14 Create warranty_replacements Migration (ADDED - Missing from original)
- [ ] Create migration: `php artisan make:migration create_warranty_replacements_table --create=warranty_replacements`
```php
Schema::create('warranty_replacements', function (Blueprint $table) {
    $table->id();
    $table->string('replacementNo')->unique();
    $table->foreignId('warrantyClaimId')->constrained('warranty_claims');
    $table->foreignId('warrantyId')->constrained('warranties');
    $table->foreignId('companyId')->constrained('companies');
    
    // Original Item
    $table->foreignId('originalProductId')->constrained('products');
    $table->string('originalSerialNo')->nullable();
    $table->string('originalBatchNo')->nullable();
    
    // Replacement Item
    $table->foreignId('replacementProductId')->constrained('products');
    $table->string('replacementSerialNo')->nullable();
    $table->string('replacementBatchNo')->nullable();
    
    $table->date('replacementDate');
    
    // New Warranty (if applicable)
    $table->boolean('hasNewWarranty')->default(false);
    $table->foreignId('newWarrantyId')->nullable()->constrained('warranties');
    
    $table->enum('status', [
        'pending',
        'shipped_to_vendor',
        'received_replacement',
        'completed'
    ])->default('pending');
    
    $table->text('remarks')->nullable();
    $table->foreignId('processedBy')->nullable()->constrained('users');
    $table->timestamps();
    
    $table->index('warrantyClaimId');
});
```

#### 1.15 Create warranty_claims Migration
- [ ] Create migration: `php artisan make:migration create_warranty_claims_table --create=warranty_claims`
```php
Schema::create('warranty_claims', function (Blueprint $table) {
    $table->id();
    $table->string('claimNo')->unique();
    $table->foreignId('warrantyId')->constrained('warranties');
    $table->foreignId('companyId')->constrained('companies');
    
    $table->date('claimDate');
    
    // Issue Details
    $table->string('issueTitle');
    $table->text('issueDescription');
    $table->date('issueOccurredDate')->nullable();
    
    // Claim Type
    $table->enum('claimType', [
        'repair',
        'replacement',
        'refund',
        'service'
    ]);
    
    // Status
    $table->enum('status', [
        'draft',
        'submitted',
        'acknowledged',
        'in_process',
        'completed',
        'rejected',
        'cancelled'
    ])->default('draft');
    
    // Vendor Response
    $table->string('vendorTicketNo')->nullable();
    $table->date('acknowledgedDate')->nullable();
    $table->date('expectedResolutionDate')->nullable();
    $table->date('actualResolutionDate')->nullable();
    
    // Resolution
    $table->enum('resolution', [
        'repaired',
        'replaced',
        'refunded',
        'rejected',
        'pending'
    ])->nullable();
    
    $table->text('resolutionDetails')->nullable();
    $table->decimal('claimAmount', 15, 2)->default(0);
    $table->decimal('approvedAmount', 15, 2)->default(0);
    
    // Shipping (if item sent for repair)
    $table->string('shippingMethod')->nullable();
    $table->string('trackingNo')->nullable();
    $table->date('sentDate')->nullable();
    $table->date('receivedBackDate')->nullable();
    
    // Documents
    $table->json('photos')->nullable();
    $table->json('attachments')->nullable();
    $table->text('remarks')->nullable();
    $table->text('vendorRemarks')->nullable();
    
    $table->foreignId('createdBy')->constrained('users');
    $table->timestamps();
    $table->softDeletes();
    
    $table->index(['warrantyId', 'status']);
    $table->index(['status', 'companyId']);
});
```

---

### 2. Models

#### 2.1 Create Wastage Model
- [ ] Relationships:
    - `company()`, `sector()`, `items()`, `disposal()`
  - `responsibleUser()`, `department()`, `approvedBy()`, `creator()`
- [ ] Methods:
  - `generateWastageNo()`, `submit()`, `approve()`, `cancel()`
  - `calculateTotals()`, `getReference()` (polymorphic)

#### 2.2 Create WastageItem Model
- [ ] Relationships: `wastage()`, `product()`, `stock()`, `bin()`
- [ ] Methods: `calculateValue()`, `deductStock()`

#### 2.3 Create Disposal Model
- [ ] Relationships:
    - `company()`, `sector()`, `wastage()`, `items()`
  - `approvedBy()`, `completedBy()`, `creator()`
- [ ] Methods:
  - `generateDisposalNo()`, `submit()`, `approve()`, `complete()`, `cancel()`
  - `calculateTotals()`, `getRecoveryAmount()`

#### 2.4 Create DisposalItem Model
- [ ] Relationships: `disposal()`, `product()`, `wastageItem()`

#### 2.5 Create VendorReturn Model
- [ ] Relationships:
    - `company()`, `sector()`, `vendor()`, `purchaseOrder()`, `grn()`, `qcInspection()`
  - `items()`, `creditNote()`, `approvedBy()`, `creator()`
- [ ] Methods:
  - `generateReturnNo()`, `submit()`, `approve()`, `ship()`, `complete()`, `cancel()`
  - `calculateTotals()`, `linkCreditNote()`

#### 2.6 Create VendorReturnItem Model
- [ ] Relationships: `vendorReturn()`, `product()`, `grnItem()`, `poItem()`

#### 2.7 Create Warranty Model
- [ ] Relationships:
  - `company()`, `product()`, `vendor()`, `purchaseOrder()`, `grn()`
  - `claims()`, `creator()`
- [ ] Methods:
  - `isActive()`, `isExpired()`, `getDaysRemaining()`, `getExpiringWarranties()` (scope)
  - `canClaim()`, `recordClaim()`

#### 2.8 Create WarrantyClaim Model
- [ ] Relationships: `warranty()`, `company()`, `creator()`
- [ ] Methods:
  - `generateClaimNo()`, `submit()`, `acknowledge()`, `complete()`, `reject()`, `cancel()`

#### 2.9 Create ScrapBuyer Model (ADDED - Missing from original)
- [ ] Relationships: `company()`, `sales()`, `creator()`
- [ ] Methods: `isActive()`, `getTotalPurchases()`

#### 2.10 Create ScrapSale Model (ADDED - Missing from original)
- [ ] Relationships:
    - `company()`, `sector()`, `buyer()`, `items()`, `approvedBy()`, `creator()`
- [ ] Methods:
  - `generateSaleNo()`, `submit()`, `approve()`, `complete()`, `cancel()`
  - `calculateTotals()`, `linkPayment()`

#### 2.11 Create ScrapSaleItem Model (ADDED - Missing from original)
- [ ] Relationships: `scrapSale()`, `product()`, `disposalItem()`, `wastageItem()`
- [ ] Methods: `calculateValue()`

#### 2.12 Create WriteOff Model (ADDED - Missing from original)
- [ ] Relationships:
  - `company()`, `wastage()`, `disposal()`, `approvedBy()`, `creator()`
- [ ] Methods:
  - `generateWriteOffNo()`, `submit()`, `approve()`, `cancel()`
  - `calculateTotalValue()`, `createJournalEntry()`

#### 2.13 Create DisposalCertificate Model (ADDED - Missing from original)
- [ ] Relationships: `disposal()`, `issuedBy()`
- [ ] Methods: `generate()`, `getCertificatePdf()`

#### 2.14 Create ServiceCenter Model (ADDED - Missing from original)
- [ ] Relationships: `company()`, `warrantyClaims()`, `creator()`
- [ ] Methods: `isActive()`, `getActiveClaimsCount()`

#### 2.15 Create WarrantyReplacement Model (ADDED - Missing from original)
- [ ] Relationships:
  - `warrantyClaim()`, `originalProduct()`, `replacementProduct()`, `processedBy()`
- [ ] Methods: `process()`, `createStock()`

---

### 3. Services

#### 3.1 Create WastageService
```php
class WastageService
{
    public function create(array $data): Wastage
    public function update(Wastage $wastage, array $data): Wastage
    public function delete(Wastage $wastage): bool
    
    public function addItem(Wastage $wastage, array $data): WastageItem
    public function removeItem(WastageItem $item): bool
    
    public function submit(Wastage $wastage): Wastage
    public function approve(Wastage $wastage, int $userId): Wastage
    public function cancel(Wastage $wastage): Wastage
    
    // Stock Operations
    public function deductStock(Wastage $wastage): void
    public function createDisposalFromWastage(Wastage $wastage): Disposal
    
    // Reports
    public function getWastageAnalytics(array $filters): array
    public function getWastageByReason(int $companyId, array $dateRange): Collection
    
    public function generateWastageNo(Company $company): string
}
```

#### 3.2 Create DisposalService
```php
class DisposalService
{
    public function create(array $data): Disposal
    public function createFromWastage(Wastage $wastage, array $data): Disposal
    public function update(Disposal $disposal, array $data): Disposal
    public function delete(Disposal $disposal): bool
    
    public function submit(Disposal $disposal): Disposal
    public function approve(Disposal $disposal, int $userId): Disposal
    public function complete(Disposal $disposal, int $userId, array $data): Disposal
    public function cancel(Disposal $disposal): Disposal
    
    // Accounting
    public function recordWriteOff(Disposal $disposal): void
    public function recordRecovery(Disposal $disposal, float $amount): void
    
    // Reports
    public function getDisposalReport(array $filters): Collection
    
    public function generateDisposalNo(Company $company): string
}
```

#### 3.3 Create VendorReturnService
```php
class VendorReturnService
{
    public function create(array $data): VendorReturn
    public function createFromQcFailure(QcInspection $inspection): VendorReturn
    public function update(VendorReturn $return, array $data): VendorReturn
    public function delete(VendorReturn $return): bool
    
    public function submit(VendorReturn $return): VendorReturn
    public function approve(VendorReturn $return, int $userId): VendorReturn
    public function ship(VendorReturn $return, array $shipmentData): VendorReturn
    public function markReceivedByVendor(VendorReturn $return): VendorReturn
    public function resolveCreditNote(VendorReturn $return, CreditNote $creditNote): VendorReturn
    public function resolveReplacement(VendorReturn $return, GoodsReceiveNote $grn): VendorReturn
    public function close(VendorReturn $return): VendorReturn
    public function cancel(VendorReturn $return): VendorReturn
    
    // Stock Operations
    public function deductStock(VendorReturn $return): void
    
    // Vendor Rating
    public function updateVendorRating(VendorReturn $return): void
    
    // Reports
    public function getReturnsByVendor(int $vendorId): Collection
    public function getReturnAnalytics(array $filters): array
    
    public function generateReturnNo(Company $company): string
}
```

#### 3.4 Create WarrantyService
```php
class WarrantyService
{
    public function create(array $data): Warranty
    public function createFromGrn(GrnItem $grnItem, int $warrantyMonths): Warranty
    public function update(Warranty $warranty, array $data): Warranty
    public function delete(Warranty $warranty): bool
    
    public function void(Warranty $warranty, string $reason): Warranty
    public function transfer(Warranty $warranty, array $newOwnerData): Warranty
    
    // Claims
    public function createClaim(Warranty $warranty, array $data): WarrantyClaim
    public function submitClaim(WarrantyClaim $claim): WarrantyClaim
    public function acknowledgeClaim(WarrantyClaim $claim, array $data): WarrantyClaim
    public function completeClaim(WarrantyClaim $claim, array $data): WarrantyClaim
    public function rejectClaim(WarrantyClaim $claim, string $reason): WarrantyClaim
    
    // Queries
    public function getExpiringWarranties(int $days = 30): Collection
    public function getActiveWarranties(int $productId): Collection
    public function getWarrantyBySerial(string $serialNo): ?Warranty
    
    // Reports
    public function getWarrantyAnalytics(array $filters): array
    public function getClaimHistory(int $warrantyId): Collection
    
    public function generateClaimNo(Company $company): string
}
```

#### 3.5 Create ScrapSaleService (ADDED - Missing from original)
```php
class ScrapSaleService
{
    public function create(array $data): ScrapSale
    public function update(ScrapSale $sale, array $data): ScrapSale
    public function delete(ScrapSale $sale): bool
    
    // Items
    public function addItem(ScrapSale $sale, array $data): ScrapSaleItem
    public function updateItem(ScrapSaleItem $item, array $data): ScrapSaleItem
    public function removeItem(ScrapSaleItem $item): bool
    
    // Workflow
    public function submit(ScrapSale $sale): ScrapSale
    public function approve(ScrapSale $sale, int $userId): ScrapSale
    public function complete(ScrapSale $sale): ScrapSale
    public function cancel(ScrapSale $sale): ScrapSale
    
    // Payment
    public function recordPayment(ScrapSale $sale, array $paymentData): void
    
    // Reports
    public function getSalesReport(array $filters): Collection
    public function getSalesByBuyer(int $buyerId): Collection
    
    public function generateSaleNo(Company $company): string
}
```

#### 3.6 Create WriteOffService (ADDED - Missing from original)
```php
class WriteOffService
{
    public function create(array $data): WriteOff
    public function createFromDisposal(Disposal $disposal): WriteOff
    public function update(WriteOff $writeOff, array $data): WriteOff
    public function delete(WriteOff $writeOff): bool
    
    // Workflow
    public function submit(WriteOff $writeOff): WriteOff
    public function approve(WriteOff $writeOff, int $userId): WriteOff
    public function cancel(WriteOff $writeOff): WriteOff
    
    // Accounting
    public function createJournalEntry(WriteOff $writeOff): void
    
    // Reports
    public function getWriteOffReport(array $filters): Collection
    
    public function generateWriteOffNo(Company $company): string
}
```

---

### 4. Controllers

#### 4.1 Create WastageController
```php
public function index(Request $request)
public function store(StoreWastageRequest $request)
public function show(Wastage $wastage)
public function update(UpdateWastageRequest $request, Wastage $wastage)
public function destroy(Wastage $wastage)

public function addItem(StoreWastageItemRequest $request, Wastage $wastage)
public function removeItem(Wastage $wastage, WastageItem $item)

public function submit(Wastage $wastage)
public function approve(Wastage $wastage)
public function cancel(Wastage $wastage)

public function createDisposal(Wastage $wastage)

public function analytics(Request $request)
public function byReason(Request $request)
public function print(Wastage $wastage)
```

#### 4.2 Create DisposalController
```php
public function index(Request $request)
public function store(StoreDisposalRequest $request)
public function createFromWastage(Wastage $wastage)
public function show(Disposal $disposal)
public function update(UpdateDisposalRequest $request, Disposal $disposal)
public function destroy(Disposal $disposal)

public function submit(Disposal $disposal)
public function approve(Disposal $disposal)
public function complete(CompleteDisposalRequest $request, Disposal $disposal)
public function cancel(Disposal $disposal)

public function report(Request $request)
public function print(Disposal $disposal)
```

#### 4.3 Create VendorReturnController
```php
public function index(Request $request)
public function store(StoreVendorReturnRequest $request)
public function createFromQc(QcInspection $qcInspection)
public function show(VendorReturn $vendorReturn)
public function update(UpdateVendorReturnRequest $request, VendorReturn $vendorReturn)
public function destroy(VendorReturn $vendorReturn)

public function addItem(StoreVendorReturnItemRequest $request, VendorReturn $vendorReturn)
public function removeItem(VendorReturn $vendorReturn, VendorReturnItem $item)

public function submit(VendorReturn $vendorReturn)
public function approve(VendorReturn $vendorReturn)
public function ship(ShipVendorReturnRequest $request, VendorReturn $vendorReturn)
public function markReceivedByVendor(VendorReturn $vendorReturn)
public function linkCreditNote(VendorReturn $vendorReturn, CreditNote $creditNote)
public function close(VendorReturn $vendorReturn)
public function cancel(VendorReturn $vendorReturn)

public function byVendor(Vendor $vendor)
public function analytics(Request $request)
public function print(VendorReturn $vendorReturn)
```

#### 4.4 Create WarrantyController
```php
public function index(Request $request)
public function store(StoreWarrantyRequest $request)
public function show(Warranty $warranty)
public function update(UpdateWarrantyRequest $request, Warranty $warranty)
public function destroy(Warranty $warranty)

public function void(VoidWarrantyRequest $request, Warranty $warranty)
public function expiring(Request $request)
public function byProduct(Product $product)
public function bySerial(Request $request)

// Claims
public function claims(Warranty $warranty)
public function createClaim(StoreWarrantyClaimRequest $request, Warranty $warranty)
public function showClaim(WarrantyClaim $warrantyClaim)
public function submitClaim(WarrantyClaim $warrantyClaim)
public function acknowledgeClaim(AcknowledgeClaimRequest $request, WarrantyClaim $warrantyClaim)
public function completeClaim(CompleteClaimRequest $request, WarrantyClaim $warrantyClaim)
public function rejectClaim(RejectClaimRequest $request, WarrantyClaim $warrantyClaim)

public function analytics(Request $request)
public function print(Warranty $warranty)
```

---

### 5. Routes

```php
// Wastage
Route::prefix('wastages')->group(function () {
    Route::get('/', [WastageController::class, 'index']);
    Route::post('/', [WastageController::class, 'store']);
    Route::get('/{wastage}', [WastageController::class, 'show']);
    Route::put('/{wastage}', [WastageController::class, 'update']);
    Route::delete('/{wastage}', [WastageController::class, 'destroy']);
    
    Route::post('/{wastage}/items', [WastageController::class, 'addItem']);
    Route::delete('/{wastage}/items/{item}', [WastageController::class, 'removeItem']);
    
    Route::post('/{wastage}/submit', [WastageController::class, 'submit']);
    Route::post('/{wastage}/approve', [WastageController::class, 'approve']);
    Route::post('/{wastage}/cancel', [WastageController::class, 'cancel']);
    Route::post('/{wastage}/create-disposal', [WastageController::class, 'createDisposal']);
    
    Route::get('/reports/analytics', [WastageController::class, 'analytics']);
    Route::get('/reports/by-reason', [WastageController::class, 'byReason']);
    Route::get('/{wastage}/print', [WastageController::class, 'print']);
});

// Disposals
Route::prefix('disposals')->group(function () {
    Route::get('/', [DisposalController::class, 'index']);
    Route::post('/', [DisposalController::class, 'store']);
    Route::post('/from-wastage/{wastage}', [DisposalController::class, 'createFromWastage']);
    Route::get('/{disposal}', [DisposalController::class, 'show']);
    Route::put('/{disposal}', [DisposalController::class, 'update']);
    Route::delete('/{disposal}', [DisposalController::class, 'destroy']);
    
    Route::post('/{disposal}/submit', [DisposalController::class, 'submit']);
    Route::post('/{disposal}/approve', [DisposalController::class, 'approve']);
    Route::post('/{disposal}/complete', [DisposalController::class, 'complete']);
    Route::post('/{disposal}/cancel', [DisposalController::class, 'cancel']);
    
    Route::get('/reports/summary', [DisposalController::class, 'report']);
    Route::get('/{disposal}/print', [DisposalController::class, 'print']);
});

// Vendor Returns
Route::prefix('vendor-returns')->group(function () {
    Route::get('/', [VendorReturnController::class, 'index']);
    Route::post('/', [VendorReturnController::class, 'store']);
    Route::post('/from-qc/{qcInspection}', [VendorReturnController::class, 'createFromQc']);
    Route::get('/{vendorReturn}', [VendorReturnController::class, 'show']);
    Route::put('/{vendorReturn}', [VendorReturnController::class, 'update']);
    Route::delete('/{vendorReturn}', [VendorReturnController::class, 'destroy']);
    
    Route::post('/{vendorReturn}/items', [VendorReturnController::class, 'addItem']);
    Route::delete('/{vendorReturn}/items/{item}', [VendorReturnController::class, 'removeItem']);
    
    Route::post('/{vendorReturn}/submit', [VendorReturnController::class, 'submit']);
    Route::post('/{vendorReturn}/approve', [VendorReturnController::class, 'approve']);
    Route::post('/{vendorReturn}/ship', [VendorReturnController::class, 'ship']);
    Route::post('/{vendorReturn}/received-by-vendor', [VendorReturnController::class, 'markReceivedByVendor']);
    Route::post('/{vendorReturn}/link-credit-note/{creditNote}', [VendorReturnController::class, 'linkCreditNote']);
    Route::post('/{vendorReturn}/close', [VendorReturnController::class, 'close']);
    Route::post('/{vendorReturn}/cancel', [VendorReturnController::class, 'cancel']);
    
    Route::get('/vendor/{vendor}', [VendorReturnController::class, 'byVendor']);
    Route::get('/reports/analytics', [VendorReturnController::class, 'analytics']);
    Route::get('/{vendorReturn}/print', [VendorReturnController::class, 'print']);
});

// Warranties
Route::prefix('warranties')->group(function () {
    // Static / report routes MUST come before /{warranty} wildcard
    Route::get('/reports/expiring', [WarrantyController::class, 'expiring'])->middleware('permission:warranty.read');
    Route::get('/reports/analytics', [WarrantyController::class, 'analytics'])->middleware('permission:warranty.read');
    Route::get('/by-serial', [WarrantyController::class, 'bySerial'])->middleware('permission:warranty.read');
    Route::get('/product/{product}', [WarrantyController::class, 'byProduct'])->middleware('permission:warranty.read');

    Route::get('/', [WarrantyController::class, 'index'])->middleware('permission:warranty.read');
    Route::post('/', [WarrantyController::class, 'store'])->middleware('permission:warranty.create');
    Route::get('/{warranty}', [WarrantyController::class, 'show'])->middleware('permission:warranty.read');
    Route::put('/{warranty}', [WarrantyController::class, 'update'])->middleware('permission:warranty.update');
    Route::delete('/{warranty}', [WarrantyController::class, 'destroy'])->middleware('permission:warranty.update');
    
    Route::post('/{warranty}/void', [WarrantyController::class, 'void'])->middleware('permission:warranty.update');
    Route::get('/{warranty}/claims', [WarrantyController::class, 'claims'])->middleware('permission:warranty.read');
    Route::post('/{warranty}/claims', [WarrantyController::class, 'createClaim'])->middleware('permission:warranty.create');
    Route::get('/{warranty}/print', [WarrantyController::class, 'print'])->middleware('permission:warranty.print');
});

// Warranty Claims
Route::prefix('warranty-claims')->group(function () {
    Route::get('/', [WarrantyController::class, 'claimsIndex'])->middleware('permission:warranty_claim.read');
    Route::get('/{warrantyClaim}', [WarrantyController::class, 'showClaim'])->middleware('permission:warranty_claim.read');
    Route::post('/{warrantyClaim}/submit', [WarrantyController::class, 'submitClaim'])->middleware('permission:warranty_claim.update');
    Route::post('/{warrantyClaim}/acknowledge', [WarrantyController::class, 'acknowledgeClaim'])->middleware('permission:warranty_claim.update');
    Route::post('/{warrantyClaim}/complete', [WarrantyController::class, 'completeClaim'])->middleware('permission:warranty_claim.approve');
    Route::post('/{warrantyClaim}/reject', [WarrantyController::class, 'rejectClaim'])->middleware('permission:warranty_claim.approve');
    Route::get('/{warrantyClaim}/print', [WarrantyController::class, 'printClaim'])->middleware('permission:warranty_claim.print');
});
```

---

### 6. Permissions

```php
'wastage.view', 'wastage.create', 'wastage.edit', 'wastage.delete',
'wastage.submit', 'wastage.approve', 'wastage.cancel', 'wastage.print',

'disposal.view', 'disposal.create', 'disposal.edit', 'disposal.delete',
'disposal.submit', 'disposal.approve', 'disposal.complete', 'disposal.cancel', 'disposal.print',

'vendor_return.view', 'vendor_return.create', 'vendor_return.edit', 'vendor_return.delete',
'vendor_return.submit', 'vendor_return.approve', 'vendor_return.ship', 'vendor_return.close',
'vendor_return.cancel', 'vendor_return.print',

'warranty.view', 'warranty.create', 'warranty.edit', 'warranty.delete', 'warranty.void',
'warranty.claim_create', 'warranty.claim_submit', 'warranty.claim_acknowledge',
'warranty.claim_complete', 'warranty.claim_reject', 'warranty.print',

// ADDED - Missing from original
'scrap_sale.view', 'scrap_sale.create', 'scrap_sale.edit', 'scrap_sale.delete',
'scrap_sale.submit', 'scrap_sale.approve', 'scrap_sale.complete', 'scrap_sale.print',

'scrap_buyer.view', 'scrap_buyer.create', 'scrap_buyer.edit', 'scrap_buyer.delete',

'write_off.view', 'write_off.create', 'write_off.edit', 'write_off.delete',
'write_off.submit', 'write_off.approve', 'write_off.print',

'service_center.view', 'service_center.create', 'service_center.edit', 'service_center.delete',
```

---

### 7. Testing

- [ ] Create wastage record
- [ ] Wastage approval deducts stock
- [ ] Create disposal from wastage
- [ ] Disposal completion with recovery value
- [ ] Create vendor return from QC failure
- [ ] Vendor return shipping flow
- [ ] Link credit note to vendor return
- [ ] Create warranty from GRN
- [ ] Warranty expiry tracking
- [ ] Warranty claim workflow
- [x] Vendor return approve posts stock ledger entries (`return_out`) — [VENDOR_RETURN_STOCK_LEDGER.md](VENDOR_RETURN_STOCK_LEDGER.md)
- [ ] Stock ledger entries created (wastage and other Batch 12 outbound paths)
- [ ] Create scrap sale with items (ADDED)
- [ ] Scrap sale approval flow (ADDED)
- [ ] Write-off journal entry creation (ADDED)
- [ ] Disposal certificate generation (ADDED)
- [ ] Warranty replacement processing (ADDED)

---

## Files to Create

```
database/migrations/
├── 2026_01_28_000064_create_wastages_table.php
├── 2026_01_28_000065_create_wastage_items_table.php
├── 2026_01_28_000066_create_disposals_table.php
├── 2026_01_28_000067_create_disposal_items_table.php
├── 2026_01_28_000068_create_vendor_returns_table.php
├── 2026_01_28_000069_create_vendor_return_items_table.php
├── 2026_01_28_000070_create_warranties_table.php
├── 2026_01_28_000071_create_warranty_claims_table.php
├── 2026_01_28_000072_create_scrap_buyers_table.php (ADDED)
├── 2026_01_28_000073_create_scrap_sales_table.php (ADDED)
├── 2026_01_28_000074_create_scrap_sale_items_table.php (ADDED)
├── 2026_01_28_000075_create_write_offs_table.php (ADDED)
├── 2026_01_28_000076_create_disposal_certificates_table.php (ADDED)
├── 2026_01_28_000077_create_service_centers_table.php (ADDED)
└── 2026_01_28_000078_create_warranty_replacements_table.php (ADDED)

app/Models/
├── Wastage.php, WastageItem.php
├── Disposal.php, DisposalItem.php
├── VendorReturn.php, VendorReturnItem.php
├── Warranty.php, WarrantyClaim.php
├── ScrapBuyer.php (ADDED)
├── ScrapSale.php, ScrapSaleItem.php (ADDED)
├── WriteOff.php (ADDED)
├── DisposalCertificate.php (ADDED)
├── ServiceCenter.php (ADDED)
└── WarrantyReplacement.php (ADDED)

app/Services/
├── WastageService.php
├── DisposalService.php
├── VendorReturnService.php
├── WarrantyService.php
├── ScrapSaleService.php (ADDED)
└── WriteOffService.php (ADDED)

app/Http/Controllers/Api/
├── WastageController.php
├── DisposalController.php
├── VendorReturnController.php
├── WarrantyController.php
├── ScrapSaleController.php (ADDED)
├── ScrapBuyerController.php (ADDED)
└── WriteOffController.php (ADDED)
```

---

## Completion Criteria

- [ ] Wastage recorded and approved
- [ ] Stock deducted on wastage approval
- [ ] Disposal completed with recovery tracking
- [ ] Vendor returns linked to credit notes
- [ ] Warranties created from purchases
- [ ] Warranty claims tracked
- [ ] All stock movements in ledger (vendor return approve covered; wastage/disposal still direct `deductQty`)

### Warranty claim stock release destination (June 2026)

When a submitted claim holds stock (`warranty_hold`), terminal actions `complete`, `reject`, and `cancel` accept the same return payload as quarantine/repair:

- `returnDestination`: `source_sector` | `main_inventory`
- `mainSectorId`: required when multiple main inventory sectors exist
- Audit rows stored in `warranty_claim_return_items`

---

## Next Batch
After completing this batch, proceed to: **BACKEND_BATCH_13_PRODUCTION_BOM.md**
