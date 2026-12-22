<?php

use Illuminate\Support\Facades\Route;

use App\Http\Controllers\Api\{
    AccountClassController,
    AccountGroupController,
    AccountLedgerNameController,
    AccountSubGroupController,
    ApprovalCapabilityController,
    AllViewController,
    BankListController,
    BrandController,
    BuildInfoController,
    // BinLocationController,
    CategoryController,
    ChildCategoryController,
    CompanyController,
    DepartmentController,
    DesignationController,
    EmployeeController,
    LocationController,
    ProjectController,
    RegisterController,
    SectorController,
    UserController,
    UserActivityController,
    LogActivityController,
    QuantityTypeController,
    DealerController,
    PaymentTypeController,
    ProductController,
    ProductSerialController,
    SubCategoryController,
    UnitController,
    UomGroupController,
    ZoneController,
    StockAdjustmentController,
    AuditLogController,
    BankLedgerController,
    BankTransferInfoController,
    NotificationController,
    LedgerController,
    InventoryController,
    ProductTypeController,
    JournalEntryController,
    LedgerReportController,
    PaymentReceiveInfoController,
    JournalEntry\DebitVoucherController,
    PaymentPayableController,
    PaymentReceiveReportController,
    AccountReceivableController,
    RoleController,
    WorkflowController,
    WorkflowStepController,
    ApprovalController,
    ApprovalDelegationController,
    UserDataAccessController,
    TaxRuleController,
    FreightRuleController,
    // WarehouseController,
    // WarehouseTypeController,
    ApprovedVendorListController,
    CreditNoteController,
    DebitNoteController,
    GoodsReceiveNoteController,
    MaterialIssueController,
    MaterialReturnController,
    VendorProductPriceController,
    QcParameterController,
    QcDepartmentController,
    ProductRequestController,
    PublicVendorController,
    PublicVendorQuotationPortalController,
    PublicVendorTransactionController,
    PublicVendorWorkflowController,
    PublicLabourBillAccountController,
    PurchaseRequisitionController,
    PurchaseRequisitionRecheckController,
    QcInspectionController,
    QcFailedItemController,
    RfqController,
    StockAlertController,
    StockController,
    StockInsightsController,
    StockLedgerController,
    StockTransferController,
    StockReceiveController,
    StockValuationController,
    SupplierInvoiceController,
    VendorQuotationController,
    BomController,
    WorkOrderController,
    ProductionOutputController,
    CycleCountPlanController,
    CycleCountController,
    CountAdjustmentController,
    ComplianceReportController,
    PurchaseOrderController,
    DocumentPrintRecordController,
    DocumentVerificationController,
    WastageController,
    DisposalController,
    WarrantyController,
    VendorReturnController,
    VendorController,
    VendorInfoController,
    VendorCategoryCapabilityController,
    VendorKpiMonthlyController,
    VendorContractController,
    EmpSalesGroupController,
    VendorContractItemController,
    PaymentDateRuleController,
    PaymentPriorityController,
    QcStandardController,
    QuarantineController,
    QuarantineEntityController,
    // QuarantineComponentRecoveryController,
    TransportVehicleController,
    RepairOrderController,
    DashboardHubController,
    ScmFoundationController,
    ReplenishmentController,
    ScrapSaleController,
    VendorScoreController,
    StockCustodyController,
    VehicleController,
    SectorStockController,
    StockAlertConfigurationController,
    StockReturnDestinationController,
    UsedStockDetailsController,
    SmsController,
    SendSmsController,
    ProductCountReportController,
    ProductStockMovementReportController,
    FinancialAuditReportController,
    ProductionReportController,
    VendorPerformanceReportController,
    InventoryReportController,
    PurchaseOrderReportController,
    ProcurementReportController,
    QcReceivingReportController,
    MaterialAuditReportController,
    InventoryAuditReportController,
    TransferReceiveReportController,
    FlockController,
    QuarantineDispositionController,
    QuarantineJustificationReportController,
    InventorySerialController,
    InventorySerialAssignmentController,
    InventorySerialTransactionController,
    PublicWastageDealerTransactionController,
    ProcurementAuditReportController,
    PublicVehicleIssueController,
    SupplierInvoiceReportController,
    ScrapSaleReportController,
    PublicSupplierInvoiceController
};
use App\Http\Controllers\Api\Dashboard\{
    QuarantineDashboardReportController,
    ProcurementDashboardReportController,
    QcReceivingDashboardReportController,
    InventoryStockDashboardReportController,
    OverallSupplyChainDashboardReportController,
    ProductionDashboardReportController

};

use App\Http\Controllers\Api\Sales\{


PublicProductController,
PublicCategoryController,
PublicStockController,
PublicLedgerController
};

use App\Http\Controllers\Api\ScrapBuyerController;
use App\Http\Controllers\Api\Integration\SupplierInvoicePaymentController;


/*
|--------------------------------------------------------------------------
| API Routes - PPHL Supply Chain
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group.
|
*/

// Public routes
Route::group(['prefix' => 'v2'], function () {
    Route::post('register', [UserController::class, 'storeAdminUser']);
    Route::post('/a/login', [RegisterController::class, 'login']);
    Route::get('/build-info', [BuildInfoController::class, 'show']);
    Route::match(['GET', 'OPTIONS'], '/public/vendors', [PublicVendorController::class, 'index']);
    Route::match(['GET', 'OPTIONS'], '/public/vendor-transactions', [PublicVendorTransactionController::class, 'index']);
    Route::match(['GET', 'OPTIONS'], '/public/vendor-workflow', [PublicVendorWorkflowController::class, 'index']);
    Route::get('/vendor-quotation-portal/{token}', [PublicVendorQuotationPortalController::class, 'show']);
    Route::post('/vendor-quotation-portal/{token}', [PublicVendorQuotationPortalController::class, 'submit']);
    Route::post('/public/labour-bills', [PublicLabourBillAccountController::class, 'store']);
    Route::get('/send-sms', [SendSmsController::class, 'sendSmsNotification']);
    Route::get('/check-sms-balance', [SendSmsController::class, 'checkBalance']);
    Route::match(['get', 'options'], '/public/wastage-dealer-transactions', [PublicWastageDealerTransactionController::class, 'index']);
    Route::match(['get', 'options'], '/public/wastage-dealers', [PublicWastageDealerTransactionController::class, 'dealers']);
    
    Route::get('/signature-image/{filename}', [\App\Http\Controllers\Api\SignatureImageController::class, 'show'])
    ->where('filename', '[A-Za-z0-9._-]+');

    // stock related public api

    Route::get('/public/stock', [PublicStockController::class, 'index']);
    Route::get('/public/stock/sectors', [PublicStockController::class, 'sectors']);
    Route::get('/public/stock-ledger', [PublicLedgerController ::class, 'index']);


    // wherever index/sectors are registered
    Route::match(['POST', 'OPTIONS'], '/public/stock/deduct', [PublicStockController::class, 'deduct']);
    Route::match(['POST', 'OPTIONS'], '/public/stock/add',    [PublicStockController::class, 'add']);

    // product public api


    Route::match(['get', 'options'], 'public/products', [PublicProductController::class, 'index']);

    Route::prefix('public')->group(function () {
        Route::match(['get', 'options'], 'categories',       [PublicCategoryController::class, 'index']);
        Route::match(['get', 'options'], 'categories/only',  [PublicCategoryController::class, 'categories']);
        Route::match(['get', 'options'], 'categories/sub',   [PublicCategoryController::class, 'subCategories']);
        Route::match(['get', 'options'], 'categories/child', [PublicCategoryController::class, 'childCategories']);
    });

    // transport maintance

    Route::match(['get', 'options'], '/public/vehicle-issues', [PublicVehicleIssueController::class, 'index']);
    Route::match(['get', 'options'], '/public/vehicle-issues/details', [PublicVehicleIssueController::class, 'details']);

    // approved non paid invoice 

    Route::match(['get', 'options'], '/public/supplier-invoices', [PublicSupplierInvoiceController::class, 'index']);


    Route::match(['POST', 'OPTIONS'], 'integration/supplier-invoices/{invoiceId}/payments', [SupplierInvoicePaymentController::class, 'store'])
    ->whereNumber('invoiceId');


    // Cross-project Integration APIs (no JWT) — see routes/integration.php
    require __DIR__.'/integration.php';
});

// Protected routes
Route::group(['prefix' => 'v2', 'middleware' => 'jwt.verify'], function () {

     Route::post('/sms/send', [SmsController::class, 'sendToClient']);
    Route::apiResource('sms',SmsController::class);

    // =====================================================
    // USER MANAGEMENT
    // =====================================================
    Route::get('get/data', [RegisterController::class, 'data']);
    Route::get('logout', [RegisterController::class, 'logout']);
    Route::get('/user/list', [UserController::class, 'allUser'])->middleware('permission:user.read');
    Route::get('/users/selector', [UserController::class, 'selector']);
    Route::get('/get-my-info', [UserController::class, 'getSelf']);
    Route::get('/user-single/{id}', [UserController::class, 'getAdminUser'])->middleware('permission:user.read');
    Route::post('/user/store', [UserController::class, 'storeAdminUser'])->middleware('permission:user.create');
    Route::get('/get-my-information/{userId}', [UserController::class, 'getAdminUser'])->middleware('permission:user.read');
    Route::put('/user/update/{userId}', [UserController::class, 'updateAdminUser'])->middleware('permission:user.update');
    Route::delete('/user/delete/{userId}', [UserController::class, 'deleteUser'])->middleware('permission:user.delete');
    Route::post('/users/status/update/{id}', [UserController::class, 'statusUpdate'])->middleware('permission:user.approved');
    Route::get('/user/listByValue', [UserController::class, 'userFilter'])->middleware('permission:user.read');
    Route::get('clear', [UserController::class, 'clear']);

    // =====================================================
    // EMPLOYEE SALES GROUP
    // =====================================================
    Route::apiResource('emp-sales-group', EmpSalesGroupController::class)
        ->middlewareFor(['index', 'show'], 'permission:empSalesGroup.read')
        ->middlewareFor('store', 'permission:empSalesGroup.create')
        ->middlewareFor('update', 'permission:empSalesGroup.update')
        ->middlewareFor('destroy', 'permission:empSalesGroup.delete');
    Route::post('/esg/status/update/{id}', [EmpSalesGroupController::class, 'statusUpdate'])->middleware('permission:empSalesGroup.approved');

    // =====================================================
    // ROLES AND PERMISSIONS
    // =====================================================
    Route::get('/get_roles', [RoleController::class, 'index'])->middleware('permission:roles.read');
    Route::post('/add/role', [RoleController::class, 'storeRole'])->middleware('permission:roles.create');
    Route::get('/single_role/{id}', [RoleController::class, 'search_by_role'])->middleware('permission:roles.read');
    Route::post('/update_role/{id}', [RoleController::class, 'update_role_By_RoleId'])->middleware('permission:roles.update');
    Route::delete('/delete_role/{id}', [RoleController::class, 'delete_role_By_RoleId'])->middleware('permission:roles.delete');
    Route::get('/get_permissions', [RoleController::class, 'permission'])->middleware('permission:permissions.read');
    Route::get('/role-approval-capabilities', [ApprovalCapabilityController::class, 'index'])->middleware('permission:roles.read');
    Route::get('/user-approval-capabilities', [ApprovalCapabilityController::class, 'index'])->middleware('permission:user.read');
    Route::post('/store/permission', [RoleController::class, 'store'])->middleware('permission:permissions.read');
    Route::post('/update_permission/{id}', [RoleController::class, 'updatePermission'])->middleware('permission:permissions.read');
    Route::delete('/delete_permission/{id}', [RoleController::class, 'deletePermission'])->middleware('permission:permissions.read');
    Route::get('/role/permission/list', [RoleController::class, 'getRolePermission'])->middleware('permission:roles.read');
    Route::post('/role/permission/store', [RoleController::class, 'storeRolePermission'])->middleware('permission:roles.update');
    Route::post('/role/permission/update', [RoleController::class, 'updateRolePermission'])->middleware('permission:roles.update');
    Route::get('/getPermissionByRole', [RoleController::class, 'getPermissionByRole'])->middleware('permission:roles.read');

    // =====================================================
    // LOCATION MANAGEMENT
    // =====================================================
    Route::get('get-countries', [LocationController::class, 'getAllCountries']);
    Route::get('get-divisions', [LocationController::class, 'getAllDivisions']);
    Route::get('get-only-divisions', [LocationController::class, 'getOnlyDivisions']);
    Route::get('get-districts', [LocationController::class, 'getDistricts']);
    Route::get('get-districts/{division_id}', [LocationController::class, 'getAllDistricts']);
    Route::get('get-upazilas/{district_id}', [LocationController::class, 'getAllUpazilas']);
    Route::get('get-upazilas', [LocationController::class, 'getUpazilas']);

    // =====================================================
    // ORGANIZATION STRUCTURE
    // =====================================================
    // Sectors
    Route::get('/sectors/selector', [SectorController::class, 'selector']);
    Route::apiResource('sectors', SectorController::class)
        ->middlewareFor(['index', 'show'], 'permission:sector.read')
        ->middlewareFor('store', 'permission:sector.create')
        ->middlewareFor('update', 'permission:sector.update')
        ->middlewareFor('destroy', 'permission:sector.delete');
    Route::get('/getsectorlisturl', [SectorController::class, 'getSectorList'])->middleware('permission:sector.read');
    Route::get('/getSectorFilterList', [SectorController::class, 'getSectorFilterList'])->middleware('permission:sector.read');
    Route::get('/get-sales-point', [SectorController::class, 'getSalesPointList'])->middleware('permission:sector.read');
    Route::get('/get-farm-list', [SectorController::class, 'getFarmList'])->middleware('permission:sector.read');
    Route::get('/get-sales-point-filter', [SectorController::class, 'getSalesPointFilterList'])->middleware('permission:sector.read');
    Route::get('/get-farm-filter', [SectorController::class, 'getFarmFilterList'])->middleware('permission:sector.read');
    Route::get('/get-sec-type-filter', [SectorController::class, 'getSectorTypeFilterList'])->middleware('permission:sector.read');
    Route::post('/sec/status/update/{id}', [SectorController::class, 'statusUpdate'])->middleware('permission:sector.approved');

    // Departments
    Route::get('/departments/selector', [DepartmentController::class, 'selector']);
    Route::apiResource('departments', DepartmentController::class)
        ->middlewareFor(['index', 'show'], 'permission:department.read')
        ->middlewareFor('store', 'permission:department.create')
        ->middlewareFor('update', 'permission:department.update')
        ->middlewareFor('destroy', 'permission:department.delete');
    Route::post('/dep/status/update/{id}', [DepartmentController::class, 'statusUpdate'])->middleware('permission:department.approved');

    // Designations
    Route::apiResource('designations', DesignationController::class)
        ->middlewareFor(['index', 'show'], 'permission:designation.read')
        ->middlewareFor('store', 'permission:designation.create')
        ->middlewareFor('update', 'permission:designation.update')
        ->middlewareFor('destroy', 'permission:designation.delete');
    Route::post('/deg/status/update/{id}', [DesignationController::class, 'statusUpdate'])->middleware('permission:designation.approved');

    // Employees
    Route::get('employees/by-sector', [EmployeeController::class, 'employeesBySector']);
    Route::apiResource('employees', EmployeeController::class)
        ->middlewareFor(['index', 'show'], 'permission:employee.read')
        ->middlewareFor('store', 'permission:employee.create')
        ->middlewareFor('update', 'permission:employee.update')
        ->middlewareFor('destroy', 'permission:employee.delete');
    Route::post('/emp/status/update/{id}', [EmployeeController::class, 'statusUpdate'])->middleware('permission:employee.approved');
    Route::get('/employees-options', [EmployeeController::class, 'employeesOptions']);
    Route::get('/sales-employees-flat', [EmployeeController::class, 'salesEmployeesFlat']);
    Route::get('/sales-employees-flat-without-transport', [EmployeeController::class, 'salesEmployeesFlatWithoutTransport']);
    Route::get('/sync-sales-employees', [EmployeeController::class, 'syncSalesEmployees'])
        ->middleware('permission:employee.update');
    // Companies
    Route::get('/companies/selector', [CompanyController::class, 'selector']);
    Route::apiResource('companies', CompanyController::class)
        ->middlewareFor(['index', 'show'], 'permission:company.read')
        ->middlewareFor('store', 'permission:company.create')
        ->middlewareFor('update', 'permission:company.update')
        ->middlewareFor('destroy', 'permission:company.delete');
    Route::get('/get-com-list', [CompanyController::class, 'getComList'])->middleware('permission:company.read');
    Route::post('/com/status/update/{id}', [CompanyController::class, 'statusUpdate'])->middleware('permission:company.approved');

    // Zones
    Route::apiResource('zones', ZoneController::class);

    // =====================================================
    // HISTORICAL WAREHOUSE ROUTES REMOVED FROM ACTIVE SCM
    // =====================================================
    // Route::apiResource('warehouse-types', WarehouseTypeController::class);
    // Route::apiResource('warehouses', WarehouseController::class);
    // Route::get('warehouses/{warehouse}/hierarchy', [WarehouseController::class, 'hierarchy']);
    // Route::get('warehouses/company/{company}', [WarehouseController::class, 'getByCompany']);
    // Route::apiResource('bin-locations', BinLocationController::class);
    // Route::get('bin-locations/warehouse/{warehouse}', [BinLocationController::class, 'getByWarehouse']);
    Route::get('projects/selector', [ProjectController::class, 'selector']);
    Route::apiResource('projects', ProjectController::class);

    // =====================================================
    // WORKFLOW & ACCESS CONTROL
    // =====================================================
    Route::prefix('workflow')->group(function () {
        Route::get('/', [WorkflowController::class, 'index']);
        Route::post('/', [WorkflowController::class, 'store']);
        Route::get('/{workflow}', [WorkflowController::class, 'show']);
        Route::put('/{workflow}', [WorkflowController::class, 'update']);
        Route::delete('/{workflow}', [WorkflowController::class, 'destroy']);
        Route::get('/document-type/{type}', [WorkflowController::class, 'getByDocumentType']);

        Route::get('/{workflow}/steps', [WorkflowStepController::class, 'index']);
        Route::post('/{workflow}/steps', [WorkflowStepController::class, 'store']);
        Route::put('/{workflow}/steps/{step}', [WorkflowStepController::class, 'update']);
        Route::delete('/{workflow}/steps/{step}', [WorkflowStepController::class, 'destroy']);
        Route::post('/{workflow}/steps/reorder', [WorkflowStepController::class, 'reorder']);
    });

    Route::prefix('approvals')->group(function () {
        Route::get('/pending', [ApprovalController::class, 'pending']);
        Route::post('/{approval}/approve', [ApprovalController::class, 'approve']);
        Route::post('/{approval}/reject', [ApprovalController::class, 'reject']);
        Route::get('/history/{documentType}/{documentId}', [ApprovalController::class, 'history']);
    });

    Route::apiResource('approval-delegations', ApprovalDelegationController::class);
    Route::get('approval-delegations/active/current', [ApprovalDelegationController::class, 'getActive']);

    Route::apiResource('user-data-access', UserDataAccessController::class)
        ->except(['store'])
        ->middleware('data.access');
    Route::post('user-data-access', [UserDataAccessController::class, 'store']);
    Route::get('user-data-access/user/{user}', [UserDataAccessController::class, 'getUserAccess'])
        ->middleware('data.access');

        Route::get('/tax-rules/generate', [TaxRuleController::class, 'generate']);
    Route::apiResource('tax-rules', TaxRuleController::class)
        ->middlewareFor(['index', 'show'], 'permission:tax_rule.read');
    Route::get('tax-rules/category/{category}', [TaxRuleController::class, 'getByCategory'])->middleware('permission:tax_rule.read');
        Route::post('/tax/status/update/{id}', [TaxRuleController::class, 'statusUpdate']);


    Route::apiResource('freight-rules', FreightRuleController::class)
        ->middlewareFor(['index', 'show'], 'permission:freight_rule.read');
    Route::post('/freight/status/update/{id}', [FreightRuleController::class, 'statusUpdate']);


    // =====================================================
    // PRODUCT MANAGEMENT
    // =====================================================
    // Categories
    Route::get('/categories/selector', [CategoryController::class, 'selector']);
    Route::apiResource('categories', CategoryController::class);
    Route::get('/get-cate-list', [CategoryController::class, 'getCateList']);
    Route::post('/cat/status/update/{id}', [CategoryController::class, 'statusUpdate']);

    // Sub Categories
    Route::get('/sub-categories/selector', [SubCategoryController::class, 'selector']);
    Route::apiResource('sub-categories', SubCategoryController::class);
    Route::get('/get-sub-active-list', [SubCategoryController::class, 'getSubActiveList']);
    Route::post('/sub/status/update/{id}', [SubCategoryController::class, 'statusUpdate']);

    // Child Categories
    Route::get('/child-categories/selector', [ChildCategoryController::class, 'selector']);
    Route::apiResource('child-categories', ChildCategoryController::class);
    Route::get('/get-child-cate-list', [ChildCategoryController::class, 'getChildCateList']);
    Route::get('/get-child-active-list', [ChildCategoryController::class, 'getChildActiveList']);
    Route::post('/chi/status/update/{id}', [ChildCategoryController::class, 'statusUpdate']);

    // Brands
    Route::get('/brands/selector', [BrandController::class, 'selector']);
    Route::apiResource('brands', BrandController::class)
        ->middlewareFor(['index', 'show'], 'permission:brand.read')
        ->middlewareFor('store', 'permission:brand.create')
        ->middlewareFor('update', 'permission:brand.update')
        ->middlewareFor('destroy', 'permission:brand.delete');
    Route::post('brands/check-duplicate', [BrandController::class, 'checkDuplicate']);


    // inventory Serials

    Route::get('inventory-serials/held', [InventorySerialController::class, 'held']);
    Route::get('inventory-serials', [InventorySerialController::class, 'index']);          
    Route::get('inventory-serials/options', [InventorySerialController::class, 'options']); 
    Route::post('inventory-serials', [InventorySerialController::class, 'store']);   
    // Read-only duplicate-serial check for the serial entry UX:
    // reports the next free versioned variant (SN-1 -> SN-1_v2)
    // without creating anything. See InventorySerialController::resolveDuplicates.
    Route::post('inventory-serials/resolve-duplicates', [InventorySerialController::class, 'resolveDuplicates']);
    Route::get('inventory-serials/available', [InventorySerialController::class, 'available'])->middleware('permission:inventory_serial.read');
    Route::get('inventory-serials/{id}', [InventorySerialController::class, 'show'])->whereNumber('id');
    Route::get('inventory-serials/{id}/transactions', [InventorySerialController::class, 'transactions'])->whereNumber('id');
    // Frontend sends update as multipart POST, so accept POST as well as PUT/PATCH
    Route::match(['put', 'patch', 'post'], 'inventory-serials/{id}', [InventorySerialController::class, 'update'])->whereNumber('id');
    Route::delete('inventory-serials/{id}', [InventorySerialController::class, 'destroy'])->whereNumber('id');
    Route::get('inventory-serials/source-documents', [InventorySerialController::class, 'sourceDocuments']);
    Route::get('inventory-serials/source-documents/{source}/{documentId}/items', [InventorySerialController::class, 'sourceItems']);
    Route::post('inventory-serials/assign', [InventorySerialController::class, 'assign']);

    // Serial assignment to entity-held stock lines (sector -> product -> line -> per-item grid)
    Route::get('inventory-serials/assignable-products', [InventorySerialAssignmentController::class, 'products'])->middleware('permission:inventory_serial.read');
    Route::get('inventory-serials/stock-lines', [InventorySerialAssignmentController::class, 'lines'])->middleware('permission:inventory_serial.read');
    Route::get('inventory-serials/stock-lines/{line}/items', [InventorySerialAssignmentController::class, 'items'])->whereNumber('line')->middleware('permission:inventory_serial.read');
    Route::post('inventory-serials/stock-lines/{line}/assign', [InventorySerialAssignmentController::class, 'assign'])->whereNumber('line')->middleware('permission:inventory_serial.create');
    Route::get(
        '/inventory-serial-transactions',
        [InventorySerialTransactionController::class, 'index']
    );
    // Products
    Route::get('/products/latest-id', [ProductController::class, 'getLatestProductId']);
    Route::get('/products/selector', [ProductController::class, 'selector']);
    Route::get('/products/{id}/unit-options', [ProductController::class, 'unitOptions']);
    Route::get('/products/{id}/uom-edit-context', [ProductController::class, 'uomEditContext']);



    Route::get('/products/by-selection', [ProductController::class, 'productsBySelection']);
    Route::get('/products/check-duplicate', [ProductController::class, 'checkDuplicate']);
    Route::apiResource('products', ProductController::class)
        ->middlewareFor(['index', 'show'], 'permission:product.read');
        Route::post('/products/{id}/secret-code', [ProductController::class, 'updateSecretCode']);
        Route::post('/products/{id}/unit', [ProductController::class, 'changeUnit']);
    Route::get('/get-pro-list', [ProductController::class, 'getProList']);
    Route::get('/get-cate-pro-list', [ProductController::class, 'getProCateList']);
    Route::get('/get-child-pro-list', [ProductController::class, 'getProductsByChildCategory']);
    Route::get('/products/by-child/{id}', [ProductController::class, 'getByChildCategory']);
    Route::get('/approved-chicks-products', [ProductController::class, 'getApproveChicksProducts']);
    Route::post('/pro/status/update/{id}', [ProductController::class, 'statusUpdate']);
    Route::get('/low-stock/{id}', [ProductController::class, 'getLowStock']);
    Route::get('/qc-required/{id}', [ProductController::class, 'getQcRequired']);
    Route::get('/products/{product}/vendor-prices', [ProductController::class, 'getVendorPrices']);

    // product reports


    Route::get('/reports/product-stock-movement', [ProductStockMovementReportController::class, 'index'])
        ->name('reports.product-stock-movement');


    Route::get('/reports/product-count', [ProductCountReportController::class, 'index'])
    ->name('reports.product-count');

    // procurement reports

    // Route::get('/reports/pr-po-cycle', [ProcurementReportController::class, 'prPoCycle'])
    //     ->name('reports.pr-po-cycle');

    // Route::get('/reports/quotation-comparison', [ProcurementReportController::class, 'quotationComparison'])
    //     ->name('reports.quotation-comparison');

    // Route::get('/reports/outstanding-po', [ProcurementReportController::class, 'outstandingPo'])
    //     ->name('reports.outstanding-po');

    // Route::get('/reports/pr-aging', [ProcurementReportController::class, 'prAging'])
    //     ->name('reports.pr-aging');

    Route::prefix('procurement-reports')->group(function () {
        Route::get('pr-po-cycle', [ProcurementReportController::class, 'prPoCycle']);
        Route::get('quotation-comparison', [ProcurementReportController::class, 'quotationComparison']);
        Route::get('outstanding-po', [ProcurementReportController::class, 'outstandingPo']);
        Route::get('pr-aging', [ProcurementReportController::class, 'prAging']);
        Route::get('{report}/filter-options', [ProcurementReportController::class, 'filterOptions']);
    });

    Route::prefix('qc-receiving-reports')->group(function () {
        Route::get('quality-assurance', [QcReceivingReportController::class, 'qualityAssurance']);
        Route::get('failure-analysis', [QcReceivingReportController::class, 'failureAnalysis']);
        Route::get('quality-performance', [QcReceivingReportController::class, 'qualityPerformance']);
        Route::get('receipt-accuracy', [QcReceivingReportController::class, 'receiptAccuracy']);
    });

    Route::get('/financial-audit-reports/{tab}', [FinancialAuditReportController::class, 'show'])
        ->where('tab', 'ap_aging|workflow_approvals|invoice_payments|purchase_cost|three_way_match|debit_credit_notes|spending_analysis')
        ->middleware('permission:report.read')
        ->name('financial-audit-reports.show');

    Route::get('/production-reports/{tab}', [ProductionReportController::class, 'show'])
    ->where('tab', 'register|work_orders|material_consumption|material_batches|extra_material|labour_cost|cost_analysis|yield_loss|exceptions')
    ->middleware('permission:report.read')
    ->name('production-reports.show');

    Route::get('/vendor-performance-reports/{tab}', [VendorPerformanceReportController::class, 'show'])
        ->where('tab', 'vendor_scorecard|monthly_kpi|contract_compliance|vendor_comparison|delivery_performance|response_analysis|rfq_summary')
        ->middleware('permission:report.read')
        ->name('vendor-performance-reports.show');

    Route::get('/inventory-reports/{tab}', [InventoryReportController::class, 'show'])
        ->where('tab', 'stock_accuracy|stock_aging|abc_analysis|vendor_performance|transfers|turnover|expiry_reorder|issue_return|valuation|quarantine')
        ->middleware('permission:report.read')
        ->name('inventory-reports.show');

        // po details reports


        Route::get('purchase-order-reports/{tab}', [PurchaseOrderReportController::class, 'index']);
        Route::get('purchase-order-reports/options/{field}', [PurchaseOrderReportController::class, 'options']);

        // procurement-audit-reports

        Route::prefix('/procurement-audit-reports')->group(function () {
        Route::get('/trail/{prId}', [ProcurementAuditReportController::class, 'trail'])->whereNumber('prId');
            Route::get('/{tab}', [ProcurementAuditReportController::class, 'index']);
        });

        // invoice-payable-reports


        Route::prefix('supplier-invoice-reports')->group(function () {
            // Declare options first, otherwise {tab} would swallow "options"
            Route::get('options/{field}', [SupplierInvoiceReportController::class, 'options']);
            Route::get('{tab}', [SupplierInvoiceReportController::class, 'index']);
        });

        // inventory-audit-reports

        Route::get('inventory-audit-reports/{tab}', InventoryAuditReportController::class);



        // scrap sale report

        Route::prefix('scrap-sale-reports')->group(function () {
            Route::get('options/{field}', [ScrapSaleReportController::class, 'options']);
            Route::get('{tab}', [ScrapSaleReportController::class, 'index']);
        });

         // Stock issue  - return  reports

        Route::prefix('material-reports')->group(function () {
            Route::get('overall-summary', [MaterialAuditReportController::class, 'overallSummary']);
            Route::get('issue-authorization', [MaterialAuditReportController::class, 'issueAuthorization']);
            Route::get('custody-reconciliation', [MaterialAuditReportController::class, 'custodyReconciliation']);
            Route::get('return-inspection', [MaterialAuditReportController::class, 'returnInspection']);
            Route::get('consumption-movement', [MaterialAuditReportController::class, 'consumptionMovement']);
            Route::get('audit-exception', [MaterialAuditReportController::class, 'auditException']);
        });

        // Stock transfer - receive  reports

        Route::prefix('transfer-receive-reports')->group(function () {
            Route::get('options', [TransferReceiveReportController::class, 'options']);
            Route::get('transfers', [TransferReceiveReportController::class, 'transfers']);
            Route::get('receives', [TransferReceiveReportController::class, 'receives']);
            Route::get('reconciliation', [TransferReceiveReportController::class, 'reconciliation']);
            Route::get('transfer-labour', [TransferReceiveReportController::class, 'transferLabour']);
            Route::get('receive-labour', [TransferReceiveReportController::class, 'receiveLabour']);
            Route::get('summary', [TransferReceiveReportController::class, 'summary']);
        });

    // Product Types
    Route::apiResource('product-types', ProductTypeController::class);

    // Units
    Route::get('/units/selector', [UnitController::class, 'selector']);
    Route::apiResource('units', UnitController::class)
        ->middlewareFor(['index', 'show'], 'permission:unit.read');
    Route::post('/uni/status/update/{id}', [UnitController::class, 'statusUpdate']);

    // UOM Groups
    Route::get('/uom-groups/selector', [UomGroupController::class, 'selector']);
    Route::apiResource('uom-groups', UomGroupController::class);
    Route::get('/uom-groups/{id}/units', [UomGroupController::class, 'units']);

    // Quantity Types
    Route::apiResource('q-types', QuantityTypeController::class);

    // =====================================================
    // INVENTORY MANAGEMENT
    // =====================================================
    Route::apiResource('inventories', InventoryController::class);
    Route::get('/inventories/current-stock', [InventoryController::class, 'getCurrentStock']);
    Route::get('/inventories/category-wise-stock', [InventoryController::class, 'getCategoryWiseStock']);
    Route::get('/inventories/{unit_id}/track-supply', [InventoryController::class, 'trackSupplyByUnit']);

    // Stock Adjustment
    Route::apiResource('stock-adjustments', StockAdjustmentController::class);
    Route::get('/stock-adjustments/inventory/{inventory_id}', [StockAdjustmentController::class, 'getStockAdjustmentsByInventory']);

    // =====================================================
    // SUPPLIER/DEALER MANAGEMENT
    // Resource Routes (index, store, show, update, destroy)
    Route::apiResource('dealers', DealerController::class);

    // Custom Dealer Lists
    Route::get('/get-deal-list', [DealerController::class, 'getDealList']);
    Route::get('get-egg-deal-list', [DealerController::class, 'getEggDealList']);
    Route::get('get-feed-deal-list', [DealerController::class, 'getFeedDealList']);

    // Status and Balance
    Route::post('/del/status/update/{id}', [DealerController::class, 'statusUpdate']);
    Route::get('/get-dealer-current-balance/{id}', [DealerController::class, 'getDealerBalance']);
    Route::get('/get-dealer-feed-chicks-balance/{id}', [DealerController::class, 'getDealerFeedChicksBalance']);

    // Dealer routes should stay customer-facing only. Procurement vendor endpoints live under VendorController.

    // Sales Reporting (Missing from your example but present in Controller)
    Route::get('dealer-cs-summary', [DealerController::class, 'dealerCategoryWiseSalesSummery']);

    // Approved Vendor List (AVL)
    Route::apiResource('approved-vendor-list', ApprovedVendorListController::class);
    Route::post('approved-vendor-list/{approvedVendorList}/approve', [ApprovedVendorListController::class, 'approve']);
    Route::post('approved-vendor-list/{approvedVendorList}/suspend', [ApprovedVendorListController::class, 'suspend']);
    Route::get('approved-vendor-list/vendor/{vendor}', [ApprovedVendorListController::class, 'getByVendor']);
    Route::get('approved-vendor-list/category/{category}', [ApprovedVendorListController::class, 'getByCategory']);

    // Vendor Product Prices
    Route::apiResource('vendor-product-prices', VendorProductPriceController::class)
        ->middlewareFor(['index', 'show'], 'permission:vendor_price.view');
    Route::get('vendor-product-prices/vendor/{vendor}', [VendorProductPriceController::class, 'getByVendor'])->middleware('permission:vendor_price.view');
    Route::get('vendor-product-prices/product/{product}', [VendorProductPriceController::class, 'getByProduct'])->middleware('permission:vendor_price.view');
    Route::get('effective', [VendorProductPriceController::class, 'getEffective'])->middleware('permission:vendor_price.view');           
    // QC Parameters
    Route::apiResource('qc-parameters', QcParameterController::class)
        ->middlewareFor(['index', 'show'], 'permission:qc_parameter.read')
        ->middlewareFor('store', 'permission:qc_parameter.create')
        ->middlewareFor('update', 'permission:qc_parameter.update')
        ->middlewareFor('destroy', 'permission:qc_parameter.delete');
    Route::get('qc-parameters/category/{category}', [QcParameterController::class, 'getByCategory'])->middleware('permission_any:qc_parameter.read,qc_inspection.create,qc_inspection.read');
    Route::get('qc-parameters/product/{product}', [QcParameterController::class, 'getByProduct'])->middleware('permission_any:qc_parameter.read,qc_inspection.create,qc_inspection.read');
    // Returns the deduped category∪product parameter set used by the inspection form to auto-seed details.
    Route::get('qc-parameters/for-product/{product}', [QcParameterController::class, 'forProduct'])->middleware('permission_any:qc_parameter.read,qc_inspection.create,qc_inspection.read');
    Route::post('/qc-parameters/status/update/{id}', [QcParameterController::class, 'statusUpdate'])->middleware('permission:qc_parameter.approved');

    // =====================================================
    // BANKING & FINANCE
    // =====================================================
    // Bank Lists
    Route::apiResource('bank-lists', BankListController::class);
    Route::get('/get-bank-list', [BankListController::class, 'getBankList']);
    Route::get('/bankListForAccounts', [AccountLedgerNameController::class, 'getBankDropdown']);
    Route::get('/dealerListForAccounts', [AccountLedgerNameController::class, 'getDealerDropdown']);
    Route::post('/bnk/status/update/{id}', [BankListController::class, 'statusUpdate']);

    // Bank Ledgers
    Route::apiResource('bank-ledgers', BankLedgerController::class);

    // Bank Transfer route
    Route::apiResource('bt-infos', BankTransferInfoController::class);
    Route::get('/auto-gen-next-btr-id', [BankTransferInfoController::class, 'autoGenerateNextBtrId']);
    Route::post('/bti/status/update/{id}', [BankTransferInfoController::class, 'statusUpdate']);

    // Payment Types
    Route::apiResource('p-types', PaymentTypeController::class);

    // =====================================================
    // ACCOUNTING SYSTEM
    // =====================================================
    // Account Classes
    Route::apiResource('acc-class', AccountClassController::class);
    Route::get('/groups-subgroups', [AccountClassController::class, 'getGroupsAndSubGroupsBy']);

    // Account Groups
    Route::apiResource('acc-group', AccountGroupController::class);

    // Account Sub Groups
    Route::apiResource('acc-sub-group', AccountSubGroupController::class);

    // Account Ledger Names
    Route::get('/acc-ledger-name/selector', [AccountLedgerNameController::class, 'selector']);
    Route::apiResource('acc-ledger-name', AccountLedgerNameController::class);
    Route::post('/get-auto-code', [AccountLedgerNameController::class, 'getAutoCode']);

    // Ledgers
    Route::apiResource('ledgers', LedgerController::class);
    Route::get('/ledgers/journal', [LedgerController::class, 'getJournal']);
    Route::get('/ledgers/unit-journal/{unit_id}', [LedgerController::class, 'getUnitJournal']);

    // Journal Entries
    Route::apiResource('journal-entries', JournalEntryController::class);
    Route::post('/journal-entries/{id}/update', [JournalEntryController::class, 'update']);
    Route::post('/journal-entries/update-status', [JournalEntryController::class, 'updateStatus']);
    Route::get('/auto-gen-jre-vou-no', [JournalEntryController::class, 'autoGenerateJournalVouNo']);

    // Debit Vouchers
    Route::prefix('journal')->group(function () {
        Route::get('/debit-vouchers', [DebitVoucherController::class, 'index']);
        Route::get('/debit-vouchers/{id}', [DebitVoucherController::class, 'show']);
        Route::post('/debit-vouchers/store', [DebitVoucherController::class, 'store']);
        Route::post('/debit-vouchers/{id}/update', [DebitVoucherController::class, 'update']);
        Route::delete('/debit-vouchers/{id}', [DebitVoucherController::class, 'destroy']);
        Route::post('/debit-vouchers/{id}/status', [DebitVoucherController::class, 'updateStatus']);
    });

    // =====================================================
    // PAYMENTS
    // =====================================================
    // Payment Receive
    Route::apiResource('pr-infos', PaymentReceiveInfoController::class);
    Route::get('/auto-gen-next-vou-no', [PaymentReceiveInfoController::class, 'autoGenerateNextVouNo']);
    Route::post('/update-payment-receive-status/{id}', [PaymentReceiveInfoController::class, 'updateStatus']);
    Route::post('/multiStatus', [PaymentReceiveInfoController::class, 'updateMultiStatus']);
    Route::post('/payment-receive-info-update/{id}', [PaymentReceiveInfoController::class, 'update']);

    // Payment Payable
    Route::apiResource('pp-infos', PaymentPayableController::class);
    Route::post('/pp-infos/{id}/update', [PaymentPayableController::class, 'update']);
    Route::post('/pp-infos/{id}/update-status', [PaymentPayableController::class, 'updateStatus']);
    Route::delete('/pp-infos/{id}/delete', [PaymentPayableController::class, 'delete']);
    Route::get('/auto-gen-pay-vou-no', [PaymentPayableController::class, 'autoGeneratePayVouNo']);

    // =====================================================
    // REPORTS
    // =====================================================
    Route::post('/dealer-ledger-report/{id}', [LedgerReportController::class, 'dealerLedgerReport']);
    Route::post('/bank-ledger-report/{id}', [LedgerReportController::class, 'bankLedgerReport']);
    Route::post('/dealer-closing-balance-report', [LedgerReportController::class, 'getDealerClosingBalanceReport']);
    Route::post('/chart-of-head-ledger-report/{id}', [LedgerReportController::class, 'chartOfHeadLedgerReport']);
    Route::get('/bank-closing-balance-report', [LedgerReportController::class, 'getBankClosingBalanceReport']);
    Route::get('payment-receive-reports', [PaymentReceiveReportController::class, 'index']);
    Route::get('filtered-bank-summary', [PaymentReceiveReportController::class, 'getFilteredCollectionSummary']);
    Route::get('company-bank-summary', [PaymentReceiveReportController::class, 'getCompanyWiseBankSummary']);
    // =====================================================
    // AUDIT & LOGS
    // =====================================================
    Route::apiResource('audit-logs', AuditLogController::class);
    Route::get('/audit-logs/{model_type}/{model_id}', [AuditLogController::class, 'getAuditLogsByModel']);

    // User Activity
    Route::get('/get/list', [UserActivityController::class, 'index'])->middleware('permission:userActivity.read');
    Route::get('/get/useracti_list', [UserActivityController::class, 'useracti_list'])->middleware('permission:userActivity.read');
    Route::get('/export/useractivity/csv', [UserActivityController::class, 'exportExcel'])->middleware('permission:userActivity.print');
    Route::delete('/delete/user/list', [UserActivityController::class, 'destroy'])->middleware('permission:userActivity.delete');

    // Log Activity
    Route::get('/get/log/list', [LogActivityController::class, 'index'])->middleware('permission:logActivity.read');
    Route::delete('/delete/log/list', [LogActivityController::class, 'destroy'])->middleware('permission:logActivity.delete');

    // =====================================================
    // NOTIFICATIONS
    // =====================================================
    Route::apiResource('notifications', NotificationController::class);
    Route::put('/notifications/{id}/mark-as-read', [NotificationController::class, 'markAsRead']);
    Route::get('/notifications/unread', [NotificationController::class, 'getUnreadNotifications']);

    // =====================================================
    // MISC VIEWS
    // =====================================================
    Route::get('/dealer-view-all', [AllViewController::class, 'dealerAllView']);
    Route::get('/sector-view-all', [AllViewController::class, 'sectorAllView']);
    Route::get('/productType', [AllViewController::class, 'productType']);

    // Account Receivable
    Route::apiResource('account-receivables', AccountReceivableController::class);


    // Product Requests
    Route::prefix('product-requests')->group(function () {
        // Approval and reporting
        Route::get('/approvals/pending', [ProductRequestController::class, 'pendingApprovals'])->middleware('permission:product_request.approve');
        Route::get('/workspace', [ProductRequestController::class, 'workspace'])->middleware('permission:product_request.read');
        Route::get('/context/request-brief', [ProductRequestController::class, 'requestBrief'])->middleware('permission:product_request.read');
        Route::get('/context/item-workspace', [ProductRequestController::class, 'itemWorkspace'])->middleware('permission:product_request.read');
        Route::get('/summary', [ProductRequestController::class, 'summary'])->middleware('permission:product_request.read');
        Route::get('/context/recent-demand', [ProductRequestController::class, 'recentDemand'])->middleware('permission:product_request.read');
        Route::get('/reports/analytics', [ProductRequestController::class, 'analytics'])->middleware('permission:product_request.read');
        Route::get('/reports/pending-aging', [ProductRequestController::class, 'pendingAging'])->middleware('permission:product_request.read');
        Route::get('/export', [ProductRequestController::class, 'export'])->middleware('permission:product_request.read');
        Route::post('/upload-item-image', [ProductRequestController::class, 'uploadItemImage']);

        // Standard CRUD
        Route::get('/', [ProductRequestController::class, 'index'])->middleware('permission_any:product_request.read,stock_transfer.create,stock_transfer.read,purchase_requisition.create');
        Route::post('/', [ProductRequestController::class, 'store'])->middleware('permission:product_request.create');
        Route::get('/{productRequest}', [ProductRequestController::class, 'show'])->middleware('permission_any:product_request.read,stock_transfer.create,stock_transfer.read,purchase_requisition.create')->whereNumber('productRequest');
        Route::put('/{productRequest}', [ProductRequestController::class, 'update'])->middleware('permission:product_request.update')->whereNumber('productRequest');
        Route::delete('/{productRequest}', [ProductRequestController::class, 'destroy'])->middleware('permission:product_request.delete')->whereNumber('productRequest');
        
        // Status Actions
        Route::post('/{productRequest}/submit', [ProductRequestController::class, 'submit'])->middleware('permission:product_request.submit')->whereNumber('productRequest');
        Route::post('/{productRequest}/sector-approve', [ProductRequestController::class, 'sectorApprove'])->middleware('permission:product_request.sectorApprove')->whereNumber('productRequest');
        Route::post('/{productRequest}/approve', [ProductRequestController::class, 'approve'])->middleware('permission:product_request.approve')->whereNumber('productRequest');
         Route::post('/{productRequest}/transfer', [ProductRequestController::class, 'transfer'])->middleware('permission:product_request.transfer')->whereNumber('productRequest');
        Route::post('/{productRequest}/reject', [ProductRequestController::class, 'reject'])->middleware('permission:product_request.reject')->whereNumber('productRequest');
        Route::post('/{productRequest}/cancel', [ProductRequestController::class, 'cancel'])->middleware('permission:product_request.cancel')->whereNumber('productRequest');
        Route::post('/{productRequest}/priority', [ProductRequestController::class, 'updatePriority'])->middleware('permission:product_request.update')->whereNumber('productRequest');
        Route::post('/{productRequest}/items/{item}/status', [ProductRequestController::class, 'updateItemStatus']);
        
        // Approval
        Route::get('/{productRequest}/approval-history', [ProductRequestController::class, 'approvalHistory'])->middleware('permission:product_request.read')->whereNumber('productRequest');
        
        // Items Management
        Route::post('/{productRequest}/items', [ProductRequestController::class, 'addItem'])->middleware('permission:product_request.update')->whereNumber('productRequest');
        Route::put('/{productRequest}/items/{item}', [ProductRequestController::class, 'updateItem'])->middleware('permission:product_request.update')->whereNumber('productRequest')->whereNumber('item');
        Route::delete('/{productRequest}/items/{item}', [ProductRequestController::class, 'removeItem'])->middleware('permission:product_request.update')->whereNumber('productRequest')->whereNumber('item');
        
        // Print
        Route::get('/{productRequest}/print', [ProductRequestController::class, 'print'])->middleware('permission:product_request.print')->whereNumber('productRequest');
    });
    // Purchase Requisitions
    Route::prefix('purchase-requisitions')->group(function () {
    Route::get('/workspace', [PurchaseRequisitionController::class, 'workspace'])->middleware('permission:purchase_requisition.read');
    Route::get('/item-workspace', [PurchaseRequisitionController::class, 'itemWorkspace'])->middleware('permission:purchase_requisition.read');
    Route::get('/', [PurchaseRequisitionController::class, 'index'])->middleware('permission_any:purchase_requisition.read,rfq.create,purchase_order.create,quotation.create');
    Route::get('/summary', [PurchaseRequisitionController::class, 'summary'])->middleware('permission:purchase_requisition.read');
    Route::get('/recent-demand', [PurchaseRequisitionController::class, 'recentDemand'])->middleware('permission:purchase_requisition.read');
    
    // Standard CRUD (SAME as ProductRequest)
    Route::post('/', [PurchaseRequisitionController::class, 'store'])->middleware('permission:purchase_requisition.create');
    Route::post('/create-from-recheck', [PurchaseRequisitionController::class, 'store'])->middleware('permission:purchase_requisition.create');
    Route::get('/{purchaseRequisition}', [PurchaseRequisitionController::class, 'show'])->middleware('permission_any:purchase_requisition.read,rfq.create,purchase_order.create,quotation.create')->whereNumber('purchaseRequisition');
    Route::put('/{purchaseRequisition}', [PurchaseRequisitionController::class, 'update'])->middleware('permission:purchase_requisition.update')->whereNumber('purchaseRequisition');
    Route::delete('/{purchaseRequisition}', [PurchaseRequisitionController::class, 'destroy'])->middleware('permission:purchase_requisition.delete')->whereNumber('purchaseRequisition');
    
    // Status & Approval Actions (SAME as ProductRequest)
    Route::post('/{purchaseRequisition}/submit', [PurchaseRequisitionController::class, 'submit'])->middleware('permission:purchase_requisition.submit')->whereNumber('purchaseRequisition');
    Route::post('/{purchaseRequisition}/approve', [PurchaseRequisitionController::class, 'approve'])->middleware('permission:purchase_requisition.approve')->whereNumber('purchaseRequisition');
    Route::post('/{purchaseRequisition}/reject', [PurchaseRequisitionController::class, 'reject'])->middleware('permission:purchase_requisition.reject')->whereNumber('purchaseRequisition');
    Route::post('/{purchaseRequisition}/cancel', [PurchaseRequisitionController::class, 'cancel'])->middleware('permission:purchase_requisition.update')->whereNumber('purchaseRequisition');
    
    // Pending Approvals (SAME as ProductRequest)
    Route::get('/pending-approvals', [PurchaseRequisitionController::class, 'pendingApprovals'])->middleware('permission:purchase_requisition.approve');
    
    // Approval History (SAME as ProductRequest)
    Route::get('/{purchaseRequisition}/approval-history', [PurchaseRequisitionController::class, 'approvalHistory'])->middleware('permission:purchase_requisition.read')->whereNumber('purchaseRequisition');
    
    // Item Management (SAME as ProductRequest)
    Route::post('/{purchaseRequisition}/items', [PurchaseRequisitionController::class, 'addItem'])->middleware('permission:purchase_requisition.update')->whereNumber('purchaseRequisition');
    Route::put('/{purchaseRequisition}/items/{item}', [PurchaseRequisitionController::class, 'updateItem'])->middleware('permission:purchase_requisition.update')->whereNumber('purchaseRequisition')->whereNumber('item');
    Route::delete('/{purchaseRequisition}/items/{item}', [PurchaseRequisitionController::class, 'removeItem'])->middleware('permission:purchase_requisition.update')->whereNumber('purchaseRequisition')->whereNumber('item');
    
    // Priority Updates (SAME as ProductRequest)
    Route::post('/{purchaseRequisition}/priority', [PurchaseRequisitionController::class, 'updatePriority'])->middleware('permission:purchase_requisition.update')->whereNumber('purchaseRequisition');
    
    // Print (SAME as ProductRequest)
    Route::get('/{purchaseRequisition}/print', [PurchaseRequisitionController::class, 'print'])->middleware('permission:purchase_requisition.print')->whereNumber('purchaseRequisition');
    
    // Reports & Analytics (KEPT - PR-specific)
    Route::get('/analytics', [PurchaseRequisitionController::class, 'analytics'])->middleware('permission:purchase_requisition.read');
    Route::get('/pending-aging', [PurchaseRequisitionController::class, 'pendingAging'])->middleware('permission:purchase_requisition.read');
    Route::get('/export', [PurchaseRequisitionController::class, 'export'])->middleware('permission:purchase_requisition.read');
    
    // PR-SPECIFIC ROUTES (KEPT - Business logic specific)
    Route::get('/convertible-requests', [PurchaseRequisitionController::class, 'getConvertibleRequests'])->middleware('permission_any:purchase_requisition.read,purchase_requisition.create');
    Route::post('/from-requests', [PurchaseRequisitionController::class, 'createFromRequests'])->middleware('permission:purchase_requisition.create');
    Route::get('/planner-snapshot', [PurchaseRequisitionController::class, 'plannerSnapshot'])->middleware('permission:purchase_requisition.read');
    Route::get('/planner-direct-products', [PurchaseRequisitionController::class, 'plannerDirectProducts'])->middleware('permission:purchase_requisition.read');
    Route::post('/planner/process', [PurchaseRequisitionController::class, 'processPlanner'])->middleware('permission:purchase_requisition.create');
    Route::get('/ready/rfq', [PurchaseRequisitionController::class, 'readyForRfq'])->middleware('permission_any:purchase_requisition.read,rfq.create');
    Route::get('/ready/po', [PurchaseRequisitionController::class, 'readyForPo'])->middleware('permission_any:purchase_requisition.read,purchase_order.create');
});


Route::prefix('purchase-requisitions/recheck')->group(function () {
    Route::get('snapshot', [PurchaseRequisitionRecheckController::class, 'snapshot']);
    Route::post('process',  [PurchaseRequisitionRecheckController::class, 'process']);
});

    // RFQ
 Route::prefix('rfqs')->group(function () {
    // ================= Workspace & Dashboard =================
    Route::get('/workspace', [RfqController::class, 'workspace'])->middleware('permission:rfq.read');
    
    // ================= Lists & Search =================
    Route::get('/', [RfqController::class, 'index'])->middleware('permission_any:rfq.read,quotation.create,quotation.read');
    Route::get('/summary', [RfqController::class, 'summary'])->middleware('permission:rfq.read');
    
    // ================= CRUD =================
    Route::post('/', [RfqController::class, 'store'])->middleware('permission:rfq.create');
    Route::post('/from-pr', [RfqController::class, 'createFromPr'])->middleware('permission:rfq.create');
    Route::get('/{rfq}', [RfqController::class, 'show'])->middleware('permission_any:rfq.read,quotation.create,quotation.read')->whereNumber('rfq');
    Route::put('/{rfq}', [RfqController::class, 'update'])->middleware('permission:rfq.update')->whereNumber('rfq');
    Route::delete('/{rfq}', [RfqController::class, 'destroy'])->middleware('permission:rfq.delete')->whereNumber('rfq');
    
    // ================= Vendor Management =================
    Route::post('/{rfq}/vendors', [RfqController::class, 'addVendors'])->middleware('permission:rfq.update')->whereNumber('rfq');
    Route::delete('/{rfq}/vendors/{vendor}', [RfqController::class, 'removeVendor'])->middleware('permission:rfq.update')->whereNumber('rfq')->whereNumber('vendor');
    Route::get('/{rfq}/suggested-vendors', [RfqController::class, 'getSuggestedVendors'])->middleware('permission:rfq.read')->whereNumber('rfq');
    
    // ================= Send RFQs =================
    Route::post('/{rfq}/send', [RfqController::class, 'send'])->middleware('permission:rfq.submit')->whereNumber('rfq');
    Route::post('/{rfq}/vendors/{vendor}/send', [RfqController::class, 'sendToVendor'])->middleware('permission:rfq.submit')->whereNumber('rfq')->whereNumber('vendor');
    
    // ================= Status Actions =================
    Route::post('/{rfq}/close', [RfqController::class, 'close'])->middleware('permission:rfq.close')->whereNumber('rfq');
    Route::post('/{rfq}/cancel', [RfqController::class, 'cancel'])->middleware('permission:rfq.cancel')->whereNumber('rfq');
    
    // ================= Reports & Analytics =================
    Route::get('/analytics', [RfqController::class, 'analytics'])->middleware('permission:rfq.read');
    Route::get('/overdue', [RfqController::class, 'overdueRfqs'])->middleware('permission:rfq.read');
    
    // ================= Print & Export =================
    Route::get('/{rfq}/print', [RfqController::class, 'print'])->middleware('permission:rfq.print')->whereNumber('rfq');
    Route::get('/{rfq}/export', [RfqController::class, 'export'])->middleware('permission:rfq.print')->whereNumber('rfq');
    
    // ================= Legacy/Quotation Routes =================
    Route::get('/{rfq}/quotations', [VendorQuotationController::class, 'getByRfq'])->middleware('permission:quotation.read')->whereNumber('rfq');
    Route::get('/{rfq}/compare', [VendorQuotationController::class, 'compare'])->middleware('permission:quotation.read')->whereNumber('rfq');
    Route::post('/{rfq}/generate-comparison', [VendorQuotationController::class, 'generateComparison'])->middleware('permission:rfq.approve')->whereNumber('rfq');
    Route::get('/{rfq}/quotations-tree', [VendorQuotationController::class, 'rfqWise'])->middleware('permission:quotation.read')->whereNumber('rfq');
});

    // Quotations
    Route::prefix('quotations')->group(function () {
        Route::get('/', [VendorQuotationController::class, 'index'])->middleware('permission_any:quotation.read,purchase_order.create,purchase_order.read');
        Route::post('/', [VendorQuotationController::class, 'store'])->middleware('permission:quotation.create');
        Route::post('/phone-pr', [VendorQuotationController::class, 'storePhonePr'])->middleware('permission:quotation.create');
        Route::post('/phone-pr/batch-approve', [VendorQuotationController::class, 'batchApprovePhonePr'])->middleware('permission:quotation.approve');
        Route::get('/{vendorQuotation}', [VendorQuotationController::class, 'show'])->middleware('permission_any:quotation.read,purchase_order.create,purchase_order.read')->whereNumber('vendorQuotation');
        Route::put('/{vendorQuotation}', [VendorQuotationController::class, 'update'])->middleware('permission:quotation.update')->whereNumber('vendorQuotation');
        Route::put('/{vendorQuotation}/phone-pr', [VendorQuotationController::class, 'updatePhonePr'])->middleware('permission:quotation.update')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/phone-pr/submit', [VendorQuotationController::class, 'submitPhonePr'])->middleware('permission:quotation.update')->whereNumber('vendorQuotation');
        Route::post('/phone-pr/submit-all', [VendorQuotationController::class, 'submitAllPhonePr'])->middleware('permission:quotation.update')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/phone-pr/award-lines', [VendorQuotationController::class, 'savePhonePrAwardLines'])->middleware('permission:quotation.approve')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/phone-pr/approve', [VendorQuotationController::class, 'approvePhonePr'])->middleware('permission:quotation.approve')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/phone-pr/reject', [VendorQuotationController::class, 'rejectPhonePr'])->middleware('permission:quotation.reject')->whereNumber('vendorQuotation');
        
        Route::post('/{vendorQuotation}/submit', [VendorQuotationController::class, 'submit'])->middleware('permission:quotation.update')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/evaluate', [VendorQuotationController::class, 'evaluate'])->middleware('permission:quotation.approve')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/shortlist', [VendorQuotationController::class, 'shortlist'])->middleware('permission:quotation.approve')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/select', [VendorQuotationController::class, 'select'])->middleware('permission:quotation.approve')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/reject', [VendorQuotationController::class, 'reject'])->middleware('permission:quotation.reject')->whereNumber('vendorQuotation');
        Route::post('/{vendorQuotation}/cancel', [VendorQuotationController::class, 'cancel'])->middleware('permission:quotation.cancel')->whereNumber('vendorQuotation');
    });

    // Comparisons
    Route::get('quotation-comparisons/{comparison}', [VendorQuotationController::class, 'showComparison'])->middleware('permission:quotation.read')->whereNumber('comparison');
    Route::get('quotation-comparisons/{comparison}/print', [VendorQuotationController::class, 'printComparison'])->middleware('permission:quotation.print')->whereNumber('comparison');

  Route::prefix('purchase-orders')->group(function () {
    // NEW: Workspace & Summary (matching ProductRequestIndex)
    Route::get('/workspace', [PurchaseOrderController::class, 'workspace'])->middleware('permission:purchase_order.read');
    Route::get('/summary', [PurchaseOrderController::class, 'summary'])->middleware('permission:purchase_order.read');
    
    // NEW: Priority updates (bulk status/priority updates)
    Route::put('/{purchaseOrder}/priority', [PurchaseOrderController::class, 'updatePriority'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder');

    // CRUD
    Route::get('/', [PurchaseOrderController::class, 'index'])->middleware('permission_any:purchase_order.read,qc_inspection.create,qc_inspection.read,supplier_invoice.create,supplier_invoice.read,grn.create');
    Route::post('/', [PurchaseOrderController::class, 'store'])->middleware('permission:purchase_order.create');
    Route::post('/from-quotation', [PurchaseOrderController::class, 'createFromQuotation'])->middleware('permission:purchase_order.create');
    Route::post('/from-pr', [PurchaseOrderController::class, 'createFromPr'])->middleware('permission:purchase_order.create');
    Route::get('/approvals/pending', [PurchaseOrderController::class, 'pendingApprovals'])->middleware('permission:purchase_order.approve');
    Route::get('/reports/analytics', [PurchaseOrderController::class, 'analytics'])->middleware('permission:purchase_order.read');
    Route::get('/reports/pending-deliveries', [PurchaseOrderController::class, 'pendingDeliveries'])->middleware('permission:purchase_order.read');
    Route::get('/reports/overdue-deliveries', [PurchaseOrderController::class, 'overdueDeliveries'])->middleware('permission:purchase_order.read');
    Route::get('/export', [PurchaseOrderController::class, 'export'])->middleware('permission:purchase_order.read');
    Route::get('/{purchaseOrder}', [PurchaseOrderController::class, 'show'])->middleware('permission_any:purchase_order.read,qc_inspection.create,qc_inspection.read,supplier_invoice.create,supplier_invoice.read,grn.create')->whereNumber('purchaseOrder');
    Route::put('/{purchaseOrder}', [PurchaseOrderController::class, 'update'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder');
    Route::delete('/{purchaseOrder}', [PurchaseOrderController::class, 'destroy'])->middleware('permission:purchase_order.delete')->whereNumber('purchaseOrder');
    
    // Items
    Route::post('/{purchaseOrder}/items', [PurchaseOrderController::class, 'addItem'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder');
    Route::put('/{purchaseOrder}/items/{item}', [PurchaseOrderController::class, 'updateItem'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder')->whereNumber('item');
    Route::delete('/{purchaseOrder}/items/{item}', [PurchaseOrderController::class, 'removeItem'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder')->whereNumber('item');
    
    // Schedules
    Route::get('/{purchaseOrder}/schedules', [PurchaseOrderController::class, 'getSchedules'])->middleware('permission:purchase_order.read')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/schedules', [PurchaseOrderController::class, 'addSchedule'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder');
    Route::put('/{purchaseOrder}/schedules/{schedule}', [PurchaseOrderController::class, 'updateSchedule'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder')->whereNumber('schedule');
    
    // Status Actions
    Route::post('/{purchaseOrder}/submit', [PurchaseOrderController::class, 'submit'])->middleware('permission:purchase_order.submit')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/approve', [PurchaseOrderController::class, 'approve'])->middleware('permission:purchase_order.approve')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/reject', [PurchaseOrderController::class, 'reject'])->middleware('permission:purchase_order.reject')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/send', [PurchaseOrderController::class, 'send'])->middleware('permission:purchase_order.submit')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/acknowledge', [PurchaseOrderController::class, 'acknowledge'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/cancel', [PurchaseOrderController::class, 'cancel'])->middleware('permission:purchase_order.cancel')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/close', [PurchaseOrderController::class, 'close'])->middleware('permission:purchase_order.update')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/complete', [PurchaseOrderController::class, 'complete']);
    // Approvals
    Route::get('/{purchaseOrder}/approval-history', [PurchaseOrderController::class, 'approvalHistory'])->middleware('permission:purchase_order.read')->whereNumber('purchaseOrder');
    
    // Related
    Route::get('/{purchaseOrder}/grns', [PurchaseOrderController::class, 'getGrns'])->middleware('permission:purchase_order.read')->whereNumber('purchaseOrder');
    Route::get('/{purchaseOrder}/invoices', [PurchaseOrderController::class, 'getInvoices'])->middleware('permission:purchase_order.read')->whereNumber('purchaseOrder');
    
    // Print & PDF
    Route::get('/{purchaseOrder}/print', [PurchaseOrderController::class, 'print'])->middleware('permission:purchase_order.print')->whereNumber('purchaseOrder');
    Route::get('/{purchaseOrder}/pdf', [PurchaseOrderController::class, 'downloadPdf'])->middleware('permission:purchase_order.print')->whereNumber('purchaseOrder');
    Route::post('/{purchaseOrder}/email', [PurchaseOrderController::class, 'emailToVendor'])->middleware('permission:purchase_order.print')->whereNumber('purchaseOrder');
});

        // po vendor sms

    Route::post('purchase-orders/{purchaseOrder}/send-sms', [PurchaseOrderController::class, 'sendSms']);


    Route::prefix('grn')->group(function () {
        Route::post('/from-qc/{po}', [GoodsReceiveNoteController::class, 'createFromQcOutcome'])->middleware('permission:grn.create');
        Route::get('/', [GoodsReceiveNoteController::class, 'index'])->middleware('permission_any:grn.read,supplier_invoice.create,supplier_invoice.read,vendor_return.create,quarantine.create,putaway.create');
        // Route::get('/grns/available-by-sector',[GoodsReceiveNoteController::class, 'getAvailableGrnsBySector']);
        Route::get('/purchase-orders/{po}/sectors/{sector}/delivery-context', [GoodsReceiveNoteController::class, 'getDeliveryContextBySector'])->middleware('permission:grn.create');
        Route::post('/', [GoodsReceiveNoteController::class, 'store'])->middleware('permission:grn.create');
        Route::post('/summary-print-records', [GoodsReceiveNoteController::class, 'recordSummaryPrint'])->middleware('permission:grn.print');
        Route::get('/unprocessed-summary', [GoodsReceiveNoteController::class, 'unprocessedSummary'])->middleware('permission_any:grn.read,supplier_invoice.create,supplier_invoice.read,vendor_return.create,quarantine.create,putaway.create');
        Route::get('/{grn}', [GoodsReceiveNoteController::class, 'show'])->middleware('permission_any:grn.read,supplier_invoice.create,supplier_invoice.read,vendor_return.create,quarantine.create,putaway.create');
        Route::put('/{grn}', [GoodsReceiveNoteController::class, 'update'])->middleware('permission:grn.update');
        Route::delete('/{grn}', [GoodsReceiveNoteController::class, 'destroy'])->middleware('permission:grn.delete');
        
        Route::post('/{grn}/items', [GoodsReceiveNoteController::class, 'addItem'])->middleware('permission:grn.update');
        Route::put('/{grn}/items/{item}', [GoodsReceiveNoteController::class, 'updateItem'])->middleware('permission:grn.update');
        Route::delete('/{grn}/items/{item}', [GoodsReceiveNoteController::class, 'removeItem'])->middleware('permission:grn.update');
        // action
        Route::post('/{grn}/receive', [GoodsReceiveNoteController::class, 'receive'])->middleware('permission:grn.update');
        Route::post('/{grn}/verify', [GoodsReceiveNoteController::class, 'verify'])->middleware('permission:grn.verify');
        Route::post('/{grn}/adjust-from-qc', [GoodsReceiveNoteController::class, 'adjustFromQc'])->middleware('permission:grn.update');
        Route::post('/{grn}/complete', [GoodsReceiveNoteController::class, 'complete'])->middleware('permission:grn.update');
        Route::post('/{grn}/cancel', [GoodsReceiveNoteController::class, 'cancel'])->middleware('permission:grn.update');
        
        Route::get('/{grn}/qc-inspections', [GoodsReceiveNoteController::class, 'getQcInspections'])->middleware('permission:grn.read');
       
        Route::post('/{grn}/print-records', [GoodsReceiveNoteController::class, 'recordPrint'])->middleware('permission:grn.print');
        Route::get('/{grn}/print', [GoodsReceiveNoteController::class, 'print'])->middleware('permission:grn.print');
    });

         // GRN vendor sms


        Route::post('grn/{grn}/send-sms', [GoodsReceiveNoteController::class, 'sendSms']);




    Route::post('/document-print-records', [DocumentPrintRecordController::class, 'store']);
    Route::post('/document-print-previews', [DocumentPrintRecordController::class, 'preview']);
    Route::get('/document-verification', [DocumentVerificationController::class, 'show']);

    // Supplier Invoices
    Route::prefix('supplier-invoices')->group(function () {
        Route::post('/bulk-verify',  [SupplierInvoiceController::class, 'bulkVerify'])->middleware('permission:supplier_invoice.verify');
        Route::post('/bulk-approve', [SupplierInvoiceController::class, 'bulkApprove'])->middleware('permission:supplier_invoice.approve');
        Route::get('/', [SupplierInvoiceController::class, 'index'])->middleware('permission:supplier_invoice.read');
        Route::post('/', [SupplierInvoiceController::class, 'store'])->middleware('permission:supplier_invoice.create');
        Route::post('/from-grn', [SupplierInvoiceController::class, 'createFromGrn'])->middleware('permission:supplier_invoice.create');
        Route::get('/{supplierInvoice}', [SupplierInvoiceController::class, 'show'])->middleware('permission:supplier_invoice.read');
        Route::put('/{supplierInvoice}', [SupplierInvoiceController::class, 'update'])->middleware('permission:supplier_invoice.update');
        Route::delete('/{supplierInvoice}', [SupplierInvoiceController::class, 'destroy'])->middleware('permission:supplier_invoice.delete');
        
        Route::post('/{supplierInvoice}/verify', [SupplierInvoiceController::class, 'verify'])->middleware('permission:supplier_invoice.verify');
        Route::post('/{supplierInvoice}/three-way-match', [SupplierInvoiceController::class, 'performThreeWayMatch'])->middleware('permission:supplier_invoice.verify');
        Route::post('/{supplierInvoice}/approve', [SupplierInvoiceController::class, 'approve'])->middleware('permission:supplier_invoice.approve');
        Route::post('/{supplierInvoice}/schedule-payment', [SupplierInvoiceController::class, 'scheduleForPayment'])->middleware('permission:payable_queue.update');
        Route::post('/{supplierInvoice}/record-payment', [SupplierInvoiceController::class, 'recordPayment'])->middleware('permission:payable_queue.approve');
        Route::post('/{supplierInvoice}/post-accounting', [SupplierInvoiceController::class, 'postToAccounting'])->middleware('permission:payable_queue.approve');
        Route::post('/{supplierInvoice}/cancel', [SupplierInvoiceController::class, 'cancel']);
        Route::delete('/{supplierInvoice}', [SupplierInvoiceController::class, 'destroy']);
        Route::get('/reports/due', [SupplierInvoiceController::class, 'dueInvoices'])->middleware('permission:supplier_invoice.read');
        Route::get('/reports/overdue', [SupplierInvoiceController::class, 'overdueInvoices'])->middleware('permission:supplier_invoice.read');
        Route::get('/reports/aging', [SupplierInvoiceController::class, 'agingReport'])->middleware('permission:supplier_invoice.read');
    });

    // Credit & Debit Notes
    Route::prefix('credit-notes')->group(function () {
        Route::get('/', [CreditNoteController::class, 'index'])->middleware('permission:credit_note.read');
        Route::post('/', [CreditNoteController::class, 'store'])->middleware('permission:credit_note.create');
        Route::get('/{creditNote}', [CreditNoteController::class, 'show'])->middleware('permission:credit_note.read');
        Route::put('/{creditNote}', [CreditNoteController::class, 'update'])->middleware('permission:credit_note.update');
        Route::patch('/{creditNote}', [CreditNoteController::class, 'update'])->middleware('permission:credit_note.update');
        Route::delete('/{creditNote}', [CreditNoteController::class, 'destroy'])->middleware('permission:credit_note.delete');
        Route::post('/{creditNote}/apply', [CreditNoteController::class, 'apply'])->middleware('permission:credit_note.approved');
    });
    Route::post('/credit/status/update/{id}', [CreditNoteController::class, 'statusUpdate'])->middleware('permission:credit_note.approved');

    Route::prefix('debit-notes')->group(function () {
        Route::get('/', [DebitNoteController::class, 'index'])->middleware('permission:debit_note.read');
        Route::post('/', [DebitNoteController::class, 'store'])->middleware('permission:debit_note.create');
        Route::get('/{debitNote}', [DebitNoteController::class, 'show'])->middleware('permission:debit_note.read');
        Route::put('/{debitNote}', [DebitNoteController::class, 'update'])->middleware('permission:debit_note.update');
        Route::patch('/{debitNote}', [DebitNoteController::class, 'update'])->middleware('permission:debit_note.update');
        Route::delete('/{debitNote}', [DebitNoteController::class, 'destroy'])->middleware('permission:debit_note.delete');
    });
    Route::post('/debit/status/update/{id}', [DebitNoteController::class, 'statusUpdate'])->middleware('permission:debit_note.approved');



    // QC Departments
    Route::prefix('qc-departments')->group(function () {
        Route::get('/summary', [QcDepartmentController::class, 'summary'])->middleware('permission:qc_department.read');
        Route::get('/my', [QcDepartmentController::class, 'myDepartments']);
        Route::get('/', [QcDepartmentController::class, 'index'])->middleware('permission:qc_department.read');
        Route::post('/', [QcDepartmentController::class, 'store'])->middleware('permission:qc_department.create');
        Route::get('/{qcDepartment}', [QcDepartmentController::class, 'show'])->middleware('permission:qc_department.read');
        Route::put('/{qcDepartment}', [QcDepartmentController::class, 'update'])->middleware('permission:qc_department.update');
        Route::delete('/{qcDepartment}', [QcDepartmentController::class, 'destroy'])->middleware('permission:qc_department.delete');
        Route::post('/{qcDepartment}/activate', [QcDepartmentController::class, 'activate'])->middleware('permission:qc_department.update');
        Route::post('/{qcDepartment}/deactivate', [QcDepartmentController::class, 'deactivate'])->middleware('permission:qc_department.update');
        Route::post('/{qcDepartment}/assign-users', [QcDepartmentController::class, 'assignUsers'])->middleware('permission:qc_department.assign_users');
        Route::delete('/{qcDepartment}/users/{userId}', [QcDepartmentController::class, 'removeUser'])->middleware('permission:qc_department.assign_users');
    });

    // QC Inspections
    Route::prefix('qc-inspections')->group(function () {
        Route::get('/', [QcInspectionController::class, 'index'])->middleware('permission_any:qc_inspection.read,grn.create,quarantine.create,putaway.create');
        Route::post('/', [QcInspectionController::class, 'store'])->middleware('permission:qc_inspection.create');
        Route::get('/eligible-pos', [QcInspectionController::class, 'eligiblePos'])->middleware('permission:qc_inspection.create');
        Route::get('/tracking-preview', [QcInspectionController::class, 'trackingPreview'])->middleware('permission:qc_inspection.create');
        Route::post('/po/{purchaseOrder}', [QcInspectionController::class, 'createForPo'])->middleware('permission:qc_inspection.create');
        Route::post('/po/{purchaseOrder}/bulk', [QcInspectionController::class, 'bulkCreateFromPo'])->middleware('permission:qc_inspection.create');
        Route::get('/pending', [QcInspectionController::class, 'pendingInspections'])->middleware('permission:qc_inspection.read');
        Route::get('/po/{purchaseOrder}', [QcInspectionController::class, 'byPo'])->middleware('permission:qc_inspection.read');
        Route::get('/reports/analytics', [QcInspectionController::class, 'analytics'])->middleware('permission:qc_inspection.read');
        Route::get('/vendor/{vendor}/performance', [QcInspectionController::class, 'vendorPerformance'])->middleware('permission:qc_inspection.read');
        Route::get('/{qcInspection}/warnings', [QcStandardController::class, 'warnings'])->middleware('permission:qc_inspection.read');
        Route::get('/{qcInspection}', [QcInspectionController::class, 'show'])->middleware('permission_any:qc_inspection.read,grn.create,quarantine.create,putaway.create');
        Route::put('/{qcInspection}', [QcInspectionController::class, 'update'])->middleware('permission:qc_inspection.update');
        Route::put('/{qcInspection}/chunks/{chunk}', [QcInspectionController::class, 'updateChunk'])
            ->middleware('permission:qc_inspection.update')
            ->whereNumber(['qcInspection', 'chunk']);
        
        Route::post('/{qcInspection}/start', [QcInspectionController::class, 'start'])->middleware('permission:qc_inspection.update');
        Route::post('/{qcInspection}/record-results', [QcInspectionController::class, 'recordResults'])->middleware('permission:qc_inspection.update');
        Route::post('/{qcInspection}/complete', [QcInspectionController::class, 'complete'])->middleware('permission:qc_inspection.approve');
        Route::post('/{qcInspection}/receive', [QcInspectionController::class, 'receive'])->middleware('permission:qc_inspection.approve');
        Route::post('/{qcInspection}/waive', [QcInspectionController::class, 'waive'])->middleware('permission:qc_inspection.approve');
        Route::post('/{qcInspection}/cancel', [QcInspectionController::class, 'cancel'])->middleware('permission:qc_inspection.update');
        Route::post('/{qcInspection}/handle-failed', [QcInspectionController::class, 'handleFailedItems'])->middleware('permission:qc_inspection.update');
        Route::get('/{qcInspection}/print', [QcInspectionController::class, 'print'])->middleware('permission:qc_inspection.print');
    });

    Route::prefix('qc-failed-items')->group(function () {
        Route::get('/', [QcFailedItemController::class, 'index'])->middleware('permission:qc_failed_item.read');
        Route::get('/summary', [QcFailedItemController::class, 'summary'])->middleware('permission:qc_failed_item.read');
        Route::get('/{qcFailedItem}', [QcFailedItemController::class, 'show'])->middleware('permission:qc_failed_item.read');
        Route::post('/{qcFailedItem}/return-to-vendor', [QcFailedItemController::class, 'returnToVendor'])->middleware('permission:qc_failed_item.return');
    });

    Route::prefix('qc-standards')->group(function () {
        Route::get('/', [QcStandardController::class, 'index'])->middleware('permission:qc_standard.read');
        Route::post('/', [QcStandardController::class, 'store'])->middleware('permission:qc_standard.create');
        Route::put('/{qcStandard}', [QcStandardController::class, 'update'])->middleware('permission:qc_standard.update');
    });

    Route::get('qc-inspections/{qcInspection}/warnings', [QcStandardController::class, 'warnings'])->middleware('permission:qc_inspection.read');
    Route::post('qc-warnings/{qcWarningLog}/resolve', [QcStandardController::class, 'resolveWarning'])->middleware('permission:qc_inspection.approve');

    // Putaway routes retired from runtime. Historical data remains in DB.


    Route::prefix('stock')->group(function () {
        Route::get('/', [StockController::class, 'index'])->middleware('permission_any:stock.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,cycle_count.create,material_return.create');
        Route::get('/current-snapshot', [StockController::class, 'currentSnapshot'])->middleware('permission_any:stock.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,cycle_count.create,material_return.create');
        Route::get('/batch-numbers/selector', [StockController::class, 'batchNumberSelector'])->middleware('permission_any:stock.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,cycle_count.create,material_return.create');
        Route::get('/reservations', [StockController::class, 'reservations'])->middleware('permission:stock.read');
        Route::get('/{stock}', [StockController::class, 'show'])->whereNumber('stock')->middleware('permission:stock.read');
        Route::get('/product/{product}', [StockController::class, 'getByProduct'])->middleware('permission_any:stock.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,cycle_count.create,material_return.create');
        Route::get('/sector/{sector}', [StockController::class, 'getBySector'])->middleware('permission_any:stock.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,cycle_count.create,material_return.create');
        Route::post('/stock-create', [StockController::class, 'store']);
        // Action-based routes
        Route::post('/reservations/{id}/issue', [StockController::class, 'issue']);
        Route::post('/reservations/{id}/cancel', [StockController::class, 'cancel']);

        Route::post('/{stock}/adjust', [StockController::class, 'adjust'])->whereNumber('stock')->middleware('permission:stock.adjust');
        Route::post('/{stock}/transfer', [StockController::class, 'transfer'])->whereNumber('stock')->middleware('permission:stock.adjust');
        Route::post('/{stock}/reserve', [StockController::class, 'reserve'])->whereNumber('stock')->middleware('permission:stock_reservation.create');
        Route::delete('/reservations/{reservation}', [StockController::class, 'releaseReservation'])->middleware('permission:stock_reservation.release');

        Route::get('/reports/summary', [StockController::class, 'summary'])->middleware('permission:stock.read');
        Route::get('/reports/movement', [StockController::class, 'movement'])->middleware('permission:stock.read');
        Route::get('/reports/aging', [StockController::class, 'aging'])->middleware('permission:stock.read');
        Route::get('/reports/low-stock', [StockController::class, 'lowStock'])->middleware('permission:stock.read');
        Route::get('/reports/expiring', [StockController::class, 'expiring'])->middleware('permission:stock.read');
        Route::get('/reports/expired', [StockController::class, 'expired'])->middleware('permission:stock.read');
        
        Route::get('/export', [StockController::class, 'export'])->middleware('permission:stock.print');
        Route::get('/reservations/{id}', [StockController::class, 'reservationShow'])->middleware('permission:stock.read');
    });

    // Per-serial registry (one row per serial per product). Read-only —
    // rows are maintained automatically by the serial-touching flows.
    Route::prefix('product-serials')->group(function () {
        Route::get('/', [ProductSerialController::class, 'index'])->middleware('permission_any:stock.read,stock_custody.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,material_return.create');
    });
    Route::get('/products/{product}/serials', [ProductSerialController::class, 'forProduct'])->middleware('permission_any:stock.read,stock_custody.read,stock_issue.create,stock_transfer.create,stock_receive.create,quarantine.create,stock_custody.create,warranty_claim.create,material_return.create');

    // vehicle custody (stock_custody) routes

    Route::get('stock-custody/vehicle-options', [StockCustodyController::class, 'vehicleOptions']);
    Route::get('stock-custody/vehicle-summary', [StockCustodyController::class, 'vehicleSummary']);
    Route::get('stock-custody/vehicle-product-options', [StockCustodyController::class, 'vehicleProductOptions']);
    Route::get('stock-custody/vehicle-category-options', [StockCustodyController::class, 'vehicleCategoryOptions']);

    // user custody (stock_custody) routes

    Route::get('stock-custody/user-summary', [StockCustodyController::class, 'userSummary']);
    Route::get('stock-custody/user-options', [StockCustodyController::class, 'userFilterOptions']);


    Route::prefix('stock-custody')->group(function () {
        Route::get('/', [StockCustodyController::class, 'index'])->middleware('permission:stock_custody.read');
        Route::post('/assign', [StockCustodyController::class, 'assign'])->middleware('permission:stock_custody.create');
        Route::get('/{stockCustody}', [StockCustodyController::class, 'show'])->middleware('permission:stock_custody.read');
        Route::put('/{stockCustody}', [StockCustodyController::class, 'update'])->middleware('permission:stock_custody.update');
        Route::post('/{stockCustody}/return', [StockCustodyController::class, 'returnQty'])->middleware('permission:stock_custody.return');
        Route::post('/{stockCustody}/transfer', [StockCustodyController::class, 'transfer'])->middleware('permission:stock_custody.update');
    });

    Route::get('users/{user}/stock-summary', [StockCustodyController::class, 'userStockSummary'])->middleware('permission:stock_custody.read');

    // Used stock details (sector + custody recipient breakdown)
    Route::prefix('used-stock')->group(function () {
        Route::get('/details', [UsedStockDetailsController::class, 'index'])->middleware('permission_any:stock.read,stock_custody.read');
        Route::get('/details/{summaryKey}/lines', [UsedStockDetailsController::class, 'detailLines'])->middleware('permission_any:stock.read,stock_custody.read');
    });

    Route::prefix('vehicles')->group(function () {
        Route::get('/selector', [VehicleController::class, 'selector']);
        Route::get('/', [VehicleController::class, 'index'])->middleware('permission:vehicle.read');
        Route::post('/', [VehicleController::class, 'store'])->middleware('permission:vehicle.create');
        Route::post('/sync-transport', [VehicleController::class, 'syncTransport'])->middleware('permission_any:vehicle.create,vehicle.update');
        Route::get('/sync-companies', [VehicleController::class, 'syncCompanies'])->middleware('permission_any:vehicle.create,vehicle.update');
        Route::put('/sync-company', [VehicleController::class, 'setSyncCompany'])->middleware('permission_any:vehicle.create,vehicle.update');
        Route::get('/{vehicle}', [VehicleController::class, 'show'])->middleware('permission:vehicle.read');
        Route::put('/{vehicle}', [VehicleController::class, 'update'])->middleware('permission:vehicle.update');
    });

    Route::prefix('transport-vehicles')->group(function () {
        Route::get('/active', [TransportVehicleController::class, 'activeList'])
            ->middleware('permission_any:quarantine.create,quarantine.update,quarantine.read,vehicle.read,stock_custody.create');
        Route::get('/{externalId}/maintenance-history', [TransportVehicleController::class, 'maintenanceHistory'])
            ->middleware('permission_any:quarantine.create,quarantine.update,quarantine.read,vehicle.read');
        Route::post('/ensure', [TransportVehicleController::class, 'ensure'])
            ->middleware('permission_any:quarantine.create,quarantine.update,stock_custody.create,vehicle.create');
    });

    Route::prefix('sector-stock')->group(function () {
        Route::get('/{sector}/overview', [SectorStockController::class, 'overview'])->middleware('permission:sector_stock.read');
        Route::get('/{sector}/products', [SectorStockController::class, 'products'])->middleware('permission:sector_stock.read');
        Route::get('/{sector}/policies', [SectorStockController::class, 'policies'])->middleware('permission:sector_stock.read');
        Route::post('/{sector}/policies', [SectorStockController::class, 'storePolicy'])->middleware('permission:sector_stock.update');
        Route::put('/policies/{policy}', [SectorStockController::class, 'updatePolicy'])->middleware('permission:sector_stock.update');
        Route::get('/{sector}/movements', [SectorStockController::class, 'movements'])->middleware('permission:sector_stock.read');
        Route::post('/{sector}/adjust', [SectorStockController::class, 'adjust'])->middleware('permission:sector_stock.adjust');
    });

    // Stock alert configuration (sector_stock_policies — thresholds, not runtime stock_alerts)
    Route::prefix('stock-alert-configurations')->group(function () {
        Route::get('/', [StockAlertConfigurationController::class, 'index'])->middleware('permission:sector_stock.read');
        Route::get('/summary', [StockAlertConfigurationController::class, 'summary'])->middleware('permission:sector_stock.read');
        Route::post('/check', [StockAlertConfigurationController::class, 'check'])->middleware('permission:sector_stock.read');
        Route::post('/', [StockAlertConfigurationController::class, 'store'])->middleware('permission:sector_stock.update');
        Route::get('/{configuration}', [StockAlertConfigurationController::class, 'show'])->middleware('permission:sector_stock.read');
        Route::put('/{configuration}', [StockAlertConfigurationController::class, 'update'])->middleware('permission:sector_stock.update');
        Route::delete('/{configuration}', [StockAlertConfigurationController::class, 'destroy'])->middleware('permission:sector_stock.update');
    });

    // Stock Ledger
    Route::prefix('stock-ledger')->group(function () {
        Route::get('/document', [StockLedgerController::class, 'getByDocument'])->middleware('permission:stock.read');
        Route::get('/daily-movements', [StockLedgerController::class, 'dailyMovements'])->middleware('permission:stock.read');
        Route::get('/export', [StockLedgerController::class, 'export'])->middleware('permission:stock.print');
        Route::get('/', [StockLedgerController::class, 'index'])->middleware('permission:stock.read');
        Route::get('/{stockLedger}', [StockLedgerController::class, 'show'])->middleware('permission:stock.read');
        Route::get('/product/{product}', [StockLedgerController::class, 'getByProduct'])->middleware('permission:stock.read');
        Route::get('/sector/{sector}', [StockLedgerController::class, 'getBySector'])->middleware('permission:stock.read');
    });

    // Stock Insights (bird's-eye stock conditions, movement trace, flow map)
    Route::prefix('stock-insights')->group(function () {
        Route::get('/overview', [StockInsightsController::class, 'overview'])->middleware('permission:stock.read');
        Route::get('/movements', [StockInsightsController::class, 'movements'])->middleware('permission:stock.read');
        Route::get('/flow', [StockInsightsController::class, 'flow'])->middleware('permission:stock.read');
        Route::get('/category-summary', [StockInsightsController::class, 'categorySummary'])->middleware('permission:stock.read');
        Route::get('/all-stock', [StockInsightsController::class, 'allStock'])->middleware('permission:stock.read');
    });

    // Valuation
    Route::prefix('stock-valuation')->group(function () {
        Route::get('/', [StockValuationController::class, 'index'])->middleware('permission:stock.read');
        Route::post('/calculate', [StockValuationController::class, 'calculate'])->middleware('permission:stock.adjust');
        Route::get('/report', [StockValuationController::class, 'valuationReport'])->middleware('permission:stock.print');
        Route::post('/close-period', [StockValuationController::class, 'closePeriod'])->middleware('permission:stock.adjust');
    });

    // Alerts
    Route::prefix('stock-alerts')->group(function () {
        Route::get('/', [StockAlertController::class, 'index'])->middleware('permission:stock.read');
        Route::get('/snoozed', [StockAlertController::class, 'snoozed'])->middleware('permission:stock.read');
        Route::get('/summary', [StockAlertController::class, 'summary'])->middleware('permission:stock.read');
        Route::get('/settings', [StockAlertController::class, 'settings'])->middleware('permission:stock.read');
        Route::get('/{stockAlert}', [StockAlertController::class, 'show'])->middleware('permission:stock.read');
        Route::post('/generate', [StockAlertController::class, 'generate'])->middleware('permission:stock.adjust');
        Route::post('/{stockAlert}/acknowledge', [StockAlertController::class, 'acknowledge'])->middleware('permission:stock.adjust');
        Route::post('/{stockAlert}/resolve', [StockAlertController::class, 'resolve'])->middleware('permission:stock.adjust');
        Route::post('/{stockAlert}/ignore', [StockAlertController::class, 'ignore'])->middleware('permission:stock.adjust');
        Route::post('/{stockAlert}/snooze', [StockAlertController::class, 'snooze'])->middleware('permission:stock.adjust');
        Route::post('/{stockAlert}/re-enable', [StockAlertController::class, 'reEnable'])->middleware('permission:stock.adjust');
    });


    Route::prefix('stock-transfers')->group(function () {
        Route::get('/', [StockTransferController::class, 'index'])->middleware('permission_any:stock_transfer.read,stock_receive.create,stock_receive.read');
        Route::post('/', [StockTransferController::class, 'store'])->middleware('permission:stock_transfer.create');
        Route::get('/previous-transfers', [StockTransferController::class, 'previousTransfers']);
        Route::get('/previous-transfers', [StockTransferController::class, 'previousTransfers']);
        Route::get('/reserved-stock',     [StockTransferController::class, 'reservedStock']);

        Route::get('/serial-choices', [StockTransferController::class, 'sourceSerialOptions']);
        Route::get('/{stockTransfer}/serial-options', [StockTransferController::class, 'serialOptions']);
        Route::get('/{stockTransfer}/serial-selections', [StockTransferController::class, 'serialSelections']);
        Route::post('/{stockTransfer}/serial-selections', [StockTransferController::class, 'syncSerialSelections']);

        Route::get('/{stockTransfer}', [StockTransferController::class, 'show'])->middleware('permission_any:stock_transfer.read,stock_receive.create,stock_receive.read');
        Route::put('/{stockTransfer}', [StockTransferController::class, 'update'])->middleware('permission:stock_transfer.update');
        Route::delete('/{stockTransfer}', [StockTransferController::class, 'destroy'])->middleware('permission:stock_transfer.delete');
        
        Route::post('/{stockTransfer}/items', [StockTransferController::class, 'addItem'])->middleware('permission:stock_transfer.update');
        Route::put('/{stockTransfer}/items/{item}', [StockTransferController::class, 'updateItem'])->middleware('permission:stock_transfer.update');
        Route::delete('/{stockTransfer}/items/{item}', [StockTransferController::class, 'removeItem'])->middleware('permission:stock_transfer.update');
        
        Route::post('/{stockTransfer}/submit', [StockTransferController::class, 'submit'])->middleware('permission:stock_transfer.update');
        Route::post('/{stockTransfer}/approve', [StockTransferController::class, 'approve'])->middleware('permission:stock_transfer.approve');
        Route::post('/{stockTransfer}/reject', [StockTransferController::class, 'reject'])->middleware('permission:stock_transfer.approve');
        Route::post('/{stockTransfer}/dispatch', [StockTransferController::class, 'dispatch'])->middleware('permission:stock_transfer.update');
        Route::post('/{stockTransfer}/receive', [StockTransferController::class, 'receive'])->middleware('permission:stock_transfer.update');
        Route::post('/{stockTransfer}/complete', [StockTransferController::class, 'complete'])->middleware('permission:stock_transfer.update');
        Route::post('/{stockTransfer}/cancel', [StockTransferController::class, 'cancel'])->middleware('permission:stock_transfer.update');
        
        Route::get('/reports/pending', [StockTransferController::class, 'pending'])->middleware('permission:stock_transfer.read');
        Route::get('/reports/in-transit', [StockTransferController::class, 'inTransit'])->middleware('permission:stock_transfer.read');
        Route::get('/reports/history', [StockTransferController::class, 'history'])->middleware('permission:stock_transfer.read');
        Route::get('/{stockTransfer}/print', [StockTransferController::class, 'print'])->middleware('permission:stock_transfer.print');
    });

    // stock receives

    Route::prefix('stock-receives')->group(function () {
    // Standard CRUD Operations
    Route::get('/', [StockReceiveController::class, 'index'])->middleware('permission:stock_receive.read');
    Route::post('/', [StockReceiveController::class, 'store'])->middleware('permission:stock_receive.create');
    Route::get('/{stockReceive}', [StockReceiveController::class, 'show'])->middleware('permission:stock_receive.read');
    Route::put('/{stockReceive}', [StockReceiveController::class, 'update'])->middleware('permission:stock_receive.update');
    Route::delete('/{stockReceive}', [StockReceiveController::class, 'destroy'])->middleware('permission:stock_receive.delete');
    
    // Detail Items Operations
    Route::post('/{stockReceive}/details', [StockReceiveController::class, 'addDetail'])->middleware('permission:stock_receive.update');
    Route::put('/{stockReceive}/details/{detail}', [StockReceiveController::class, 'updateDetail'])->middleware('permission:stock_receive.update');
    Route::delete('/{stockReceive}/details/{detail}', [StockReceiveController::class, 'removeDetail'])->middleware('permission:stock_receive.update');
    
    // Workflows
    Route::post('/{stockReceive}/submit', [StockReceiveController::class, 'submit'])->middleware('permission:stock_receive.update');
    Route::post('/{stockReceive}/approve', [StockReceiveController::class, 'approve'])->middleware('permission:stock_receive.approve');
});

    // Material Issues
    Route::prefix('material-issues')->group(function () {
        Route::get('/', [MaterialIssueController::class, 'index'])->middleware('permission_any:stock_issue.read,material_return.create,material_return.read');
        Route::post('/', [MaterialIssueController::class, 'store'])->middleware('permission:stock_issue.create');
        Route::get('/{materialIssue}', [MaterialIssueController::class, 'show'])->middleware('permission_any:stock_issue.read,material_return.create,material_return.read');
        Route::put('/{materialIssue}', [MaterialIssueController::class, 'update'])->middleware('permission:stock_issue.update');
        Route::delete('/{materialIssue}', [MaterialIssueController::class, 'destroy'])->middleware('permission:stock_issue.update');
        

        Route::post('/{materialIssue}/items', [MaterialIssueController::class, 'addItem'])->middleware('permission:stock_issue.update');
        Route::post('/{materialIssue}/items/auto-fifo', [MaterialIssueController::class, 'addItemAutoFifo'])->middleware('permission:stock_issue.update');

        Route::put('/{materialIssue}/items/{item}', [MaterialIssueController::class, 'updateItem'])->middleware('permission:stock_issue.update');
        Route::delete('/{materialIssue}/items/{item}', [MaterialIssueController::class, 'removeItem'])->middleware('permission:stock_issue.update');
        
        Route::post('/{materialIssue}/submit', [MaterialIssueController::class, 'submit'])->middleware('permission:stock_issue.update');
        Route::post('/{materialIssue}/approve', [MaterialIssueController::class, 'approve'])->middleware('permission:stock_issue.approve');
        Route::post('/{materialIssue}/reject', [MaterialIssueController::class, 'reject'])->middleware('permission:stock_issue.approve');
        Route::post('/{materialIssue}/issue', [MaterialIssueController::class, 'issue'])->middleware('permission:stock_issue.update');
        Route::post('/{materialIssue}/complete', [MaterialIssueController::class, 'complete'])->middleware('permission:stock_issue.update');
        Route::post('/{materialIssue}/cancel', [MaterialIssueController::class, 'cancel'])->middleware('permission:stock_issue.update');
        Route::post('/{materialIssue}/reverse', [MaterialIssueController::class, 'reverse'])->middleware('permission:stock_issue.update');
        
        Route::get('/reports/pending-approvals', [MaterialIssueController::class, 'pendingApprovals'])->middleware('permission:stock_issue.read');
        Route::get('/reports/pending-issues', [MaterialIssueController::class, 'pendingIssues'])->middleware('permission:stock_issue.read');
        Route::get('/reports/department/{department}', [MaterialIssueController::class, 'byDepartment'])->middleware('permission:stock_issue.read');
        Route::get('/reports/analytics', [MaterialIssueController::class, 'analytics'])->middleware('permission:stock_issue.read');
        Route::get('/{materialIssue}/print', [MaterialIssueController::class, 'print'])->middleware('permission:stock_issue.print');
    });

    // Material Returns
    Route::prefix('material-returns')->group(function () {
        Route::get('/', [MaterialReturnController::class, 'index'])->middleware('permission:material_return.read');
        Route::get('/serial-options', [MaterialReturnController::class, 'serialOptions']);
        Route::post('/', [MaterialReturnController::class, 'store'])->middleware('permission:material_return.create');
        Route::post('/from-issue/{materialIssue}', [MaterialReturnController::class, 'createFromIssue'])->middleware('permission:material_return.create');
        // Static collection routes must be registered before the dynamic
        // {materialReturn} routes so names such as "unassigned-items" are not
        // captured as return ids.
        Route::get('/unassigned-items', [MaterialReturnController::class, 'unassignedItems'])->middleware('permission:material_return.read');
        Route::get('/custody-products', [MaterialReturnController::class, 'custodyProducts'])->middleware('permission:material_return.read');
        Route::get('/reports/pending-inspection', [MaterialReturnController::class, 'pendingInspection'])->middleware('permission:material_return.read');
        Route::get('/reports/history', [MaterialReturnController::class, 'history'])->middleware('permission:material_return.read');

        Route::get('/{materialReturn}', [MaterialReturnController::class, 'show'])->middleware('permission:material_return.read');
        Route::put('/{materialReturn}', [MaterialReturnController::class, 'update'])->middleware('permission:material_return.update');
        Route::patch('/{materialReturn}', [MaterialReturnController::class, 'update'])->middleware('permission:material_return.update');
        Route::delete('/{materialReturn}', [MaterialReturnController::class, 'destroy'])->middleware('permission:material_return.update');

        Route::post('/{materialReturn}/items', [MaterialReturnController::class, 'addItem'])->middleware('permission:material_return.update');
        Route::put('/{materialReturn}/items/{item}', [MaterialReturnController::class, 'updateItem'])->middleware('permission:material_return.update');
        Route::patch('/{materialReturn}/items/{item}', [MaterialReturnController::class, 'updateItem'])->middleware('permission:material_return.update');
        Route::delete('/{materialReturn}/items/{item}', [MaterialReturnController::class, 'removeItem'])->middleware('permission:material_return.update');

        Route::post('/{materialReturn}/submit', [MaterialReturnController::class, 'submit'])->middleware('permission:material_return.update');
        Route::post('/{materialReturn}/inspect', [MaterialReturnController::class, 'inspect'])->middleware('permission:material_return.approve');
        Route::post('/{materialReturn}/accept', [MaterialReturnController::class, 'accept'])->middleware('permission:material_return.approve');
        Route::post('/{materialReturn}/reject', [MaterialReturnController::class, 'reject'])->middleware('permission:material_return.approve');
        Route::post('/{materialReturn}/complete', [MaterialReturnController::class, 'complete'])->middleware('permission:material_return.update');
        Route::post('/{materialReturn}/cancel', [MaterialReturnController::class, 'cancel'])->middleware('permission:material_return.update');

        Route::get('/{materialReturn}/print', [MaterialReturnController::class, 'print'])->middleware('permission:material_return.print')->name('returns.pdf');
    });



    // Wastage
    Route::prefix('wastages')->group(function () {
        Route::get('/', [WastageController::class, 'index'])->middleware('permission_any:wastage.read,disposal.create');
        Route::post('/', [WastageController::class, 'store'])->middleware('permission:wastage.create');
        Route::get('/{wastage}', [WastageController::class, 'show'])->middleware('permission_any:wastage.read,disposal.create');
        Route::put('/{wastage}', [WastageController::class, 'update'])->middleware('permission:wastage.update');
        Route::delete('/{wastage}', [WastageController::class, 'destroy'])->middleware('permission:wastage.approve');
        
        Route::post('/{wastage}/items', [WastageController::class, 'addItem'])->middleware('permission:wastage.update');
        Route::put('/{wastage}/items/{item}', [WastageController::class, 'updateItem'])->middleware('permission:wastage.update');
        Route::delete('/{wastage}/items/{item}', [WastageController::class, 'removeItem'])->middleware('permission:wastage.update');
        
        Route::post('/{wastage}/submit', [WastageController::class, 'submit'])->middleware('permission:wastage.update');
        Route::post('/{wastage}/approve', [WastageController::class, 'approve'])->middleware('permission:wastage.approve');
        Route::post('/{wastage}/cancel', [WastageController::class, 'cancel'])->middleware('permission:wastage.update');
        Route::post('/{wastage}/create-disposal', [WastageController::class, 'createDisposal'])->middleware('permission:disposal.create');
        Route::post('/{wastage}/return-to-stock', [WastageController::class, 'returnToStock'])->middleware('permission:wastage.approve');
        Route::get('/{wastage}/return-history', [WastageController::class, 'returnHistory'])->middleware('permission:wastage.read');
        
        Route::get('/reports/analytics', [WastageController::class, 'analytics'])->middleware('permission:wastage.read');
        Route::get('/reports/by-reason', [WastageController::class, 'byReason'])->middleware('permission:wastage.read');
        Route::get('/{wastage}/print', [WastageController::class, 'print'])->middleware('permission:wastage.print');
    });

    // Disposals
    Route::prefix('disposals')->group(function () {
        Route::get('/', [DisposalController::class, 'index'])->middleware('permission:disposal.read');
        Route::post('/', [DisposalController::class, 'store'])->middleware('permission:disposal.create');
        Route::post('/from-wastage/{wastage}', [DisposalController::class, 'createFromWastage'])->middleware('permission:disposal.create');
        Route::get('/{disposal}', [DisposalController::class, 'show'])->middleware('permission:disposal.read');
        Route::put('/{disposal}', [DisposalController::class, 'update'])->middleware('permission:disposal.update');
        Route::delete('/{disposal}', [DisposalController::class, 'destroy'])->middleware('permission:disposal.create');
        Route::post('/{disposal}/items', [DisposalController::class, 'addItem'])->middleware('permission:disposal.update');
        Route::put('/{disposal}/items/{item}', [DisposalController::class, 'updateItem'])->middleware('permission:disposal.update');
        Route::delete('/{disposal}/items/{item}', [DisposalController::class, 'removeItem'])->middleware('permission:disposal.update');
        
        Route::post('/{disposal}/submit', [DisposalController::class, 'submit'])->middleware('permission:disposal.update');
        Route::post('/{disposal}/approve', [DisposalController::class, 'approve'])->middleware('permission:disposal.approve');
        Route::post('/{disposal}/start', [DisposalController::class, 'start'])->middleware('permission:disposal.update');
        Route::post('/{disposal}/complete', [DisposalController::class, 'complete'])->middleware('permission:disposal.update');
        Route::post('/{disposal}/cancel', [DisposalController::class, 'cancel'])->middleware('permission:disposal.update');
        
        Route::get('/reports/summary', [DisposalController::class, 'report'])->middleware('permission:disposal.read');
        Route::get('/{disposal}/print', [DisposalController::class, 'print'])->middleware('permission:disposal.print');
    });

    // =====================================================
    // QUARANTINE, REPAIR & SCRAP
    // =====================================================

    Route::get('/stock-return-destinations/meta', [StockReturnDestinationController::class, 'meta'])
        ->middleware('permission_any:stock.read,repair_order.create,quarantine.approve,warranty_claim.create,qc_inspection.update');

    // Quarantine entity ensure / custody helpers (must be before {quarantineEntry} routes)
    Route::prefix('quarantine-entities')->group(function () {
        Route::post('/ensure', [QuarantineEntityController::class, 'ensure'])
            ->middleware('permission_any:quarantine.create,quarantine.update,stock_custody.create');
        Route::get('/custody', [QuarantineEntityController::class, 'custody'])
            ->middleware('permission_any:quarantine.create,quarantine.update,quarantine.read,stock_custody.read');
        Route::post('/record-stock', [QuarantineEntityController::class, 'recordStock'])
            ->middleware('permission:quarantine.vehicle_stock_record');
    });



    // Quarantine Entries info

        Route::get('quarantine-disposition', [QuarantineDispositionController::class, 'index']);
        Route::get('quarantine-disposition/overview', [QuarantineDispositionController::class, 'overview']);
        Route::get('quarantine-reports/transfer-justification', [QuarantineJustificationReportController::class, 'transferJustification']);
        Route::get('quarantine-reports/decisions', [QuarantineJustificationReportController::class, 'decisions']);



    // Quarantine Entries

        Route::post('quarantine/{quarantineEntry}/items/{item}/transferable',[QuarantineController::class, 'setItemTransferable']);

        // Route::prefix('quarantine/{entry}')->group(function () {
        //     Route::get('component-recoveries', [QuarantineComponentRecoveryController::class, 'index']);
        //     Route::post('component-recoveries', [QuarantineComponentRecoveryController::class, 'store']);
        //     Route::post('component-recoveries/decide-components', [QuarantineComponentRecoveryController::class, 'decideComponents']);
        //     Route::post('component-recoveries/{recovery}/approve', [QuarantineComponentRecoveryController::class, 'approve']);
        // });

    Route::prefix('quarantine')->group(function () {
        Route::get('/', [QuarantineController::class, 'index'])->middleware('permission_any:quarantine.read,repair_order.create,wastage.create,scrap_sale.create,stock_transfer.create');
        Route::post('/', [QuarantineController::class, 'store'])->middleware('permission:quarantine.create');
        Route::get('/{quarantineEntry}', [QuarantineController::class, 'show'])->middleware('permission_any:quarantine.read,repair_order.create,wastage.create,scrap_sale.create,stock_transfer.create');
        Route::put('/{quarantineEntry}', [QuarantineController::class, 'update'])->middleware('permission:quarantine.update');
        Route::delete('/{quarantineEntry}', [QuarantineController::class, 'destroy'])->middleware('permission:quarantine.approve');

        Route::post('/{quarantineEntry}/items', [QuarantineController::class, 'addItem'])->middleware('permission:quarantine.update');
        Route::put('/{quarantineEntry}/items/{item}', [QuarantineController::class, 'updateItem'])->middleware('permission:quarantine.update');
        Route::delete('/{quarantineEntry}/items/{item}', [QuarantineController::class, 'removeItem'])->middleware('permission:quarantine.update');

        Route::post('/{quarantineEntry}/submit', [QuarantineController::class, 'submit'])->middleware('permission:quarantine.update');
        Route::post('/{quarantineEntry}/start-review', [QuarantineController::class, 'startReview'])->middleware('permission:quarantine.approve');
        Route::post('/{quarantineEntry}/submit-and-start-review', [QuarantineController::class, 'submitAndStartReview']);
        Route::post('/{quarantineEntry}/decide-item/{item}', [QuarantineController::class, 'decideItem'])->middleware('permission:quarantine.justification');
        Route::post('/{quarantineEntry}/items/{item}/decide-split', [QuarantineController::class, 'decideItemSplit'])->middleware('permission:quarantine.justification');
        Route::post('/{quarantineEntry}/return-to-stock', [QuarantineController::class, 'returnToStock'])->middleware('permission:quarantine.justification');
        Route::get('/{quarantineEntry}/return-history', [QuarantineController::class, 'returnHistory'])->middleware('permission:quarantine.read');
        Route::post('/{quarantineEntry}/close', [QuarantineController::class, 'close'])->middleware('permission:quarantine.approve');
        Route::post('/{quarantineEntry}/cancel', [QuarantineController::class, 'cancel'])->middleware('permission:quarantine.update');
        Route::get('/{quarantineEntry}/print', [QuarantineController::class, 'print'])->middleware('permission:quarantine.print');
    });

// Repair Orders
        Route::get('/repair-orders/material-sectors', [RepairOrderController::class, 'materialSectors'])->middleware('permission:quarantine.print');
        Route::post('repair-orders/{repairOrder}/release-repaired', [RepairOrderController::class, 'releaseRepaired']);

Route::prefix('repair-orders')->group(function () {

    /*
    |--------------------------------------------------------------------------
    | Collection / Creation
    |--------------------------------------------------------------------------
    */
    Route::get('/', [RepairOrderController::class, 'index'])
        ->middleware('permission:repair_order.read');

    Route::post('/', [RepairOrderController::class, 'store'])
        ->middleware('permission:repair_order.create');

    Route::post('/from-quarantine/{quarantine}', [RepairOrderController::class, 'createFromQuarantine'])
        ->middleware('permission:repair_order.create');


    /*
    |--------------------------------------------------------------------------
    | Static / Lookup Routes
    | IMPORTANT: Keep these BEFORE /{repairOrder}
    |--------------------------------------------------------------------------
    */

    Route::get('/repairable-quarantine', [RepairOrderController::class, 'repairableQuarantineIds'])
        ->middleware('permission:repair_order.read');

    Route::get('/material-stock', [RepairOrderController::class, 'materialStock'])
        ->middleware('permission:repair_order.read');

    Route::get('/quarantine/{quarantine}/repairable-items', [RepairOrderController::class, 'repairableItems'])
        ->middleware('permission:repair_order.read');


    /*
    |--------------------------------------------------------------------------
    | Repair Order Items
    |--------------------------------------------------------------------------
    */

    Route::post('/{repairOrder}/items', [RepairOrderController::class, 'addItem'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.update');

    Route::put('/{repairOrder}/items/{item}', [RepairOrderController::class, 'updateItem'])
        ->whereNumber('repairOrder')
        ->whereNumber('item')
        ->middleware('permission:repair_order.update');

    Route::delete('/{repairOrder}/items/{item}', [RepairOrderController::class, 'removeItem'])
        ->whereNumber('repairOrder')
        ->whereNumber('item')
        ->middleware('permission:repair_order.update');


    /*
    |--------------------------------------------------------------------------
    | Repair Order Materials
    |--------------------------------------------------------------------------
    */

    Route::post('/{repairOrder}/materials', [RepairOrderController::class, 'addMaterial'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.update');

    Route::put('/{repairOrder}/materials/{material}', [RepairOrderController::class, 'updateMaterial'])
        ->whereNumber('repairOrder')
        ->whereNumber('material')
        ->middleware('permission:repair_order.update');

    Route::delete('/{repairOrder}/materials/{material}', [RepairOrderController::class, 'removeMaterial'])
        ->whereNumber('repairOrder')
        ->whereNumber('material')
        ->middleware('permission:repair_order.update');


    /*
    |--------------------------------------------------------------------------
    | Single Repair Order
    |--------------------------------------------------------------------------
    */

    Route::get('/{repairOrder}', [RepairOrderController::class, 'show'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.read');

    Route::put('/{repairOrder}', [RepairOrderController::class, 'update'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.update');

    Route::delete('/{repairOrder}', [RepairOrderController::class, 'destroy'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.approve');


    /*
    |--------------------------------------------------------------------------
    | Workflow Actions
    |--------------------------------------------------------------------------
    */

    Route::post('/{repairOrder}/submit', [RepairOrderController::class, 'submit'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.update');

    Route::post('/{repairOrder}/approve', [RepairOrderController::class, 'approve'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.approve');

    Route::post('/{repairOrder}/start-repair', [RepairOrderController::class, 'startRepair'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.update');

    Route::post('/{repairOrder}/complete', [RepairOrderController::class, 'complete'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.update');

    Route::post('/{repairOrder}/return-to-stock', [RepairOrderController::class, 'returnToStock'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.approve');

    Route::get('/{repairOrder}/return-history', [RepairOrderController::class, 'returnHistory'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.read');

    Route::post('/{repairOrder}/cancel', [RepairOrderController::class, 'cancel'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.approve');

    Route::get('/{repairOrder}/print', [RepairOrderController::class, 'print'])
        ->whereNumber('repairOrder')
        ->middleware('permission:repair_order.print');
});

// Scrap Sales
    Route::prefix('scrap-sales')->group(function () {
        Route::get('/', [ScrapSaleController::class, 'index'])->middleware('permission:scrap_sale.read');
        Route::post('/', [ScrapSaleController::class, 'store'])->middleware('permission:scrap_sale.create');
        Route::post('/from-quarantine/{quarantine}', [ScrapSaleController::class, 'createFromQuarantine'])->middleware('permission:scrap_sale.create');
        Route::get('/{scrapSale}', [ScrapSaleController::class, 'show'])->middleware('permission:scrap_sale.read');
        Route::put('/{scrapSale}', [ScrapSaleController::class, 'update'])->middleware('permission:scrap_sale.update');
        Route::delete('/{scrapSale}', [ScrapSaleController::class, 'destroy'])->middleware('permission:scrap_sale.approve');

        Route::post('/{scrapSale}/items', [ScrapSaleController::class, 'addItem'])->middleware('permission:scrap_sale.update');
        Route::put('/{scrapSale}/items/{item}', [ScrapSaleController::class, 'updateItem'])->middleware('permission:scrap_sale.update');
        Route::delete('/{scrapSale}/items/{item}', [ScrapSaleController::class, 'removeItem'])->middleware('permission:scrap_sale.update');

        Route::post('/{scrapSale}/confirm', [ScrapSaleController::class, 'confirm'])->middleware('permission:scrap_sale.update');
        Route::post('/{scrapSale}/mark-delivered', [ScrapSaleController::class, 'markDelivered'])->middleware('permission:scrap_sale.update');
        Route::post('/{scrapSale}/record-payment', [ScrapSaleController::class, 'recordPayment'])->middleware('permission:scrap_sale.approve');
        Route::post('/{scrapSale}/cancel', [ScrapSaleController::class, 'cancel'])->middleware('permission:scrap_sale.update');
        Route::post('/{scrapSale}/return-to-stock', [ScrapSaleController::class, 'returnToStock']);
        Route::get('/{scrapSale}/return-history', [ScrapSaleController::class, 'returnHistory']);
        Route::get('/{scrapSale}/print', [ScrapSaleController::class, 'print'])->middleware('permission:scrap_sale.print');
    });

    // Scrap Buyers
    Route::get('/scrap-buyers/selector', [ScrapBuyerController::class, 'selector']);
    Route::apiResource('scrap-buyers', ScrapBuyerController::class)
        ->middlewareFor(['index', 'show'], 'permission:scrap_buyer.read')
        ->middlewareFor('store', 'permission:scrap_buyer.create')
        ->middlewareFor(['update'], 'permission:scrap_buyer.update')
        ->middlewareFor('destroy', 'permission:scrap_buyer.delete');

    // Vendor Returns (literal paths before /{vendorReturn} to avoid shadowing)

    Route::post('vendor-returns/stock-availability', [VendorReturnController::class, 'stockAvailability']);
    Route::prefix('vendor-returns')->group(function () {
        Route::get('/', [VendorReturnController::class, 'index'])->middleware('permission:vendor_return.read');
        Route::post('/', [VendorReturnController::class, 'store'])->middleware('permission:vendor_return.create');
        Route::post('/from-qc/{qcInspection}', [VendorReturnController::class, 'createFromQc'])->middleware('permission:vendor_return.create');
        Route::get('/reports/analytics', [VendorReturnController::class, 'analytics'])->middleware('permission:vendor_return.read');
        Route::get('/vendor/{vendor}', [VendorReturnController::class, 'byVendor'])->middleware('permission:vendor_return.read')->whereNumber('vendor');

        Route::get('/{vendorReturn}/print', [VendorReturnController::class, 'print'])->middleware('permission:vendor_return.print');
        Route::get('/{vendorReturn}', [VendorReturnController::class, 'show'])->middleware('permission:vendor_return.read');
        Route::put('/{vendorReturn}', [VendorReturnController::class, 'update'])->middleware('permission:vendor_return.update');
        Route::delete('/{vendorReturn}', [VendorReturnController::class, 'destroy'])->middleware('permission:vendor_return.create');

        Route::post('/{vendorReturn}/items', [VendorReturnController::class, 'addItem'])->middleware('permission:vendor_return.update');
        Route::put('/{vendorReturn}/items/{item}', [VendorReturnController::class, 'updateItem'])->middleware('permission:vendor_return.update');
        Route::delete('/{vendorReturn}/items/{item}', [VendorReturnController::class, 'removeItem'])->middleware('permission:vendor_return.update');

        Route::post('/{vendorReturn}/submit', [VendorReturnController::class, 'submit'])->middleware('permission:vendor_return.update');
        Route::post('/{vendorReturn}/approve', [VendorReturnController::class, 'approve'])->middleware('permission:vendor_return.approve');
        Route::post('/{vendorReturn}/ship', [VendorReturnController::class, 'ship'])->middleware('permission:vendor_return.approve');
        Route::post('/{vendorReturn}/received-by-vendor', [VendorReturnController::class, 'markReceivedByVendor'])->middleware('permission:vendor_return.approve');
        Route::post('/{vendorReturn}/receive-replacement', [VendorReturnController::class, 'receiveReplacement'])->middleware('permission:vendor_return.approve');
        Route::post('/{vendorReturn}/link-credit-note/{creditNote}', [VendorReturnController::class, 'linkCreditNote'])->middleware('permission:vendor_return.approve');
        Route::post('/{vendorReturn}/close', [VendorReturnController::class, 'close'])->middleware('permission:vendor_return.approve');
        Route::post('/{vendorReturn}/cancel', [VendorReturnController::class, 'cancel'])->middleware('permission:vendor_return.approve');
    });

    //  vendor return ledger sync \

    Route::post('vendor-returns/{vendorReturn}/sync-ledger', [VendorReturnController::class, 'syncLedger'])
    ->middleware('permission:vendor_return.approve');

    // Warranties
    Route::prefix('warranties')->group(function () {
        // Reports & lookups — must be before /{warranty} to avoid route capture
        Route::get('/reports/expiring', [WarrantyController::class, 'expiring'])->middleware('permission:warranty.read');
        Route::get('/reports/analytics', [WarrantyController::class, 'analytics'])->middleware('permission:warranty.read');
        Route::get('/by-serial', [WarrantyController::class, 'bySerial'])->middleware('permission:warranty.read');
        Route::get('/product/{product}', [WarrantyController::class, 'byProduct'])->middleware('permission:warranty.read');

        // CRUD
        Route::get('/', [WarrantyController::class, 'index'])->middleware('permission_any:warranty.read,warranty_claim.create,warranty_claim.read');
        Route::post('/', [WarrantyController::class, 'store'])->middleware('permission:warranty.create');
        Route::get('/{warranty}', [WarrantyController::class, 'show'])->middleware('permission_any:warranty.read,warranty_claim.create,warranty_claim.read');
        Route::put('/{warranty}', [WarrantyController::class, 'update'])->middleware('permission:warranty.update');
        Route::delete('/{warranty}', [WarrantyController::class, 'destroy'])->middleware('permission:warranty.approve');
        
        Route::post('/{warranty}/void', [WarrantyController::class, 'void'])->middleware('permission:warranty.approve');
        Route::post('/{warranty}/transfer', [WarrantyController::class, 'transfer'])->middleware('permission:warranty.approve');
        Route::get('/{warranty}/print', [WarrantyController::class, 'print'])->middleware('permission:warranty.print');
        
        // Claims under a specific warranty
        Route::get('/{warranty}/claims', [WarrantyController::class, 'claims'])->middleware('permission:warranty_claim.read');
        Route::post('/{warranty}/claims', [WarrantyController::class, 'createClaim'])->middleware('permission:warranty_claim.create');
    });

    // Warranty Claims
    Route::prefix('warranty-claims')->group(function () {
        Route::get('/', [WarrantyController::class, 'claimsIndex'])->middleware('permission:warranty_claim.read');
        Route::get('/{warrantyClaim}', [WarrantyController::class, 'showClaim'])->middleware('permission:warranty_claim.read');
        Route::put('/{warrantyClaim}', [WarrantyController::class, 'updateClaim'])->middleware('permission:warranty_claim.update');
        Route::post('/{warrantyClaim}/submit', [WarrantyController::class, 'submitClaim'])->middleware('permission:warranty_claim.update');
        Route::post('/{warrantyClaim}/acknowledge', [WarrantyController::class, 'acknowledgeClaim'])->middleware('permission:warranty_claim.approve');
        Route::post('/{warrantyClaim}/start-processing', [WarrantyController::class, 'startProcessingClaim'])->middleware('permission:warranty_claim.approve');
        Route::post('/{warrantyClaim}/complete', [WarrantyController::class, 'completeClaim'])->middleware('permission:warranty_claim.approve');
        Route::post('/{warrantyClaim}/reject', [WarrantyController::class, 'rejectClaim'])->middleware('permission:warranty_claim.approve');
        Route::post('/{warrantyClaim}/cancel', [WarrantyController::class, 'cancelClaim'])->middleware('permission:warranty_claim.approve');
    });


    Route::prefix('boms')->group(function () {
        Route::get('/selector', [BomController::class, 'selector']);
        Route::get('/', [BomController::class, 'index']) ->middleware('permission:bom.read');
        Route::post('/', [BomController::class, 'store'])->middleware('permission:bom.create');

        Route::get('/{bom}', [BomController::class, 'show'])->whereNumber('bom')->middleware('permission:bom.read');
        Route::delete('/{bom}', [BomController::class, 'destroy'])->whereNumber('bom')->middleware('permission:bom.delete');
        Route::post('/{bom}', [BomController::class, 'update'])->whereNumber('bom')->middleware('permission:bom.update');
          Route::get('/advisor', [BomController::class, 'advisor']);
          Route::get('/sector-stock', [BomController::class, 'sectorStock']);

        Route::post('/{bom}/items/{item}', [BomController::class, 'updateItem'])->whereNumber('bom')->middleware('permission:bom.update');
        Route::post('/{bom}/items', [BomController::class, 'addItem'])->whereNumber('bom')->middleware('permission:bom.update');
        Route::post('/{bom}/submit', [BomController::class, 'submit'])->whereNumber('bom')->middleware('permission:bom.update');
        Route::post('/{bom}/approve', [BomController::class, 'approve'])->whereNumber('bom')->middleware('permission:bom.update');
        Route::post('/{bom}/activate', [BomController::class, 'activate'])->whereNumber('bom')->middleware('permission:bom.update');
        Route::post('/{bom}/deactivate', [BomController::class, 'deactivate'])->whereNumber('bom')->middleware('permission:bom.update');

        Route::get('/{bom}/versions', [BomController::class, 'versions'])->whereNumber('bom')->middleware('permission:bom.read');
        Route::post('/{bom}/versions', [BomController::class, 'createVersion'])->whereNumber('bom')->middleware('permission:bom.update');
        Route::post('/versions/{bomVersion}/restore', [BomController::class, 'restoreVersion'])->whereNumber('bomVersion')->middleware('permission:bom.update');

        Route::get('/{bom}/explosion', [BomController::class, 'explosion'])->whereNumber('bom')->middleware('permission:bom.read');
        Route::get('/{bom}/material-requirements', [BomController::class, 'materialRequirements'])->whereNumber('bom')->middleware('permission:bom.read');
        Route::get('/{bom}/cost-breakdown', [BomController::class, 'costBreakdown'])->whereNumber('bom')->middleware('permission:bom.read');
        Route::post('/{bom}/copy', [BomController::class, 'copy'])->whereNumber('bom')->middleware('permission:bom.create');

        Route::get('/product/{product}', [BomController::class, 'byProduct'])->middleware('permission:bom.read');
        Route::get('/{bom}/print', [BomController::class, 'print'])->whereNumber('bom')->middleware('permission:bom.print');
    });


    Route::prefix('feed-boms')->group(function () {
        Route::get('/selector', [BomController::class, 'feedSelector'])
            ->middleware('permission:bom_feed.read');

        Route::get('/', [BomController::class, 'feedIndex'])
            ->middleware('permission:bom_feed.read');

        Route::post('/', [BomController::class, 'feedStore'])
            ->middleware('permission:bom.create');

        Route::get('/{bom}', [BomController::class, 'feedShow'])
            ->whereNumber('bom')
            ->middleware('permission:bom_feed.read');

        Route::post('/{bom}', [BomController::class, 'feedUpdate'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::delete('/{bom}', [BomController::class, 'feedDestroy'])
            ->whereNumber('bom')
            ->middleware('permission:bom.delete');

        Route::post('/{bom}/items', [BomController::class, 'feedAddItem'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::post('/{bom}/items/{item}', [BomController::class, 'feedUpdateItem'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::post('/{bom}/submit', [BomController::class, 'feedSubmit'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::post('/{bom}/approve', [BomController::class, 'feedApprove'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::post('/{bom}/activate', [BomController::class, 'feedActivate'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::post('/{bom}/deactivate', [BomController::class, 'feedDeactivate'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::get('/{bom}/versions', [BomController::class, 'feedVersions'])
            ->whereNumber('bom')
            ->middleware('permission:bom_feed.read');

        Route::post('/{bom}/versions', [BomController::class, 'feedCreateVersion'])
            ->whereNumber('bom')
            ->middleware('permission:bom.update');

        Route::post('/versions/{bomVersion}/restore', [BomController::class, 'feedRestoreVersion'])
            ->whereNumber('bomVersion')
            ->middleware('permission:bom.update');

        Route::get('/{bom}/explosion', [BomController::class, 'feedExplosion'])
            ->whereNumber('bom')
            ->middleware('permission:bom_feed.read');

        Route::get('/{bom}/material-requirements', [BomController::class, 'feedMaterialRequirements'])
            ->whereNumber('bom')
            ->middleware('permission:bom_feed.read');

        Route::get('/{bom}/cost-breakdown', [BomController::class, 'feedCostBreakdown'])
            ->whereNumber('bom')
            ->middleware('permission:bom_feed.read');

        Route::post('/{bom}/copy', [BomController::class, 'feedCopy'])
            ->whereNumber('bom')
            ->middleware('permission:bom.create');

        Route::get('/product/{product}', [BomController::class, 'feedByProduct'])
            ->whereNumber('product')
            ->middleware('permission:bom.read');

        Route::get('/{bom}/print', [BomController::class, 'feedPrint'])
            ->whereNumber('bom')
            ->middleware('permission:bom.print');
    });

    // Work Orders — register /reports/* before /{workOrder} so paths are not captured as IDs
    Route::prefix('work-orders')->group(function () {
        Route::get('/', [WorkOrderController::class, 'index'])->middleware('permission_any:work_order.read,production_output.create');
        Route::post('/', [WorkOrderController::class, 'store'])->middleware('permission:work_order.create');
        Route::post('/from-bom/{bom}', [WorkOrderController::class, 'createFromBom'])->whereNumber('bom')->middleware('permission:work_order.create');

        Route::get('/reports/pending', [WorkOrderController::class, 'pending'])->middleware('permission:work_order.read');
        Route::get('/reports/in-progress', [WorkOrderController::class, 'inProgress'])->middleware('permission:work_order.read');
        Route::get('/reports/schedule', [WorkOrderController::class, 'schedule'])->middleware('permission:work_order.read');
        Route::get('/reports/analytics', [WorkOrderController::class, 'analytics'])->middleware('permission:work_order.read');
        Route::get('/reports/local-stock-leftovers', [WorkOrderController::class, 'localStockLeftovers'])->middleware('permission:work_order.read');

        Route::get('/{workOrder}', [WorkOrderController::class, 'show'])->whereNumber('workOrder')->middleware('permission_any:work_order.read,production_output.create');
        Route::put('/{workOrder}', [WorkOrderController::class, 'update'])->whereNumber('workOrder')->middleware('permission:work_order.update');
        Route::patch('/{workOrder}', [WorkOrderController::class, 'update'])->whereNumber('workOrder')->middleware('permission:work_order.update');
        Route::delete('/{workOrder}', [WorkOrderController::class, 'destroy'])->whereNumber('workOrder')->middleware('permission:work_order.create');

        Route::get('/{workOrder}/items', [WorkOrderController::class, 'getItems'])->whereNumber('workOrder')->middleware('permission:work_order.read');
        Route::post('/{workOrder}/items', [WorkOrderController::class, 'addItem'])->whereNumber('workOrder')->middleware('permission:work_order.update');
        Route::put('/{workOrder}/items/{item}', [WorkOrderController::class, 'updateItem'])->whereNumber('workOrder')->whereNumber('item')->middleware('permission:work_order.update');
        Route::patch('/{workOrder}/items/{item}', [WorkOrderController::class, 'updateItem'])->whereNumber('workOrder')->whereNumber('item')->middleware('permission:work_order.update');

        Route::get('/{workOrder}/local-stock', [WorkOrderController::class, 'localStock'])->whereNumber('workOrder')->middleware('permission_any:work_order.read,production_output.create');
        Route::post('/{workOrder}/local-stock/top-up', [WorkOrderController::class, 'topUpLocalStock'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/local-stock/return-unused', [WorkOrderController::class, 'returnUnusedLocalStock'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/local-stock/request-materials', [WorkOrderController::class, 'requestLocalStockMaterials'])->whereNumber('workOrder')->middleware('permission:work_order.approve');

        Route::post('/{workOrder}/submit', [WorkOrderController::class, 'submit'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/approve', [WorkOrderController::class, 'approve'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/release', [WorkOrderController::class, 'release'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/start', [WorkOrderController::class, 'start'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/hold', [WorkOrderController::class, 'hold'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/resume', [WorkOrderController::class, 'resume'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/complete', [WorkOrderController::class, 'complete'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/close', [WorkOrderController::class, 'close'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/cancel', [WorkOrderController::class, 'cancel'])->whereNumber('workOrder')->middleware('permission:work_order.approve');

        Route::post('/{workOrder}/byproducts', [WorkOrderController::class, 'recordByproduct'])->whereNumber('workOrder')->middleware('permission:work_order.update');
        Route::post('/{workOrder}/wastage', [WorkOrderController::class, 'recordWastage'])->whereNumber('workOrder')->middleware('permission:work_order.update');

        Route::post('/{workOrder}/allocate-materials', [WorkOrderController::class, 'allocateMaterials'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/release-materials', [WorkOrderController::class, 'releaseMaterials'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/create-material-issue', [WorkOrderController::class, 'createMaterialIssue'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/consume-materials', [WorkOrderController::class, 'consumeMaterials'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::post('/{workOrder}/return-materials', [WorkOrderController::class, 'returnMaterials'])->whereNumber('workOrder')->middleware('permission:work_order.approve');

        Route::post('/{workOrder}/record-output', [WorkOrderController::class, 'recordOutput'])->whereNumber('workOrder')->middleware('permission:work_order.approve');
        Route::get('/{workOrder}/outputs', [WorkOrderController::class, 'outputs'])->whereNumber('workOrder')->middleware('permission:work_order.read');
        Route::get('/{workOrder}/output-cost-preview', [WorkOrderController::class, 'outputCostPreview'])->whereNumber('workOrder')->middleware('permission:production_output.create');
        Route::post('/{workOrder}/record-scrap', [WorkOrderController::class, 'recordScrap'])->whereNumber('workOrder')->middleware('permission:work_order.approve');

        Route::get('/{workOrder}/variance-report', [WorkOrderController::class, 'varianceReport'])->whereNumber('workOrder')->middleware('permission:work_order.read');
        Route::get('/{workOrder}/print', [WorkOrderController::class, 'print'])->whereNumber('workOrder')->middleware('permission:work_order.print');
        Route::post('/{workOrder}/priority', [WorkOrderController::class, 'updatePriority'])->whereNumber('workOrder')->middleware('permission:work_order.update');
    });

    // Production Outputs — register /reports/* before /{productionOutput}
    Route::prefix('production-outputs')->group(function () {
        Route::get('/', [ProductionOutputController::class, 'index'])->middleware('permission_any:production_output.read,quarantine.create');
        Route::post('/', [ProductionOutputController::class, 'store'])->middleware('permission:production_output.create');
        Route::post('/{productionOutput}', [ProductionOutputController::class, 'update'])->whereNumber('productionOutput')->middleware('permission:production_output.create');

        Route::get('/next-batch-no', [ProductionOutputController::class, 'nextBatchNo'])->middleware('permission_any:production_output.create,production_output.read');
        Route::get('/reports/daily', [ProductionOutputController::class, 'dailyProduction'])->middleware('permission:production_output.read');
        Route::get('/reports/yield', [ProductionOutputController::class, 'yieldAnalysis'])->middleware('permission:production_output.read');
        Route::get('/reports/efficiency', [ProductionOutputController::class, 'efficiency'])->middleware('permission:production_output.read');
        Route::get('/average-cost', [ProductionOutputController::class, 'averageCost']);

        Route::get('/{productionOutput}', [ProductionOutputController::class, 'show'])->whereNumber('productionOutput')->middleware('permission_any:production_output.read,quarantine.create');
        Route::post('/{productionOutput}/reverse', [ProductionOutputController::class, 'reverse'])->whereNumber('productionOutput')->middleware('permission:production_output.update');
        Route::post('/{productionOutput}/post', [ProductionOutputController::class, 'post']);
        Route::get('/{productionOutput}/post-preview', [ProductionOutputController::class, 'postPreview']);
        Route::post('/{productionOutput}/cancel', [ProductionOutputController::class, 'cancel']);
        Route::get('/{productionOutput}/print', [ProductionOutputController::class, 'print']);
        Route::get('/{productionOutput}/print', [ProductionOutputController::class, 'print'])->whereNumber('productionOutput')->middleware('permission:production_output.print');
    });


    Route::prefix('cycle-count-plans')->group(function () {
        Route::get('/', [CycleCountPlanController::class, 'index']);
        Route::post('/', [CycleCountPlanController::class, 'store']);
        Route::get('/{cycleCountPlan}', [CycleCountPlanController::class, 'show']);
        Route::put('/{cycleCountPlan}', [CycleCountPlanController::class, 'update']);
        Route::delete('/{cycleCountPlan}', [CycleCountPlanController::class, 'destroy']);
        
        Route::post('/{cycleCountPlan}/generate-items', [CycleCountPlanController::class, 'generateItems']);
        Route::post('/{cycleCountPlan}/start', [CycleCountPlanController::class, 'start']);
        Route::post('/{cycleCountPlan}/complete', [CycleCountPlanController::class, 'complete']);
        Route::post('/{cycleCountPlan}/approve', [CycleCountPlanController::class, 'approve']);
        Route::post('/{cycleCountPlan}/cancel', [CycleCountPlanController::class, 'cancel']);
        
        Route::get('/{cycleCountPlan}/progress', [CycleCountPlanController::class, 'progress']);
        Route::get('/{cycleCountPlan}/variance-summary', [CycleCountPlanController::class, 'varianceSummary']);
        Route::post('/{cycleCountPlan}/create-adjustment', [CycleCountPlanController::class, 'createAdjustment']);
        
        Route::get('/reports/scheduled', [CycleCountPlanController::class, 'scheduled']);
        Route::get('/reports/in-progress', [CycleCountPlanController::class, 'inProgress']);
        Route::get('/{cycleCountPlan}/print', [CycleCountPlanController::class, 'print']);
    });

    // Cycle Counts
    Route::prefix('cycle-counts')->group(function () {
        Route::get('/', [CycleCountController::class, 'index'])->middleware('permission:cycle_count.read');
        Route::get('/{cycleCount}', [CycleCountController::class, 'show'])->middleware('permission:cycle_count.read');
        
        Route::post('/{cycleCount}/count', [CycleCountController::class, 'recordCount']);
        Route::post('/{cycleCount}/recount', [CycleCountController::class, 'recordRecount']);
        Route::post('/{cycleCount}/skip', [CycleCountController::class, 'skip']);
        Route::post('/{cycleCount}/approve-variance', [CycleCountController::class, 'approveVariance']);
        
        Route::get('/reports/pending', [CycleCountController::class, 'pending']);
        Route::get('/plan/{plan}', [CycleCountController::class, 'byPlan']);
        Route::get('/my/assigned', [CycleCountController::class, 'myAssigned']);
    });

    // Count Adjustments
    Route::prefix('count-adjustments')->group(function () {
        Route::get('/', [CountAdjustmentController::class, 'index']);
        Route::post('/', [CountAdjustmentController::class, 'store']);
        Route::post('/from-plan/{cycleCountPlan}', [CountAdjustmentController::class, 'createFromPlan']);
        Route::get('/{countAdjustment}', [CountAdjustmentController::class, 'show']);
        Route::put('/{countAdjustment}', [CountAdjustmentController::class, 'update']);
        Route::delete('/{countAdjustment}', [CountAdjustmentController::class, 'destroy']);
        
        Route::post('/{countAdjustment}/items', [CountAdjustmentController::class, 'addItem']);
        Route::delete('/{countAdjustment}/items/{item}', [CountAdjustmentController::class, 'removeItem']);
        
        Route::post('/{countAdjustment}/submit', [CountAdjustmentController::class, 'submit']);
        Route::post('/{countAdjustment}/approve', [CountAdjustmentController::class, 'approve']);
        Route::post('/{countAdjustment}/reject', [CountAdjustmentController::class, 'reject']);
        Route::post('/{countAdjustment}/post', [CountAdjustmentController::class, 'post']);
        Route::post('/{countAdjustment}/cancel', [CountAdjustmentController::class, 'cancel']);
        
        Route::get('/reports/pending', [CountAdjustmentController::class, 'pending']);
        Route::get('/reports/summary', [CountAdjustmentController::class, 'summary']);
        Route::get('/{countAdjustment}/print', [CountAdjustmentController::class, 'print']);
    });

    // Compliance Reports
    Route::prefix('compliance-reports')->group(function () {
        Route::get('/', [ComplianceReportController::class, 'index']);
        Route::post('/generate', [ComplianceReportController::class, 'generate']);
        Route::get('/metrics', [ComplianceReportController::class, 'metrics']);
        
        Route::get('/reports/inventory-accuracy', [ComplianceReportController::class, 'inventoryAccuracy']);
        Route::get('/reports/cycle-count-summary', [ComplianceReportController::class, 'cycleCountSummary']);
        Route::get('/reports/variance-analysis', [ComplianceReportController::class, 'varianceAnalysis']);
        Route::get('/reports/adjustment-summary', [ComplianceReportController::class, 'adjustmentSummary']);
        Route::get('/reports/audit-trail', [ComplianceReportController::class, 'auditTrail']);
        Route::get('/reports/stock-aging', [ComplianceReportController::class, 'stockAging']);
        Route::get('/reports/slow-moving', [ComplianceReportController::class, 'slowMoving']);
        Route::get('/reports/dead-stock', [ComplianceReportController::class, 'deadStock']);
        Route::get('/{complianceReport}', [ComplianceReportController::class, 'show']);
        Route::post('/{complianceReport}/finalize', [ComplianceReportController::class, 'finalize']);
        Route::delete('/{complianceReport}', [ComplianceReportController::class, 'destroy']);
        
        Route::get('/{complianceReport}/export', [ComplianceReportController::class, 'export']);
        Route::get('/{complianceReport}/print', [ComplianceReportController::class, 'print']);
    });

    Route::get('scm/foundation-pack', [ScmFoundationController::class, 'foundationPack']);

    Route::prefix('dashboard-hub')->group(function () {
        Route::get('meta', [DashboardHubController::class, 'meta'])->middleware('permission:dashboard_hub.read');
        Route::get('{tab}/summary-cards', [DashboardHubController::class, 'summaryCards'])->middleware('permission:dashboard_hub.read');
        Route::get('{tab}/charts/{chartKey}', [DashboardHubController::class, 'chart'])->middleware('permission:dashboard_hub.read');
        Route::get('{tab}/tables/{tableKey}', [DashboardHubController::class, 'table'])->middleware('permission:dashboard_hub.read');
        Route::get('{tab}/alerts', [DashboardHubController::class, 'alerts'])->middleware('permission:dashboard_hub.read');
    });

// Vendor Management

// Route::prefix('vendors')->group(function () {
//         Route::get('/', [VendorController::class, 'index']);
//         Route::post('/', [VendorController::class, 'store']);
//         Route::get('/{id}', [VendorController::class, 'show']);
//         Route::post('/{id}', [VendorController::class, 'update']);
//         Route::post('/{id}/status', [VendorController::class, 'updateStatus']);
//         Route::delete('/{id}', [VendorController::class, 'destroy']);
//     });
Route::get('/vendors/next-id', [VendorController::class, 'getNextVendorId']);
Route::get('/vendors/selector', [VendorController::class, 'selector']);
Route::post('/vendors/status/update/{id}', [VendorController::class, 'statusUpdate']);
Route::get('/vendors/check-duplicate', [VendorController::class, 'checkDuplicate']);
Route::get('/vendors/check-name', [VendorController::class, 'checkNameUniqueness']);
Route::get('/vendors/approved', [VendorController::class, 'getApprovedVendors']);

Route::apiResource('vendors', VendorController::class);

// Route::post('vendors/{vendor}/approve', [VendorController::class, 'approve']);
// Route::post('vendors/{vendor}/suspend', [VendorController::class, 'suspend']);
// Route::post('vendors/{vendor}/blacklist', [VendorController::class, 'blacklist']);
// Route::get('vendors/company/{company}', [VendorController::class, 'getByCompany']);
Route::get('vendors/{vendor}/performance', [VendorController::class, 'getPerformanceReport']);
Route::post('vendors/{vendor}/update-rating', [VendorController::class, 'updateRating']);
Route::patch('vendors/{vendor}/risk-level', [VendorController::class, 'updateRiskLevel']);
// Vendor Info (Contacts & Banking)
Route::apiResource('vendor-info', VendorInfoController::class);
Route::get('vendor-info/vendor/{vendor}', [VendorInfoController::class, 'getByVendor']);
Route::patch('vendor-info/{info}/set-default', [VendorInfoController::class, 'setDefault']);

// Vendor Category Capabilities
Route::apiResource('vendor-capabilities', VendorCategoryCapabilityController::class);
Route::get('vendor-capabilities/vendor/{vendor}', [VendorCategoryCapabilityController::class, 'getByVendor']);
Route::get('vendor-capabilities/category/{category}', [VendorCategoryCapabilityController::class, 'getByCategory']);
Route::get('vendor-capabilities/product/{product}', [VendorCategoryCapabilityController::class, 'getByProduct']);

// Vendor KPI
Route::get('vendor-kpi', [VendorKpiMonthlyController::class, 'index']);
Route::get('vendor-kpi/{kpi}', [VendorKpiMonthlyController::class, 'show']);
Route::get('vendor-kpi/vendor/{vendor}', [VendorKpiMonthlyController::class, 'getByVendor']);
Route::get('vendor-kpi/period/{year}/{month}', [VendorKpiMonthlyController::class, 'getByPeriod']);
Route::post('vendor-kpi/calculate/{vendor}/{year}/{month}', [VendorKpiMonthlyController::class, 'calculateKpi']);
Route::get('vendor-kpi/top-performers/{metric}', [VendorKpiMonthlyController::class, 'getTopPerformers']);

// Vendor Contracts
Route::apiResource('vendor-contracts', VendorContractController::class);
Route::get('vendor-contracts/vendor/{vendor}', [VendorContractController::class, 'getByVendor']);
Route::get('vendor-contracts/active/list', [VendorContractController::class, 'getActive']);
Route::get('vendor-contracts/expiring/{days}', [VendorContractController::class, 'getExpiring']);
Route::post('vendor-contracts/{contract}/renew', [VendorContractController::class, 'renew']);

// Vendor Contract Items
Route::apiResource('vendor-contract-items', VendorContractItemController::class);
Route::get('vendor-contract-items/contract/{contract}', [VendorContractItemController::class, 'getByContract']);
Route::get('vendor-contract-items/product/{product}', [VendorContractItemController::class, 'getByProduct']);




// Payment Date Rule

    Route::get('payment-date-rules', [PaymentDateRuleController::class, 'index']);
    Route::post('payment-date-rules', [PaymentDateRuleController::class, 'store']);
    Route::put('payment-date-rules/{id}', [PaymentDateRuleController::class, 'update']);
    Route::get('payables/queue', [PaymentPriorityController::class, 'index'])->middleware('permission:payable_queue.read');
    Route::get('payables/vendor/{vendorId}/queue', [PaymentPriorityController::class, 'vendorQueue'])->middleware('permission:payable_queue.read');
    Route::post('payables/{supplierInvoice}/priority', [PaymentPriorityController::class, 'setPriority'])->middleware('permission:payable_queue.update');
    Route::delete('payables/{supplierInvoice}/priority', [PaymentPriorityController::class, 'clearPriority'])->middleware('permission:payable_queue.update');

    Route::post('supplier-invoices/{id}/schedule',[PaymentDateRuleController::class, 'createSchedule'])->middleware('permission:payable_queue.update'
    );

    Route::get('supplier-invoices/{id}/schedule',[PaymentDateRuleController::class, 'getSchedule'])->middleware('permission:supplier_invoice.read'
    );

    Route::get('reorder-policies', [ReplenishmentController::class, 'policies'])->middleware('permission:stock.read');
    Route::post('reorder-policies', [ReplenishmentController::class, 'storePolicy'])->middleware('permission:stock.adjust');
    Route::get('replenishment/recommendations', [ReplenishmentController::class, 'recommendations'])->middleware('permission:stock.read');
    Route::post('replenishment/run', [ReplenishmentController::class, 'run'])->middleware('permission:stock.adjust');
    Route::post('replenishment/recommendations/{replenishmentRecommendation}/convert-to-request', [ReplenishmentController::class, 'convertToRequest'])
        ->middleware('permission:stock.adjust')
        ->middleware('permission:product_request.create');

    Route::get('vendor-scorecards', [VendorScoreController::class, 'index'])->middleware('permission:vendor_scorecard.read');
    Route::get('vendor-scorecards/summary', [VendorScoreController::class, 'summary'])->middleware('permission:vendor_scorecard.read');
    Route::get('vendor-scorecards/scope', [VendorScoreController::class, 'scope'])->middleware('permission:vendor_scorecard.read');
    Route::post('vendor-scorecards/recalculate', [VendorScoreController::class, 'recalculate'])->middleware('permission:vendor_scorecard.update');
    Route::get('vendor-scorecards/product/{productId}', [VendorScoreController::class, 'byProduct'])->middleware('permission:vendor_scorecard.read');
    Route::get('vendor-scorecards/vendor/{vendorId}', [VendorScoreController::class, 'byVendor'])->middleware('permission:vendor_scorecard.read');


    // flock 
 
    Route::get('/flocks', [FlockController::class, 'index']);
    Route::post('/flocks', [FlockController::class, 'store']);
    Route::get('/flocks/{flock}', [FlockController::class, 'show']);
    Route::post('/flocks/{flock}', [FlockController::class, 'update']);
    Route::delete('/flocks/{flock}', [FlockController::class, 'destroy']);



  



 
    // multi dashboard

    Route::get('/dashboards/quarantine-wastage-dashboard', [QuarantineDashboardReportController::class, 'index']);
    Route::get('/dashboards/procurement-dashboard', [ProcurementDashboardReportController::class, 'index']);
    Route::get('/dashboards/qc-receiving-dashboard', [QcReceivingDashboardReportController::class, 'index']);
    Route::get('/dashboards/inventory-stock-dashboard', [InventoryStockDashboardReportController::class, 'index']);
    Route::get('/dashboards/overall-supply-chain-dashboard', [OverallSupplyChainDashboardReportController::class, 'index']);
    Route::get('/dashboards/production-dashboard', [ProductionDashboardReportController::class, 'index']);

    // =====================================================
    // PCNS NOTIFICATIONS -> /api/v2/pcns/*
    // =====================================================
    require __DIR__.'/pcns.php';

});
