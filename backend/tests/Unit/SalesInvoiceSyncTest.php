<?php

namespace Tests\Unit;

use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\Role;
use App\Models\RoleHasPermissions;
use App\Models\SupplierInvoice;
use App\Models\SupplierInvoiceItem;
use App\Models\Unit;
use App\Models\User;
use App\Models\UserHasRoles;
use App\Models\Vendor;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth;
use Illuminate\Support\Str;
use Tests\TestCase;

class SalesInvoiceSyncTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['scm_workflow.supplier_invoice_three_way_match_enabled' => false]);
        config(['services.sales.base_url' => 'https://sales.test']);
        config(['services.sales.enabled' => true]);

        Http::preventStrayRequests();
        Queue::fake();
    }

    public function test_approval_posts_purchase_invoice_to_sales_with_correct_payload(): void
    {
        $user = $this->createUserWithPermissions(['supplier_invoice.approve']);
        [$vendor, $invoice] = $this->createInvoiceWithItem($user);

        Http::fake([
            'https://sales.test/api/accounts-heads*' => Http::sequence([
                // purchase head lookup (not found)
                Http::response(['success' => true, 'data' => []], 200),
                // purchase head creation
                Http::response(['success' => true, 'data' => ['id' => 999]], 201),
                // vendor ledger lookup by code
                Http::response(['success' => true, 'data' => []], 200),
            ]),
            'https://sales.test/api/sales-to-scm/vendor-ledger/*' => Http::response([
                'success' => true,
                'data' => ['id' => 888],
            ], 200),
            'https://sales.test/api/sales/transactions*' => Http::sequence([
                // idempotency lookup (not found)
                Http::response(['success' => true, 'data' => []], 200),
                // transaction creation
                Http::response([
                    'success' => true,
                    'data' => [
                        'debit_transaction' => ['id' => 111, 'voucherNo' => $invoice->invoiceNo],
                        'credit_transaction' => ['id' => 222],
                    ],
                ], 201),
            ]),
        ]);

        $response = $this->actingAs($user)
            ->withHeaders(['Authorization' => 'Bearer ' . JWTAuth::fromUser($user)])
            ->postJson("/api/v2/supplier-invoices/{$invoice->id}/approve")
            ->assertOk();

        $data = $response->json('data');
        $salesSync = $response->json('sales_sync');

        $this->assertSame('approved', $data['status']);
        $this->assertTrue($salesSync['ok']);
        $this->assertSame(111, $salesSync['transaction_id']);
        $this->assertSame(999, $salesSync['debit_ledger_id']);
        $this->assertSame(888, $salesSync['credit_ledger_id']);

        $invoice->refresh();
        $this->assertSame(111, $invoice->sales_transaction_id);
        $this->assertNotNull($invoice->sales_synced_at);

        // Assert the transaction POST carried the expected values.
        Http::assertSent(function ($request) use ($invoice) {
            return $request->url() === 'https://sales.test/api/sales/transactions'
                && $request->method() === 'POST'
                && $request['companyId'] === 3
                && $request['voucherNo'] === $invoice->invoiceNo
                && $request['voucherType'] === 'purchase invoice'
                && $request['status'] === 1
                && $request['createdBy'] === null
                && $request['modifiedBy'] === null
                && $request['debitLedgerId'] === 999
                && $request['creditLedgerId'] === 888
                && str_contains($request['note'], $invoice->purchaseOrder?->poNo ?? '')
                && str_contains($request['note'], 'Product A')
                && str_contains($request['note'], (string) $invoice->grandTotal);
        });
    }

    public function test_approval_skips_when_sales_sync_disabled(): void
    {
        config(['services.sales.enabled' => false]);

        $user = $this->createUserWithPermissions(['supplier_invoice.approve']);
        [$vendor, $invoice] = $this->createInvoiceWithItem($user);

        $response = $this->actingAs($user)
            ->withHeaders(['Authorization' => 'Bearer ' . JWTAuth::fromUser($user)])
            ->postJson("/api/v2/supplier-invoices/{$invoice->id}/approve")
            ->assertOk();

        $this->assertTrue($response->json('sales_sync.skipped'));
        $this->assertNull($response->json('sales_sync.transaction_id'));
    }

    public function test_sales_api_failure_does_not_fail_approval_and_dispatches_retry_job(): void
    {
        $user = $this->createUserWithPermissions(['supplier_invoice.approve']);
        [$vendor, $invoice] = $this->createInvoiceWithItem($user);

        Http::fake([
            'https://sales.test/api/accounts-heads*' => Http::sequence([
                Http::response(['success' => true, 'data' => [['id' => 999, 'code' => 'SCM-PURCHASE']]], 200),
                Http::response(['success' => true, 'data' => [['id' => 888, 'code' => 'VEND-TST', 'partyId' => $vendor->id, 'partyType' => 'V']]], 200),
            ]),
            'https://sales.test/api/sales/transactions*' => Http::sequence([
                // idempotency lookup
                Http::response(['success' => true, 'data' => []], 200),
                // transaction creation fails
                Http::response(['success' => false, 'message' => 'Sales server error'], 500),
            ]),
        ]);

        $response = $this->actingAs($user)
            ->withHeaders(['Authorization' => 'Bearer ' . JWTAuth::fromUser($user)])
            ->postJson("/api/v2/supplier-invoices/{$invoice->id}/approve")
            ->assertOk();

        $this->assertFalse($response->json('sales_sync.ok'));
        $this->assertSame('Sales server error', $response->json('sales_sync.message'));
        $this->assertNull($invoice->fresh()->sales_transaction_id);

        Queue::assertPushed(\App\Jobs\SyncInvoiceToSalesJob::class);
    }

    public function test_second_approval_is_idempotent_via_sales_lookup(): void
    {
        $user = $this->createUserWithPermissions(['supplier_invoice.approve']);
        [$vendor, $invoice] = $this->createInvoiceWithItem($user);

        Http::fake([
            'https://sales.test/api/accounts-heads*' => Http::response(['success' => true, 'data' => []], 200),
            'https://sales.test/api/sales/transactions*' => Http::response([
                'success' => true,
                'data' => [
                    [
                        'id' => 111,
                        'voucherNo' => $invoice->invoiceNo,
                        'voucherType' => 'purchase invoice',
                        'companyId' => 3,
                    ],
                ],
            ], 200),
        ]);

        $response = $this->actingAs($user)
            ->withHeaders(['Authorization' => 'Bearer ' . JWTAuth::fromUser($user)])
            ->postJson("/api/v2/supplier-invoices/{$invoice->id}/approve")
            ->assertOk();

        $this->assertTrue($response->json('sales_sync.ok'));
        $this->assertSame(111, $response->json('sales_sync.transaction_id'));

        Http::assertSent(function ($request) use ($invoice) {
            return str_contains($request->url(), '/api/sales/transactions')
                && $request->method() === 'GET'
                && $request['voucherNo'] === $invoice->invoiceNo;
        });

        Http::assertNotSent(function ($request) {
            return $request->method() === 'POST'
                && str_contains($request->url(), '/api/sales/transactions');
        });
    }

    private function createInvoiceWithItem(User $user): array
    {
        $company = Company::query()->create(['nameEn' => 'Sync Test Company']);
        $vendor = Vendor::query()->create([
            'company_id' => $company->id,
            'vendor_code' => 'VEND-TST',
            'legal_name' => 'Sync Vendor',
            'display_name' => 'Sync Vendor',
            'status' => 'active',
            'approval_status' => 'approved',
            'created_by' => $user->id,
        ]);

        $sector = \App\Models\Sector::query()->create([
            'companyId' => $company->id,
            'name' => 'Sync Sector',
            'status' => 'active',
        ]);

        $unit = Unit::query()->create(['name' => 'Bag', 'code' => 'BAG']);
        $product = Product::query()->create([
            'productId' => 'SKU-A',
            'productName' => 'Product A',
            'unitId' => $unit->id,
            'companyId' => $company->id,
            'createdBy' => $user->id,
        ]);

        $purchaseOrder = PurchaseOrder::query()->create([
            'poNo' => 'PO-TST-001',
            'poDate' => '2026-04-01',
            'expectedDeliveryDate' => '2026-04-15',
            'vendorId' => $vendor->id,
            'companyId' => $company->id,
            'sectorId' => $sector->id,
            'grandTotal' => 100,
            'status' => 'approved',
            'createdBy' => $user->id,
        ]);

        $invoice = SupplierInvoice::query()->create([
            'invoiceNo' => 'INV-SYNC-001',
            'vendorInvoiceNo' => 'SUP-TST-001',
            'vendorId' => $vendor->id,
            'companyId' => $company->id,
            'poId' => $purchaseOrder->id,
            'invoiceDate' => '2026-04-05',
            'dueDate' => '2026-05-05',
            'subtotal' => 100,
            'grandTotal' => 100,
            'paidAmount' => 0,
            'balanceAmount' => 100,
            'status' => 'verified',
            'createdBy' => $user->id,
        ]);

        SupplierInvoiceItem::query()->create([
            'invoiceId' => $invoice->id,
            'productId' => $product->id,
            'quantity' => 2,
            'unitPrice' => 50,
            'amount' => 100,
            'uomId' => $unit->id,
        ]);

        return [$vendor, $invoice->fresh()];
    }

    private function createUserWithPermissions(array $permissionNames): User
    {
        $user = User::factory()->create(['isSuperAdmin' => false]);

        if ($permissionNames === []) {
            return $user;
        }

        $role = Role::query()->create(['roleName' => 'Role ' . Str::uuid()]);

        foreach ($permissionNames as $permissionName) {
            $permission = Permission::query()->firstOrCreate(['name' => $permissionName]);

            RoleHasPermissions::query()->firstOrCreate([
                'roleId' => $role->id,
                'permissionId' => $permission->id,
            ]);
        }

        UserHasRoles::query()->create([
            'userId' => $user->id,
            'roleId' => $role->id,
        ]);

        return $user;
    }
}
