<?php

namespace Tests\Feature;

use App\Models\User;
use App\Pcns\Events;
use App\Pcns\Outbox;
use App\Pcns\Realtime;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

/**
 * PCNS embedded integration tests.
 *
 * Runs on an in-memory SQLite database with only the tables the integration
 * touches (the suite's default Postgres testing database is not required).
 * Notifications materialise directly into pcns_notifications / pcns_events,
 * so every assertion is against the local database — no HTTP is faked.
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
        '2026_12_28_000001_create_pcns_embedded_tables',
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
            'pcns.origin' => 'http://127.0.0.1:5173',
            'pcns.reverb_url' => null,
            'pcns.reverb_internal_url' => 'http://127.0.0.1:8080',
            'reverb.apps.apps.0.key' => null,
            'reverb.apps.apps.0.secret' => null,
            'reverb.apps.apps.0.app_id' => null,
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
        $this->assertDatabaseCount('pcns_notifications', 1);
        $this->assertDatabaseHas('pcns_notifications', [
            'user_id' => 1,
            'event_key' => $eventKey,
            'record_type' => 'purchase_requisition',
            'record_id' => '1',
            'company_ref' => '1',
            'priority' => 'high',
        ]);
        $this->assertDatabaseHas('pcns_events', [
            'event_key' => $eventKey,
            'record_type' => 'purchase_requisition',
            'record_id' => '1',
            'company_ref' => '1',
            'recipient_count' => 1,
            'status' => 'delivered',
        ]);
        DB::rollBack();
        $this->assertDatabaseCount('pcns_notifications', 0);
        $this->assertDatabaseCount('pcns_events', 0);

        DB::transaction(function () use ($eventKey, $record) {
            Outbox::emit($eventKey, $record);
            Outbox::emit($eventKey, $record);
        });
        $this->assertDatabaseCount('pcns_notifications', 1);
        $this->assertDatabaseCount('pcns_events', 1);

        $this->travel(20)->minutes();
        $this->artisan('pcns:reminders')->assertSuccessful();
        $this->assertDatabaseCount('pcns_notifications', 2);
        $this->assertDatabaseHas('pcns_notifications', [
            'user_id' => 1,
            'event_key' => $eventKey,
            'record_id' => '1',
        ]);

        // Once the requisition leaves the pending states no reminder fires again.
        DB::table('purchase_requisitions')->update(['status' => 'approved']);
        $this->travel(20)->minutes();
        $this->artisan('pcns:reminders')->assertSuccessful();
        $this->assertDatabaseCount('pcns_notifications', 2);
        Http::assertNothingSent();
    }

    public function test_sandbox_and_disabled_modes(): void
    {
        $eventKey = $this->eventKey('purchase_order.approved');
        $this->enableRule($eventKey);

        config(['pcns.sandbox' => true]);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseOrder(1)));
        $this->assertDatabaseCount('pcns_notifications', 0);
        $this->assertDatabaseHas('pcns_events', [
            'event_key' => $eventKey,
            'status' => 'sandbox',
            'recipient_count' => 1,
        ]);

        config(['pcns.sandbox' => false, 'pcns.enabled' => false]);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseOrder(1), ['dedupe_suffix' => 'again']));
        $this->assertDatabaseCount('pcns_notifications', 0);
        $this->assertDatabaseCount('pcns_events', 1);
    }

    public function test_inbox_list_filters_read_state_and_read_all(): void
    {
        $eventKey = $this->eventKey('purchase_requisition.submitted');
        $this->enableRule($eventKey);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseRequisition(1)));
        $row = DB::table('pcns_notifications')->first();
        $this->assertNotNull($row);

        $res = $this->getJson('/api/v2/pcns/inbox')
            ->assertOk()
            ->assertJsonPath('data.0.event_key', $eventKey)
            ->assertJsonPath('data.0.route_key', Events::routeKey(Events::PR_ROUTE))
            ->assertJsonPath('data.0.record_type', 'purchase_requisition')
            ->assertJsonPath('data.0.record_id', '1')
            ->assertJsonPath('data.0.company_ref', '1')
            ->assertJsonPath('data.0.priority', 'high')
            ->assertJsonPath('data.0.unread', true)
            ->assertJsonPath('data.0.title.en', 'Requisition awaiting approval')
            ->assertJsonPath('data.0.body.en', 'Purchase requisition #PR-0001 was submitted for approval.');
        $title = $res->json('data.0.title');
        $body = $res->json('data.0.body');
        $this->assertIsArray($title);
        $this->assertArrayHasKey('bn', $title);
        $this->assertArrayHasKey('en', $title);
        $this->assertIsArray($body);
        $this->assertArrayHasKey('bn', $body);
        $this->assertArrayHasKey('en', $body);

        $this->getJson('/api/v2/pcns/inbox/unread-count')->assertOk()->assertJsonPath('data.unread', 1);
        $this->getJson('/api/v2/pcns/inbox?priority=high')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v2/pcns/inbox?priority=low')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v2/pcns/inbox?company=1')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v2/pcns/inbox?unread=1')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v2/pcns/inbox?user_id=2')->assertStatus(422);

        $this->patchJson('/api/v2/pcns/inbox/'.$row->id.'/read')
            ->assertOk()
            ->assertJsonPath('success', true);
        $this->getJson('/api/v2/pcns/inbox/unread-count')->assertOk()->assertJsonPath('data.unread', 0);
        // Reading an already-read notification is idempotent.
        $this->patchJson('/api/v2/pcns/inbox/'.$row->id.'/read')
            ->assertOk()
            ->assertJsonPath('success', true);
        $this->patchJson('/api/v2/pcns/inbox/99999/read')->assertNotFound();

        DB::transaction(fn () => Outbox::emit(
            $eventKey,
            Events::purchaseRequisition(1),
            ['dedupe_suffix' => 'second'],
        ));
        $this->assertDatabaseCount('pcns_notifications', 2);
        $latest = DB::table('pcns_notifications')->orderByDesc('id')->first();
        $this->postJson('/api/v2/pcns/inbox/read-all')
            ->assertOk()
            ->assertJsonPath('data.updated', 1)
            ->assertJsonPath('data.through_id', (int) $latest->id);
        $this->getJson('/api/v2/pcns/inbox/unread-count')->assertOk()->assertJsonPath('data.unread', 0);
        Http::assertNothingSent();
    }

    public function test_inbox_cursor_pagination(): void
    {
        foreach ([3, 2, 1] as $i) {
            DB::table('pcns_notifications')->insert([
                'user_id' => 1,
                'event_key' => $this->eventKey('purchase_requisition.submitted'),
                'schema_version' => 1,
                'record_type' => 'purchase_requisition',
                'record_id' => (string) (10 + $i),
                'company_ref' => '1',
                'title' => json_encode(['en' => 'Row '.$i, 'bn' => 'Row '.$i]),
                'body' => json_encode(['en' => 'Body '.$i, 'bn' => 'Body '.$i]),
                'priority' => 'normal',
                'mandatory' => false,
                'actor_ref' => null,
                'created_at' => now()->subMinutes($i),
                'updated_at' => now()->subMinutes($i),
            ]);
        }

        $first = $this->getJson('/api/v2/pcns/inbox?limit=2')
            ->assertOk()
            ->assertJsonCount(2, 'data');
        $this->assertSame('11', $first->json('data.0.record_id'));
        $this->assertSame('12', $first->json('data.1.record_id'));
        $cursor = $first->json('next_cursor');
        $this->assertNotNull($cursor);

        $second = $this->getJson('/api/v2/pcns/inbox?limit=2&cursor='.urlencode($cursor))
            ->assertOk()
            ->assertJsonCount(1, 'data');
        $this->assertSame('13', $second->json('data.0.record_id'));
        $this->assertNull($second->json('next_cursor'));
        Http::assertNothingSent();
    }

    public function test_inbox_isolation_between_users(): void
    {
        $eventKey = $this->eventKey('purchase_requisition.submitted');
        $this->enableRule($eventKey);
        DB::transaction(fn () => Outbox::emit($eventKey, Events::purchaseRequisition(1)));
        $row = DB::table('pcns_notifications')->first();
        $this->assertDatabaseHas('pcns_notifications', ['user_id' => 1]);

        $this->actingAs(User::find(2));
        $this->getJson('/api/v2/pcns/inbox')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v2/pcns/inbox/unread-count')->assertOk()->assertJsonPath('data.unread', 0);
        $this->patchJson('/api/v2/pcns/inbox/'.$row->id.'/read')->assertNotFound();
        $this->assertNull(DB::table('pcns_notifications')->where('id', $row->id)->value('read_at'));
        Http::assertNothingSent();
    }

    public function test_resolve_link_checks_route_record_and_access(): void
    {
        $routeKey = Events::routeKey(Events::PR_ROUTE);
        $pattern = Events::routes()[$routeKey]['url_pattern'];
        $expected = str_replace('{id}', '1', $pattern);
        $this->assertSame('/purchase-requisition-details/1', $expected);

        $this->getJson('/api/v2/pcns/inbox/resolve?record_id=1&route_key='.$routeKey)
            ->assertOk()
            ->assertExactJson(['path' => $expected]);
        $this->getJson('/api/v2/pcns/inbox/resolve?record_id=1&route_key='.$this->eventKey('unknown.route'))
            ->assertStatus(422);
        $this->getJson('/api/v2/pcns/inbox/resolve?record_id=abc&route_key='.$routeKey)
            ->assertStatus(422);
        $this->getJson('/api/v2/pcns/inbox/resolve?record_id=999&route_key='.$routeKey)
            ->assertForbidden();
        $this->actingAs(User::find(2))
            ->getJson('/api/v2/pcns/inbox/resolve?record_id=1&route_key='.$routeKey)
            ->assertForbidden();
    }

    public function test_rule_preview_version_and_permissions(): void
    {
        $path = '/api/v2/pcns/rules';
        $this->getJson($path)
            ->assertOk()
            ->assertJsonPath('paused', false)
            ->assertJsonPath('outbox', [])
            ->assertJsonCount(9, 'rules');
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

    public function test_context_and_socket_disabled_without_reverb(): void
    {
        $this->getJson('/api/v2/pcns/context')
            ->assertOk()
            ->assertJsonPath('socket', false)
            ->assertJsonPath('enabled', true)
            ->assertJsonPath('manage', true)
            ->assertJsonPath('sandbox', false)
            ->assertJsonCount(9, 'events');
        $this->getJson('/api/v2/pcns/socket-token')
            ->assertOk()
            ->assertJsonPath('user_id', 1)
            ->assertJsonPath('socket', false)
            ->assertJsonPath('token', null)
            ->assertJsonPath('key_id', null)
            ->assertJsonPath('url', null)
            ->assertJsonPath('key', null)
            ->assertJsonPath('channel', 'private-user.1');
        $this->postJson('/api/v2/pcns/socket-authorize', ['socket_id' => '123.456', 'token' => 'x'])
            ->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_reverb_socket_token_and_authorize(): void
    {
        config([
            'reverb.apps.apps.0.key' => 'test-key',
            'reverb.apps.apps.0.secret' => 'test-secret',
            'reverb.apps.apps.0.app_id' => '42',
            'pcns.reverb_url' => 'ws://127.0.0.1:8080',
        ]);

        $this->getJson('/api/v2/pcns/context')
            ->assertOk()
            ->assertJsonPath('socket', true);

        $res = $this->getJson('/api/v2/pcns/socket-token')
            ->assertOk()
            ->assertJsonPath('user_id', 1)
            ->assertJsonPath('socket', true)
            ->assertJsonPath('url', 'ws://127.0.0.1:8080')
            ->assertJsonPath('key', 'test-key')
            ->assertJsonPath('key_id', null)
            ->assertJsonPath('channel', 'private-user.1');
        $token = $res->json('token');
        $this->assertIsString($token);
        $this->assertNotSame('', $token);

        $this->postJson('/api/v2/pcns/socket-authorize', ['socket_id' => '123.456', 'token' => $token])
            ->assertOk()
            ->assertExactJson([
                'auth' => 'test-key:'.hash_hmac('sha256', '123.456:private-user.1', 'test-secret'),
            ]);

        $this->postJson('/api/v2/pcns/socket-authorize', ['socket_id' => '123.456', 'token' => $token.'tampered'])
            ->assertForbidden();
        $this->postJson('/api/v2/pcns/socket-authorize', [
            'socket_id' => '123.456',
            'token' => Realtime::token(User::find(2)),
        ])->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_event_catalog(): void
    {
        $events = Events::all();
        $this->assertCount(9, $events);
        $this->assertCount(7, Events::routes());

        // Every event/route key carries the configured app code; permissions never do.
        foreach ($events as $eventKey => $def) {
            $this->assertStringStartsWith('scm_demo.', $eventKey);
            $this->assertStringStartsWith('scm_demo.', $def['route_key']);
            $this->assertStringNotContainsString('scm_demo.', $def['permission']);
            $this->assertArrayHasKey($def['route_key'], Events::routes());
            $this->assertDatabaseHas('permissions', ['name' => $def['permission']]);
        }
        foreach (Events::routes() as $routeKey => $route) {
            $this->assertStringStartsWith('scm_demo.', $routeKey);
            $this->assertStringContainsString('{id}', $route['url_pattern']);
        }
        $this->assertDatabaseHas('permissions', ['name' => 'notification.manage']);
        $this->assertDatabaseCount('role_has_permissions', 0);

        // Default rules exist for every event and start disabled.
        $this->assertSame(count($events), DB::table('pcns_rules')->count());
        $this->assertSame(0, DB::table('pcns_rules')->where('enabled', true)->count());
        $this->assertSame(count($events) * 2, DB::table('pcns_rule_messages')->count());
    }

    public function test_demo_seed_writes_local_inbox_row(): void
    {
        $this->artisan('pcns:demo-seed')->assertSuccessful();
        $this->assertDatabaseHas('pcns_notifications', [
            'event_key' => $this->eventKey('purchase_requisition.submitted'),
            'user_id' => 1,
            'record_type' => 'purchase_requisition',
            'record_id' => '1',
            'company_ref' => '1',
        ]);
        $this->assertDatabaseHas('pcns_events', [
            'event_key' => $this->eventKey('purchase_requisition.submitted'),
            'record_type' => 'purchase_requisition',
            'record_id' => '1',
            'recipient_count' => 1,
            'status' => 'delivered',
        ]);
        Http::assertNothingSent();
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

        $this->assertDatabaseCount('pcns_notifications', 1);
        $this->assertDatabaseHas('pcns_notifications', [
            'user_id' => 1,
            'event_key' => $eventKey,
            'record_type' => 'product',
            'record_id' => '1',
            'company_ref' => '1',
        ]);
        $row = DB::table('pcns_notifications')->first();
        $body = json_decode((string) $row->body, true);
        $this->assertSame(
            'A batch of Test product (SKU-1) is expiring soon.',
            $body['en'],
        );
        $this->assertDatabaseCount('pcns_events', 1);
        $this->assertDatabaseHas('pcns_events', [
            'event_key' => $eventKey,
            'record_type' => 'product',
            'record_id' => '1',
            'recipient_count' => 1,
            'status' => 'delivered',
        ]);
        Http::assertNothingSent();
    }

    public function test_companyless_record_uses_default_ref_and_admin_scope(): void
    {
        $eventKey = $this->eventKey('inventory.low_stock');
        $this->enableRule($eventKey);

        DB::table('products')->where('id', 1)->update(['companyId' => null]);
        $record = Events::product(1);
        $this->assertSame('default', Events::companyRef($record));

        DB::transaction(fn () => Outbox::emit($eventKey, $record));
        $this->assertDatabaseHas('pcns_notifications', [
            'user_id' => 1,
            'event_key' => $eventKey,
            'record_type' => 'product',
            'record_id' => '1',
            'company_ref' => 'default',
        ]);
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
}
