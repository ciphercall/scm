<?php

namespace Tests\Feature;

use App\Models\User;
use App\Pcns\Events;
use App\Pcns\Outbox;
use Illuminate\Support\Carbon;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * PCNS project-side integration tests.
 *
 * Runs on an in-memory SQLite database with only the tables the integration
 * touches (the suite's default Postgres testing database is not required),
 * with the hub HTTP client faked.
 */
class PcnsTest extends TestCase
{
    private User $admin;

    /** Migrations (file names without the timestamp prefix path) this suite needs. */
    private const MIGRATIONS = [
        '2014_10_12_000000_create_users_table',
        '2026_11_02_150000_add_default_company_id_to_users_table',
        '2024_06_09_110417_create_companies_table',
        '2024_04_02_000002_create_sectors_table',
        '2024_04_02_004604_create_user_manages_sectors_table',
        '2024_04_02_002248_create_roles_table',
        '2024_04_02_002346_create_permissions_table',
        '2024_04_02_002347_create_user_has_roles_table',
        '2024_04_02_002417_create_role_has_permissions_table',
        '2026_01_30_004047_create_user_data_access_table',
        '2024_06_13_125421_create_products_table',
        '2026_02_10_115420_create_purchase_requisitions_table',
        '2026_02_10_145741_create_purchase_orders_table',
        '2026_02_10_162507_create_supplier_invoices_table',
        '2026_02_13_113844_create_stocks_table',
        '2026_12_21_120000_create_pcns_tables',
    ];

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'app.key' => 'base64:'.base64_encode(str_repeat('a', 32)),
            'database.default' => 'sqlite',
            'database.connections.sqlite.database' => ':memory:',
            'database.connections.sqlite.url' => null,
            'database.connections.sqlite.foreign_key_constraints' => false,
            'pcns.enabled' => true,
            'pcns.sandbox' => false,
            'pcns.app' => 'scm_demo',
            'pcns.key' => (string) Str::uuid(),
            'pcns.secret' => bin2hex(random_bytes(32)),
            'pcns.url' => 'http://127.0.0.1:8011',
            'pcns.origin' => 'http://127.0.0.1:5173',
        ]);
        DB::purge('sqlite');

        $resolvePath = new \ReflectionMethod(app('migrator'), 'resolvePath');
        $resolvePath->setAccessible(true);
        foreach (self::MIGRATIONS as $name) {
            $file = database_path('migrations/'.$name.'.php');
            $this->assertFileExists($file);
            $resolvePath->invoke(app('migrator'), $file)->up();
        }

        // stocks.stockPool arrives in 2026_06_09_160001_add_stock_condition_and_pool_to_stocks_table,
        // which uses Postgres-only casts and therefore cannot run on SQLite.
        Schema::table('stocks', function (Blueprint $table) {
            $table->string('stockPool', 30)->default('available');
        });

        $now = now();
        foreach ([1, 2] as $id) {
            DB::table('users')->insert([
                'id' => $id,
                'name' => 'User '.$id,
                'email' => $id.'@example.test',
                'password' => 'dummy',
                'isSuperAdmin' => $id === 1 ? '1' : '0',
                'isAdmin' => '0',
                'isBanned' => '0',
                'status' => 1,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
            DB::table('companies')->insert([
                'id' => $id,
                'nameEn' => 'Company '.$id,
                'status' => 'approved',
            ]);
        }
        DB::table('sectors')->insert(['id' => 1, 'companyId' => 1, 'name' => 'Main']);
        DB::table('user_manages_sectors')->insert(['userId' => 2, 'sectorId' => 1]);
        DB::table('roles')->insert(['id' => 1, 'roleName' => 'Buyer']);
        DB::table('user_has_roles')->insert(['userId' => 2, 'roleId' => 1]);
        DB::table('purchase_requisitions')->insert([
            'id' => 1,
            'prNo' => 'PR-0001',
            'companyId' => 1,
            'sectorId' => 1,
            'prDate' => today(),
            'requiredDate' => today()->addDays(7),
            'status' => 'submitted',
            'title' => 'Test requisition',
            'grandTotal' => 1500,
            'createdBy' => 1,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('purchase_orders')->insert([
            'id' => 1,
            'poNo' => 'PO-0001',
            'vendorId' => 1,
            'companyId' => 1,
            'sectorId' => 1,
            'poDate' => today(),
            'expectedDeliveryDate' => today()->addDays(3),
            'status' => 'approved',
            'grandTotal' => 2500,
            'createdBy' => 1,
            'created_at' => $now,
            'updated_at' => $now,
        ]);
        DB::table('products')->insert([
            'id' => 1,
            'productId' => 'SKU-1',
            'productName' => 'Test product',
            'companyId' => 1,
            'status' => 'approved',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->admin = User::find(1);
        $this->actingAs($this->admin)->withoutMiddleware(\App\Http\Middleware\JwtMiddleware::class);
        Http::preventStrayRequests();
    }

    private function eventKey(string $suffix): string
    {
        return Events::key($suffix);
    }

    private function enableRule(string $eventKey, array $extra = []): void
    {
        DB::table('pcns_rules')->where('event_key', $eventKey)->update(['enabled' => true] + $extra);
    }

    public function test_rollback_duplicate_and_reminders(): void
    {
        $eventKey = $this->eventKey('purchase_requisition.submitted');
        $this->enableRule($eventKey, ['reminder_minutes' => 10]);

        // Emitting outside a transaction is a programming error, not a silent write.
        $record = Events::purchaseRequisition(1);
        try {
            Outbox::emit($eventKey, $record);
            $this->fail('emit() must require an open business transaction');
        } catch (\LogicException $e) {
            $this->assertStringContainsString('PCNS requires the business transaction', $e->getMessage());
        }

        DB::beginTransaction();
        Outbox::emit($eventKey, $record);
        $this->assertDatabaseCount('pcns_outbox', 1);
        DB::rollBack();
        $this->assertDatabaseCount('pcns_outbox', 0);

        DB::transaction(function () use ($eventKey, $record) {
            Outbox::emit($eventKey, $record);
            Outbox::emit($eventKey, $record);
        });
        $this->assertDatabaseCount('pcns_outbox', 1);

        $this->travel(20)->minutes();
        $this->artisan('pcns:reminders')->assertSuccessful();
        $this->assertDatabaseCount('pcns_outbox', 2);

        // Once the requisition leaves the pending states no reminder fires again.
        DB::table('purchase_requisitions')->update(['status' => 'approved']);
        $this->travel(20)->minutes();
        $this->artisan('pcns:reminders')->assertSuccessful();
        $this->assertDatabaseCount('pcns_outbox', 2);
        Http::assertNothingSent();
    }

    public function test_rule_preview_version_and_permissions(): void
    {
        $path = '/api/v2/pcns/rules';
        $this->getJson($path)->assertOk()->assertJsonPath('paused', false);
        $this->postJson($path.'/1/preview', ['record_id' => 1])
            ->assertOk()
            ->assertJsonPath('recipients.0.id', 1)
            ->assertJsonPath('matches', true);
        $this->patchJson($path.'/1', ['version' => 1, 'priority' => 'low'])
            ->assertOk()
            ->assertJsonPath('version', 2);
        $this->patchJson($path.'/1', ['version' => 1])->assertStatus(409);
        $this->assertDatabaseCount('pcns_rule_audit', 1);

        // Rule editing needs notification.manage; the inbox needs the record permission.
        $this->actingAs(User::find(2));
        $this->getJson($path)->assertForbidden();
        $this->getJson('/api/v2/pcns/inbox?company=2')->assertForbidden();
        $this->getJson('/api/v2/pcns/inbox/resolve?record_id=1&route_key='.Events::routeKey(Events::PR_ROUTE))
            ->assertForbidden();
    }

    public function test_retry_preserves_bytes(): void
    {
        $eventKey = $this->eventKey('purchase_order.approved');
        $this->enableRule($eventKey);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseOrder(1)));

        $row = DB::table('pcns_outbox')->first();
        Http::fakeSequence()->push([], 503)->push(['success' => true, 'data' => ['event_id' => $row->event_uuid]], 200);
        Outbox::dispatchOne();
        $this->assertDatabaseHas('pcns_outbox', ['status' => 'pending', 'attempts' => 1]);

        $this->travel(2)->minutes();
        Outbox::dispatchOne();
        $this->assertDatabaseHas('pcns_outbox', ['status' => 'sent', 'attempts' => 2]);

        foreach (Http::recorded() as [$request]) {
            $this->assertSame($row->payload, $request->body());
            $expected = 'sha256='.hash_hmac(
                'sha256',
                $request->header('X-PCNS-Timestamp')[0].'.'.$row->payload,
                config('pcns.secret'),
            );
            $this->assertSame($expected, $request->header('X-PCNS-Signature')[0]);
            $this->assertSame($row->event_uuid, $request->header('Idempotency-Key')[0]);
        }
    }

    public function test_inbox_proxy_uses_authenticated_identity(): void
    {
        Http::fake(['*' => Http::response(['success' => true])]);
        $this->patchJson('/api/v2/pcns/inbox/12/read')->assertOk();
        Http::assertSent(function ($request) {
            $jwt = substr($request->header('Authorization')[0], 7);
            $claims = json_decode(base64_decode(strtr(explode('.', $jwt)[0], '-_', '+/')), true);

            return $claims['sub'] === 1
                && $claims['company_refs'] === ['1', '2', 'default']
                && $claims['app'] === 'scm_demo'
                && str_ends_with($request->url(), '/api/v1/notifications/12/read');
        });
    }

    public function test_event_matrix_emits_and_syncs(): void
    {
        $events = Events::all();
        $this->assertCount(9, $events);
        $this->assertCount(7, Events::routes());

        // Every hub-facing key carries the configured app code; permissions never do.
        foreach ($events as $eventKey => $def) {
            $this->assertStringStartsWith('scm_demo.', $eventKey);
            $this->assertStringStartsWith('scm_demo.', $def['route_key']);
            $this->assertStringNotContainsString('scm_demo.', $def['permission']);
            $this->assertArrayHasKey($def['route_key'], Events::routes());
        }
        foreach (Events::routes() as $routeKey => $route) {
            $this->assertStringStartsWith('scm_demo.', $routeKey);
            $this->assertStringContainsString('{id}', $route['url_pattern']);
        }

        // Permissions are seeded (without role grants) by the migration.
        foreach ($events as $def) {
            $this->assertDatabaseHas('permissions', ['name' => $def['permission']]);
        }
        $this->assertDatabaseHas('permissions', ['name' => 'notification.manage']);
        $this->assertDatabaseCount('role_has_permissions', 0);

        // Default rules exist for every event and start disabled.
        $this->assertSame(count($events), DB::table('pcns_rules')->count());
        $this->assertSame(0, DB::table('pcns_rules')->where('enabled', true)->count());
        $this->assertSame(count($events) * 2, DB::table('pcns_rule_messages')->count());

        Http::fake([
            '*/api/v1/applications/scm_demo/schema' => Http::response(['success' => true, 'data' => ['routes' => 7, 'event_types' => 9]]),
            '*/api/v1/applications/scm_demo/catalog' => Http::response(['success' => true, 'data' => ['users' => 2, 'companies' => []]]),
        ]);
        $this->artisan('pcns:sync-registry')->assertSuccessful();
        $this->artisan('pcns:sync-catalog')->assertSuccessful();
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/applications/scm_demo/schema')
            && count($request->data()['routes']) === 7
            && count($request->data()['event_types']) === 9);
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/applications/scm_demo/catalog')
            && count($request->data()['users'] ?? []) === 2);
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/applications/scm_demo/catalog')
            && count($request->data()['companies'] ?? []) === 3
            && in_array(['local_company_id' => 'default', 'name' => 'Default'], $request->data()['companies'], true));

        // The reserved `default` ref is mapped for company-less records.
        $catalog = collect(\App\Pcns\Access::catalogCompanies())->keyBy('local_company_id');
        $this->assertSame('Default', $catalog['default']['name']);
        $this->assertTrue(\App\Pcns\Access::companies($this->admin)->contains('id', 'default'));
    }

    public function test_direct_hook_emits_with_the_business_transaction(): void
    {
        $eventKey = $this->eventKey('purchase_order.approved');
        $this->enableRule($eventKey);

        $po = \App\Models\PurchaseOrder::find(1);
        app(\App\Services\PurchaseOrderService::class)->approve($po, 1, 'ok');

        $this->assertDatabaseHas('purchase_orders', ['id' => 1, 'status' => 'approved']);
        $this->assertDatabaseHas('pcns_outbox', ['event_key' => $eventKey]);
        $payload = json_decode(DB::table('pcns_outbox')->first()->payload, true);
        $this->assertSame('purchase_order', $payload['record']['type']);
        $this->assertSame('1', $payload['record']['id']);
        $this->assertSame('1', $payload['company_ref']);

        // A hook that runs inside a transaction rolled back leaves no outbox row.
        DB::table('pcns_outbox')->delete();
        DB::table('pcns_dedupe')->delete();
        try {
            DB::transaction(function () {
                app(\App\Services\PurchaseOrderService::class)->approve(
                    \App\Models\PurchaseOrder::find(1),
                    1,
                    'rolled back',
                );
                throw new \RuntimeException('force rollback');
            });
        } catch (\RuntimeException) {
        }
        $this->assertDatabaseCount('pcns_outbox', 0);
    }

    public function test_companyless_record_uses_default_ref_and_admin_scope(): void
    {
        $eventKey = $this->eventKey('inventory.low_stock');
        $this->enableRule($eventKey);

        DB::table('products')->where('id', 1)->update(['companyId' => null]);
        $record = Events::product(1);
        $this->assertSame('default', Events::companyRef($record));

        DB::transaction(fn () => Outbox::emit($eventKey, $record));
        $payload = json_decode(DB::table('pcns_outbox')->first()->payload, true);
        $this->assertSame('default', $payload['company_ref']);
        $this->assertSame('7', Events::companyRef((object) ['companyId' => 7]));
        $this->assertSame('default', Events::companyRef((object) ['id' => 1]));

        // Admins see every active company (without the super-admin `default` ref)
        // and bypass every permission except notification.manage.
        DB::table('users')->where('id', 2)->update(['isAdmin' => '1']);
        $admin = User::find(2);
        $this->assertSame([1, 2], \App\Pcns\Access::companies($admin)->pluck('id')->all());
        $this->assertTrue(\App\Pcns\Access::allows($admin, 'purchase_order.approved.notify'));
        $this->assertFalse(\App\Pcns\Access::allows($admin, 'notification.manage'));
    }

    public function test_expiry_detector_emits_once_per_batch(): void
    {
        $eventKey = $this->eventKey('inventory.expiry_approaching');
        $this->enableRule($eventKey);

        DB::table('stocks')->insert([
            'id' => 1,
            'productId' => 1,
            'sectorId' => 1,
            'companyId' => 1,
            'availableQty' => 5,
            'stockPool' => 'available',
            'status' => 'available',
            'batchNo' => 'B-1',
            'expiryDate' => Carbon::now()->addDays(5)->toDateString(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->artisan('pcns:scan')->assertSuccessful();
        $this->artisan('pcns:scan')->assertSuccessful();

        $this->assertDatabaseCount('pcns_outbox', 1);
        $row = DB::table('pcns_outbox')->first();
        $payload = json_decode($row->payload, true);
        $this->assertSame($eventKey, $row->event_key);
        $this->assertSame('scm_demo', $payload['application']);
        $this->assertSame($eventKey, $payload['event_type']);
        $this->assertSame(['id' => '1', 'type' => 'product'], $payload['record']);
        $this->assertSame('scm_demo.product.view', $payload['link']['route_key']);
        $this->assertSame('1', $payload['link']['record_id']);
        $this->assertSame(
            'A batch of Test product (SKU-1) is expiring soon.',
            $payload['notification']['body']['en'],
        );
        $this->assertSame([['user_id' => '1']], $payload['recipients']);
    }

    public function test_sandbox_and_disabled_modes(): void
    {
        $eventKey = $this->eventKey('purchase_order.approved');
        $this->enableRule($eventKey);

        config(['pcns.sandbox' => true]);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseOrder(1)));
        $this->assertDatabaseHas('pcns_outbox', ['status' => 'sandbox']);
        $this->assertFalse(Outbox::dispatchOne(true));

        config(['pcns.enabled' => false]);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseOrder(1)));
        $this->assertDatabaseCount('pcns_outbox', 1);
        $this->assertFalse(Outbox::dispatchOne(true));
    }
}
