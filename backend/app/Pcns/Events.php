<?php

namespace App\Pcns;

use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * The PCNS event catalog for SCM.
 *
 * Every event_key and route_key is prefixed with the configured app code
 * (scm for the office app, scm_demo for the generalized copy) because each
 * instance talks to its own isolated hub. Permissions are NOT prefixed: they
 * live in the local RBAC tables.
 */
final class Events
{
    /** Route suffixes (the app code is prepended by routeKey()). */
    public const PR_ROUTE = 'purchase_requisition.view';

    public const PO_ROUTE = 'purchase_order.view';

    public const SI_ROUTE = 'supplier_invoice.view';

    public const TRANSFER_ROUTE = 'stock_transfer.view';

    public const QUARANTINE_ROUTE = 'quarantine.view';

    public const REPAIR_ROUTE = 'repair_order.view';

    public const PRODUCT_ROUTE = 'product.view';

    /** Days before expiryDate that the expiry detector starts notifying. */
    public const EXPIRY_WARNING_DAYS = 30;

    public static function app(): string
    {
        return (string) (config('pcns.app') ?: 'scm_demo');
    }

    /** Full hub-facing key: `{app}.{suffix}`. */
    public static function key(string $suffix): string
    {
        return self::app().'.'.$suffix;
    }

    public static function routeKey(string $routeSuffix): string
    {
        return self::key($routeSuffix);
    }

    public static function routes(): array
    {
        return [
            self::routeKey(self::PR_ROUTE) => ['url_pattern' => '/purchase-requisition-details/{id}', 'label' => 'Purchase requisition'],
            self::routeKey(self::PO_ROUTE) => ['url_pattern' => '/purchase-order-details/{id}', 'label' => 'Purchase order'],
            self::routeKey(self::SI_ROUTE) => ['url_pattern' => '/supplier-invoice-details/{id}', 'label' => 'Supplier invoice'],
            self::routeKey(self::TRANSFER_ROUTE) => ['url_pattern' => '/stock-transfer-details/{id}', 'label' => 'Stock transfer'],
            self::routeKey(self::QUARANTINE_ROUTE) => ['url_pattern' => '/quarantine-details/{id}', 'label' => 'Quarantine entry'],
            self::routeKey(self::REPAIR_ROUTE) => ['url_pattern' => '/repair-order-details/{id}', 'label' => 'Repair order'],
            self::routeKey(self::PRODUCT_ROUTE) => ['url_pattern' => '/product-details/{id}', 'label' => 'Product'],
        ];
    }

    public static function all(): array
    {
        $docNo = ['{id}', '{record_no}'];
        $product = ['{id}', '{product_no}', '{product_name}'];
        $base = fn (string $permission, array $opts = []) => $opts + [
            'schema_version' => 1,
            'default_priority' => 'high',
            'mandatory' => false,
            'permission' => $permission,
            'condition_fields' => [],
            'recipient_kinds' => ['role', 'user', 'requester', 'approver'],
            'reminder_allowed' => false,
            'escalate_event' => null,
            'approver_permission' => null,
            'record_status' => null,
        ];

        return [
            self::key('purchase_requisition.submitted') => $base('purchase_requisition.submitted.notify', [
                'label' => 'Purchase requisition submitted',
                'record_type' => 'purchase_requisition',
                'route_key' => self::routeKey(self::PR_ROUTE),
                'placeholders' => $docNo,
                'condition_fields' => [
                    'min_amount' => ['label' => 'Minimum amount', 'record_field' => 'grand_total', 'type' => 'number'],
                ],
                'reminder_allowed' => true,
                'approver_permission' => 'purchase_requisition.approve',
            ]),
            self::key('purchase_order.approved') => $base('purchase_order.approved.notify', [
                'label' => 'Purchase order approved',
                'record_type' => 'purchase_order',
                'route_key' => self::routeKey(self::PO_ROUTE),
                'default_priority' => 'normal',
                'placeholders' => $docNo,
                'condition_fields' => [
                    'min_amount' => ['label' => 'Minimum amount', 'record_field' => 'grand_total', 'type' => 'number'],
                ],
                'approver_permission' => 'purchase_order.approve',
                'record_status' => 'approved',
            ]),
            self::key('supplier_invoice.approved') => $base('supplier_invoice.approved.notify', [
                'label' => 'Supplier invoice approved',
                'record_type' => 'supplier_invoice',
                'route_key' => self::routeKey(self::SI_ROUTE),
                'default_priority' => 'normal',
                'placeholders' => $docNo,
                'condition_fields' => [
                    'min_amount' => ['label' => 'Minimum amount', 'record_field' => 'grand_total', 'type' => 'number'],
                ],
                'approver_permission' => 'supplier_invoice.approve',
                'record_status' => 'approved',
            ]),
            self::key('supplier_invoice.ledger_sync_failed') => $base('supplier_invoice.ledger_sync_failed.notify', [
                'label' => 'Supplier invoice ledger sync failed',
                'record_type' => 'supplier_invoice',
                'route_key' => self::routeKey(self::SI_ROUTE),
                'default_priority' => 'critical',
                'placeholders' => $docNo,
                'approver_permission' => 'supplier_invoice.approve',
            ]),
            self::key('inventory.low_stock') => $base('inventory.low_stock.notify', [
                'label' => 'Inventory low stock',
                'record_type' => 'product',
                'route_key' => self::routeKey(self::PRODUCT_ROUTE),
                'placeholders' => $product,
                'recipient_kinds' => ['role', 'user', 'approver'],
                'reminder_allowed' => true,
                'approver_permission' => 'stock.adjust',
            ]),
            self::key('stock_transfer.received') => $base('stock_transfer.received.notify', [
                'label' => 'Stock transfer received',
                'record_type' => 'stock_transfer',
                'route_key' => self::routeKey(self::TRANSFER_ROUTE),
                'default_priority' => 'normal',
                'placeholders' => ['{id}', '{record_no}', '{from_sector}', '{to_sector}'],
                'approver_permission' => 'stock_transfer.approve',
            ]),
            self::key('quarantine.decision_pending') => $base('quarantine.decision_pending.notify', [
                'label' => 'Quarantine decision pending',
                'record_type' => 'quarantine_entry',
                'route_key' => self::routeKey(self::QUARANTINE_ROUTE),
                'placeholders' => $docNo,
                'reminder_allowed' => true,
                'approver_permission' => 'quarantine.justification',
            ]),
            self::key('repair_order.completed') => $base('repair_order.completed.notify', [
                'label' => 'Repair order completed',
                'record_type' => 'repair_order',
                'route_key' => self::routeKey(self::REPAIR_ROUTE),
                'default_priority' => 'normal',
                'placeholders' => $docNo,
                'approver_permission' => 'repair_order.approve',
                'record_status' => 'completed',
            ]),
            self::key('inventory.expiry_approaching') => $base('inventory.expiry_approaching.notify', [
                'label' => 'Inventory expiry approaching',
                'record_type' => 'product',
                'route_key' => self::routeKey(self::PRODUCT_ROUTE),
                'placeholders' => $product,
                'recipient_kinds' => ['role', 'user', 'approver'],
                'approver_permission' => 'stock.adjust',
            ]),
        ];
    }

    public static function get(string $key): ?array
    {
        return self::all()[$key] ?? null;
    }

    public static function routeKeys(): array
    {
        return array_keys(self::routes());
    }

    /**
     * Permissions a viewer needs for a route: the notify permission of every
     * event that deep-links there. Super admins / admins bypass (see Access).
     */
    public static function routePermissions(string $routeKey): array
    {
        $permissions = [];
        foreach (self::all() as $def) {
            if (($def['route_key'] ?? null) === $routeKey && ! empty($def['permission'])) {
                $permissions[] = $def['permission'];
            }
        }

        return array_values(array_unique($permissions));
    }

    public static function meta(): array
    {
        $out = [];
        foreach (self::all() as $key => $def) {
            $out[] = [
                'event_key' => $key,
                'label' => $def['label'],
                'default_priority' => $def['default_priority'],
                'placeholders' => $def['placeholders'],
                'condition_fields' => $def['condition_fields'],
                'recipient_kinds' => $def['recipient_kinds'],
                'reminder_allowed' => $def['reminder_allowed'],
                'record_type' => $def['record_type'],
                'route_key' => $def['route_key'],
            ];
        }

        return $out;
    }

    public static function routeRecord(string $routeKey, $id): ?object
    {
        return match ($routeKey) {
            self::routeKey(self::PR_ROUTE) => self::purchaseRequisition($id),
            self::routeKey(self::PO_ROUTE) => self::purchaseOrder($id),
            self::routeKey(self::SI_ROUTE) => self::supplierInvoice($id),
            self::routeKey(self::TRANSFER_ROUTE) => self::stockTransfer($id),
            self::routeKey(self::QUARANTINE_ROUTE) => self::quarantineEntry($id),
            self::routeKey(self::REPAIR_ROUTE) => self::repairOrder($id),
            self::routeKey(self::PRODUCT_ROUTE) => self::product($id),
            default => null,
        };
    }

    public static function eventRecord(string $eventKey, $id): ?object
    {
        $def = self::get($eventKey);

        return $def ? self::routeRecord($def['route_key'], $id) : null;
    }

    public static function purchaseRequisition($id): ?object
    {
        return DB::table('purchase_requisitions as pr')
            ->whereNull('pr.deleted_at')
            ->where('pr.id', $id)
            ->first([
                'pr.id',
                'pr.prNo as record_no',
                'pr.grandTotal as grand_total',
                'pr.status',
                'pr.companyId as company_id',
                'pr.sectorId as sector_id',
                'pr.createdBy as cr_by',
                'pr.created_at',
            ]);
    }

    public static function purchaseOrder($id): ?object
    {
        return DB::table('purchase_orders as po')
            ->whereNull('po.deleted_at')
            ->where('po.id', $id)
            ->first([
                'po.id',
                'po.poNo as record_no',
                'po.grandTotal as grand_total',
                'po.status',
                'po.companyId as company_id',
                'po.sectorId as sector_id',
                'po.createdBy as cr_by',
                'po.created_at',
            ]);
    }

    public static function supplierInvoice($id): ?object
    {
        return DB::table('supplier_invoices as si')
            ->leftJoin('purchase_orders as po', 'po.id', '=', 'si.poId')
            ->whereNull('si.deleted_at')
            ->where('si.id', $id)
            ->first([
                'si.id',
                'si.invoiceNo as record_no',
                'si.grandTotal as grand_total',
                'si.status',
                'si.companyId as company_id',
                'po.sectorId as sector_id',
                'si.createdBy as cr_by',
                'si.created_at',
            ]);
    }

    public static function stockTransfer($id): ?object
    {
        return DB::table('stock_transfers as st')
            ->leftJoin('sectors as fs', 'fs.id', '=', 'st.fromSectorId')
            ->leftJoin('sectors as ts', 'ts.id', '=', 'st.toSectorId')
            ->whereNull('st.deleted_at')
            ->where('st.id', $id)
            ->first([
                'st.id',
                'st.transferNo as record_no',
                'st.status',
                'st.companyId as company_id',
                'st.fromSectorId as sector_id',
                'st.totalQty as total_qty',
                'fs.name as from_sector',
                'ts.name as to_sector',
                'st.requestedBy as cr_by',
                'st.created_at',
            ]);
    }

    public static function quarantineEntry($id): ?object
    {
        return DB::table('quarantine_entries as qe')
            ->whereNull('qe.deleted_at')
            ->where('qe.id', $id)
            ->first([
                'qe.id',
                'qe.entryNo as record_no',
                'qe.status',
                'qe.companyId as company_id',
                'qe.sectorId as sector_id',
                'qe.totalQty as total_qty',
                'qe.createdBy as cr_by',
                'qe.created_at',
            ]);
    }

    public static function repairOrder($id): ?object
    {
        return DB::table('repair_orders as ro')
            ->leftJoin('quarantine_entries as qe', 'qe.id', '=', 'ro.quarantineEntryId')
            ->whereNull('ro.deleted_at')
            ->where('ro.id', $id)
            ->first([
                'ro.id',
                'ro.repairNo as record_no',
                'ro.status',
                'ro.companyId as company_id',
                DB::raw('COALESCE("ro"."returnSectorId", "qe"."sectorId") as sector_id'),
                'ro.createdBy as cr_by',
                'ro.created_at',
            ]);
    }

    public static function product($id): ?object
    {
        return DB::table('products')
            ->whereNull('deleted_at')
            ->where('id', $id)
            ->first([
                'id',
                'productId as record_no',
                'productId as product_no',
                'productName as product_name',
                'status',
                'companyId as company_id',
                'created_at',
            ]);
    }

    public static function companyRef(object $record): string
    {
        $companyId = $record->company_id ?? $record->companyId ?? null;
        if (! empty($companyId)) {
            return (string) $companyId;
        }

        return 'default';
    }

    public static function matches(string $eventKey, object $record, array $conditions): bool
    {
        $def = self::get($eventKey);
        if (! $def) {
            return false;
        }
        foreach (($def['condition_fields'] ?? []) as $key => $meta) {
            $threshold = $conditions[$key] ?? null;
            if ($threshold === null || $threshold === '') {
                continue;
            }
            $field = $meta['record_field'] ?? null;
            if ($field && (float) ($record->$field ?? 0) < (float) $threshold) {
                return false;
            }
        }

        return true;
    }

    public static function statusMatches(string $eventKey, object $record): bool
    {
        $def = self::get($eventKey);
        $expected = $def['record_status'] ?? null;
        if ($expected === null) {
            return true;
        }

        return strtolower((string) ($record->status ?? '')) === $expected;
    }

    public static function placeholderValues(object $record): array
    {
        $values = [];
        foreach ([
            'id',
            'record_no',
            'product_no',
            'product_name',
            'from_sector',
            'to_sector',
            'grand_total',
            'total_qty',
        ] as $field) {
            $values['{'.$field.'}'] = (string) ($record->$field ?? '');
        }

        return $values;
    }

    /** Events whose records stay actionable, so `pcns:reminders` can re-emit them. */
    public static function reminderCandidates(string $eventKey): iterable
    {
        switch ($eventKey) {
            case self::key('purchase_requisition.submitted'):
                return DB::table('purchase_requisitions')
                    ->whereNull('deleted_at')
                    ->whereIn('status', ['submitted', 'pending_approval'])
                    ->select('id')
                    ->orderBy('id')
                    ->cursor();
            case self::key('quarantine.decision_pending'):
                return DB::table('quarantine_entries')
                    ->whereNull('deleted_at')
                    ->where('status', 'under_review')
                    ->select('id')
                    ->orderBy('id')
                    ->cursor();
            case self::key('inventory.low_stock'):
                return DB::table('stock_alerts')
                    ->where('alertType', 'low_stock')
                    ->where('status', 'active')
                    ->where(function ($q) {
                        $q->where('isSnoozed', false)->orWhereNull('isSnoozed');
                    })
                    ->select('productId as id')
                    ->distinct()
                    ->orderBy('productId')
                    ->cursor();
            default:
                return [];
        }
    }

    /**
     * Detectors run by `pcns:scan` (hourly). Each emit happens inside its own
     * transaction and is deduped per record + window, so re-scanning is cheap.
     */
    public static function scan(): void
    {
        $emit = function (string $eventKey, $record, array $context = []) {
            if (! $record || ! Outbox::enabled($eventKey)) {
                return;
            }
            DB::transaction(function () use ($eventKey, $record, $context) {
                Outbox::emit($eventKey, $record, $context);
            });
        };

        if (DB::getSchemaBuilder()->hasTable('stocks')) {
            $stocks = DB::table('stocks')
                ->whereNotNull('expiryDate')
                ->whereNotNull('productId')
                ->where('expiryDate', '>', now())
                ->where('expiryDate', '<=', now()->addDays(self::EXPIRY_WARNING_DAYS))
                ->where('availableQty', '>', 0)
                ->where('stockPool', 'available')
                ->orderBy('id')
                ->get(['id', 'productId', 'expiryDate']);

            foreach ($stocks as $stock) {
                $expiry = Carbon::parse($stock->expiryDate);
                $emit(
                    self::key('inventory.expiry_approaching'),
                    self::product($stock->productId),
                    ['dedupe_suffix' => 'expiry:'.$stock->id.':'.$expiry->toDateString()],
                );
            }
        }
    }

    /**
     * Default rules seeded by the migration. Every rule is seeded DISABLED so
     * nothing fires until an administrator enables it.
     */
    public static function defaultRules(): array
    {
        return [
            self::key('purchase_requisition.submitted') => [
                'enabled' => false,
                'priority' => 'high',
                'recipients' => [['kind' => 'approver', 'ref' => null]],
                'messages' => [
                    'bn' => ['ক্রয় চাহিদা অনুমোদনের অপেক্ষায়', 'ক্রয় চাহিদা #{record_no} অনুমোদনের জন্য জমা হয়েছে।'],
                    'en' => ['Requisition awaiting approval', 'Purchase requisition #{record_no} was submitted for approval.'],
                ],
            ],
            self::key('purchase_order.approved') => [
                'enabled' => false,
                'priority' => 'normal',
                'recipients' => [['kind' => 'requester', 'ref' => null]],
                'messages' => [
                    'bn' => ['ক্রয় আদেশ অনুমোদিত', 'ক্রয় আদেশ #{record_no} অনুমোদিত হয়েছে।'],
                    'en' => ['Purchase order approved', 'Purchase order #{record_no} has been approved.'],
                ],
            ],
            self::key('supplier_invoice.approved') => [
                'enabled' => false,
                'priority' => 'normal',
                'recipients' => [['kind' => 'requester', 'ref' => null]],
                'messages' => [
                    'bn' => ['সরবরাহকারী ইনভয়েস অনুমোদিত', 'ইনভয়েস #{record_no} অনুমোদিত হয়েছে।'],
                    'en' => ['Supplier invoice approved', 'Supplier invoice #{record_no} has been approved.'],
                ],
            ],
            self::key('supplier_invoice.ledger_sync_failed') => [
                'enabled' => false,
                'priority' => 'critical',
                'recipients' => [['kind' => 'approver', 'ref' => null]],
                'messages' => [
                    'bn' => ['লেজার সিঙ্ক ব্যর্থ', 'ইনভয়েস #{record_no} হিসাব সিস্টেমে পোস্ট করা যায়নি।'],
                    'en' => ['Ledger sync failed', 'Supplier invoice #{record_no} could not be posted to the accounts ledger.'],
                ],
            ],
            self::key('inventory.low_stock') => [
                'enabled' => false,
                'priority' => 'high',
                'recipients' => [['kind' => 'approver', 'ref' => null]],
                'messages' => [
                    'bn' => ['স্টক কম', 'পণ্য {product_name} ({product_no}) এর স্টক রি-অর্ডার লেভেলের নিচে।'],
                    'en' => ['Low stock', '{product_name} ({product_no}) is below its reorder level.'],
                ],
            ],
            self::key('stock_transfer.received') => [
                'enabled' => false,
                'priority' => 'normal',
                'recipients' => [['kind' => 'requester', 'ref' => null]],
                'messages' => [
                    'bn' => ['স্টক ট্রান্সফার গৃহীত', 'ট্রান্সফার #{record_no} ({from_sector} → {to_sector}) গৃহীত হয়েছে।'],
                    'en' => ['Stock transfer received', 'Transfer #{record_no} ({from_sector} → {to_sector}) was received.'],
                ],
            ],
            self::key('quarantine.decision_pending') => [
                'enabled' => false,
                'priority' => 'high',
                'recipients' => [['kind' => 'approver', 'ref' => null]],
                'messages' => [
                    'bn' => ['কোয়ারেন্টিন সিদ্ধান্ত অপেক্ষমাণ', 'কোয়ারেন্টিন এন্ট্রি #{record_no} এর সিদ্ধান্ত দেওয়া প্রয়োজন।'],
                    'en' => ['Quarantine decision pending', 'Quarantine entry #{record_no} is waiting for a disposition decision.'],
                ],
            ],
            self::key('repair_order.completed') => [
                'enabled' => false,
                'priority' => 'normal',
                'recipients' => [['kind' => 'requester', 'ref' => null]],
                'messages' => [
                    'bn' => ['মেরামত সম্পন্ন', 'মেরামত আদেশ #{record_no} সম্পন্ন হয়েছে।'],
                    'en' => ['Repair completed', 'Repair order #{record_no} has been completed.'],
                ],
            ],
            self::key('inventory.expiry_approaching') => [
                'enabled' => false,
                'priority' => 'high',
                'recipients' => [['kind' => 'approver', 'ref' => null]],
                'messages' => [
                    'bn' => ['মেয়াদ শেষ ঘনিয়ে আসছে', 'পণ্য {product_name} ({product_no}) এর ব্যাচের মেয়াদ শীঘ্রই শেষ হবে।'],
                    'en' => ['Expiry approaching', 'A batch of {product_name} ({product_no}) is expiring soon.'],
                ],
            ],
        ];
    }
}
