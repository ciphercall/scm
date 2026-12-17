<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\PurchaseOrder;
use App\Models\SupplierInvoice;
use App\Models\Vendor;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PublicVendorTransactionService
{
    private const PO_STATUSES = [
        'approved',
        'sent',
        'acknowledged',
        'in_progress',
        'partially_received',
        'fully_received',
    ];

    private const GRN_EXCLUDED_STATUSES = [
        'completed',
        'cancelled',
    ];

    private const INVOICE_EXCLUDED_STATUSES = [
        'cancelled',
    ];

    private const DEFAULT_PER_PAGE = 50;
    private const MAX_PER_PAGE = 200;
    private const UNPAGINATED_LIMIT = 1000;

    public function getTransactions(Request $request): array
    {
        $vendor = $this->resolveVendor($request);

        $companyIdRaw = $this->firstFilled($request, ['companyId', 'company_id']);
        $companyId = $companyIdRaw !== null && $companyIdRaw !== '' ? (int) $companyIdRaw : null;

        $vendorType = $this->normalizeString($request->input('vendorType'));
        $vendorCategory = $this->normalizeString($request->input('vendorCategory'));

        if (!$this->vendorMatchesFilters($vendor, $vendorType, $vendorCategory)) {
            return $this->emptyPayload($vendor);
        }

        $paginating = $this->shouldPaginate($request);
        $perPage = $paginating ? $this->resolvePerPage($request) : self::UNPAGINATED_LIMIT;

        $poQuery = $this->purchaseOrderQuery($request, (int) $vendor->id, $companyId, $vendorType, $vendorCategory);
        $grnQuery = $this->grnQuery($request, (int) $vendor->id, $companyId, $vendorType, $vendorCategory);
        $invoiceQuery = $this->supplierInvoiceQuery($request, (int) $vendor->id, $companyId, $vendorType, $vendorCategory);

        $summary = $this->summary($poQuery, $grnQuery, $invoiceQuery);

        $purchaseOrders = $this->loadList($request, $poQuery, $paginating, $perPage, 'poPage');
        $grns = $this->loadList($request, $grnQuery, $paginating, $perPage, 'grnPage');
        $supplierInvoices = $this->loadList($request, $invoiceQuery, $paginating, $perPage, 'invoicePage');

        return [
            'vendor' => (new \App\Http\Resources\PublicVendorResource($vendor))->resolve(),
            'purchaseOrders' => $purchaseOrders['data'],
            'grns' => $grns['data'],
            'supplierInvoices' => $supplierInvoices['data'],
            'meta' => [
                'purchaseOrders' => $purchaseOrders['meta'],
                'grns' => $grns['meta'],
                'supplierInvoices' => $supplierInvoices['meta'],
            ],
            'summary' => $summary,
        ];
    }

    private function resolveVendor(Request $request): Vendor
    {
        $vendorCode = $this->normalizeString($request->input('vendor_code'));
        $vendorId = $request->input('vendorId');

        if ($vendorCode === null) {
            if ($vendorId === null) {
                throw ValidationException::withMessages([
                    'vendor_code' => ['The vendor_code or vendorId field is required.'],
                ]);
            }

            $vendor = Vendor::query()
                ->where('id', (int) $vendorId)
                ->where('status', 'active')
                ->first();

            if (!$vendor) {
                throw ValidationException::withMessages([
                    'vendorId' => ['The selected vendor does not exist or is not active.'],
                ]);
            }

            return $vendor;
        }

        $companyIdRaw = $this->firstFilled($request, ['companyId', 'company_id']);
        $companyId = $companyIdRaw !== null && $companyIdRaw !== '' ? (int) $companyIdRaw : null;

        $vendor = $this->findVendorByCode($vendorCode, $companyId);

        if (!$vendor) {
            throw ValidationException::withMessages([
                'vendor_code' => ['No active vendor found for the given vendor_code.'],
            ]);
        }

        if ($vendorId !== null && (int) $vendorId !== (int) $vendor->id) {
            throw ValidationException::withMessages([
                'vendorId' => ['The provided vendorId does not match the vendor_code.'],
            ]);
        }

        return $vendor;
    }

    private function findVendorByCode(string $vendorCode, ?int $companyId): ?Vendor
    {
        $baseQuery = Vendor::query()
            ->where('status', 'active')
            ->whereRaw('LOWER(vendor_code) = LOWER(?)', [$vendorCode]);

        if ($companyId !== null) {
            $vendor = (clone $baseQuery)
                ->where('company_id', $companyId)
                ->first();

            if ($vendor) {
                return $vendor;
            }
        }

        $candidates = (clone $baseQuery)->get();

        if ($candidates->count() > 1) {
            throw ValidationException::withMessages([
                'vendor_code' => ["Multiple active vendors match vendor_code \"{$vendorCode}\"; please provide companyId to disambiguate."],
            ]);
        }

        return $candidates->first();
    }

    private function purchaseOrderQuery(Request $request, int $vendorId, ?int $companyId, ?string $vendorType, ?string $vendorCategory): Builder
    {
        $query = PurchaseOrder::query()
            ->where('vendorId', $vendorId)
            ->when($companyId, fn (Builder $q) => $q->where('companyId', $companyId))
            ->whereIn('status', self::PO_STATUSES)
            ->with([
                'items.product.category',
                'items.product.subCategory',
                'items.product.childCategory',
                'items.product.unit',
                'items.unit',
                'items.brand',
                'vendor',
                'company',
                'sector',
            ])
            ->withCount('items')
            ->orderBy('poDate', 'desc');

        $this->applyDateRange($request, $query, 'poDate');
        $this->applyVendorFilters($query, $vendorType, $vendorCategory);

        return $query;
    }

    private function grnQuery(Request $request, int $vendorId, ?int $companyId, ?string $vendorType, ?string $vendorCategory): Builder
    {
        $query = GoodsReceiveNote::query()
            ->whereNull('parentGrnId')
            ->where('vendorId', $vendorId)
            ->when($companyId, fn (Builder $q) => $q->where('companyId', $companyId))
            ->whereNotIn('status', self::GRN_EXCLUDED_STATUSES)
            ->with([
                'purchaseOrder:id,poNo,poDate,status,grandTotal',
                'vendor:id,display_name,legal_name,vendor_code',
                'company:id,nameEn,nameBn',
                'sector:id,name',
                'items.product.category',
                'items.product.subCategory',
                'items.product.childCategory',
                'items.product.unit',
                'items.unit',
                'items.poItem:id,unitPrice',
                'chunks.items.product.category',
                'chunks.items.product.subCategory',
                'chunks.items.product.childCategory',
                'chunks.items.product.unit',
                'chunks.items.unit',
                'chunks.items.poItem:id,unitPrice',
                'chunks.purchaseOrder:id,poNo,poDate,status,grandTotal',
                'chunks.vendor:id,display_name,legal_name,vendor_code',
                'chunks.company:id,nameEn,nameBn',
                'chunks.sector:id,name',
            ])
            ->withCount('items')
            ->orderBy('grnDate', 'desc');

        $this->applyDateRange($request, $query, 'grnDate');
        $this->applyVendorFilters($query, $vendorType, $vendorCategory);

        return $query;
    }

    private function supplierInvoiceQuery(Request $request, int $vendorId, ?int $companyId, ?string $vendorType, ?string $vendorCategory): Builder
    {
        $query = SupplierInvoice::query()
            ->where('vendorId', $vendorId)
            ->when($companyId, fn (Builder $q) => $q->where('companyId', $companyId))
            ->whereNotIn('status', self::INVOICE_EXCLUDED_STATUSES)
            ->with([
                'items.product.category',
                'items.product.subCategory',
                'items.product.childCategory',
                'items.product.unit',
                'items.unit',
                'purchaseOrder:id,poNo,poDate,status,grandTotal,sectorId',
                'grn:id,grnNo,grnDate,status,totalReceivedQty,sectorId',
                'vendor:id,display_name,legal_name,vendor_code',
                'company:id,nameEn,nameBn',
            ])
            ->withCount('items')
            ->orderBy('invoiceDate', 'desc');

        $this->applyDateRange($request, $query, 'invoiceDate');
        $this->applyVendorFilters($query, $vendorType, $vendorCategory);

        return $query;
    }

    private function applyDateRange(Request $request, Builder $query, string $column): void
    {
        $start = $this->firstFilled($request, ['startDate', 'fromDate']);
        $end = $this->firstFilled($request, ['endDate', 'toDate']);

        if ($start !== null && $end !== null) {
            $query->whereBetween($column, [$start, $end]);
            return;
        }

        if ($start !== null) {
            $query->whereDate($column, '>=', $start);
        }

        if ($end !== null) {
            $query->whereDate($column, '<=', $end);
        }
    }

    private function applyVendorFilters(Builder $query, ?string $vendorType, ?string $vendorCategory): void
    {
        if ($vendorType) {
            $query->whereHas('vendor', fn (Builder $q) => $q->where('vendor_type', $vendorType));
        }

        if ($vendorCategory) {
            $query->whereHas('vendor', fn (Builder $q) => $q->where('vendor_category', $vendorCategory));
        }
    }

    private function loadList(Request $request, Builder $query, bool $paginating, int $perPage, string $pageKey): array
    {
        if (!$paginating) {
            $items = $query->limit(self::UNPAGINATED_LIMIT)->get();
            $count = $items->count();
            $resourceClass = $this->resourceClassFor($query);

            return [
                'data' => $resourceClass::collection($items)->resolve(),
                'meta' => [
                    'paginated' => false,
                    'current_page' => 1,
                    'last_page' => 1,
                    'per_page' => $count,
                    'total' => $count,
                ],
            ];
        }

        $page = max(1, (int) $request->input($pageKey, 1));
        $paginator = $query->paginate($perPage, ['*'], $pageKey, $page);
        $resourceClass = $this->resourceClassFor($query);

        return [
            'data' => $resourceClass::collection($paginator->getCollection())->resolve(),
            'meta' => [
                'paginated' => true,
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ];
    }

    private function resourceClassFor(Builder $query): string
    {
        $model = $query->getModel();

        return match ($model::class) {
            PurchaseOrder::class => \App\Http\Resources\PublicPurchaseOrderResource::class,
            GoodsReceiveNote::class => \App\Http\Resources\PublicGoodsReceiveNoteResource::class,
            SupplierInvoice::class => \App\Http\Resources\PublicSupplierInvoiceResource::class,
            default => \Illuminate\Http\Resources\Json\JsonResource::class,
        };
    }

    private function summary(Builder $poQuery, Builder $grnQuery, Builder $invoiceQuery): array
    {
        return [
            'purchaseOrders' => [
                'count' => (int) (clone $poQuery)->reorder()->count(),
                'totalGrandTotal' => (float) ((clone $poQuery)->reorder()->sum('grandTotal') ?? 0),
            ],
            'grns' => [
                'count' => (int) (clone $grnQuery)->reorder()->count(),
                'totalReceivedQty' => (float) ((clone $grnQuery)->reorder()->sum('totalReceivedQty') ?? 0),
                'totalAcceptedQty' => (float) ((clone $grnQuery)->reorder()->sum('totalAcceptedQty') ?? 0),
            ],
            'supplierInvoices' => [
                'count' => (int) (clone $invoiceQuery)->reorder()->count(),
                'totalGrandTotal' => (float) ((clone $invoiceQuery)->reorder()->sum('grandTotal') ?? 0),
                'totalPaid' => (float) ((clone $invoiceQuery)->reorder()->sum('paidAmount') ?? 0),
                'totalBalance' => (float) ((clone $invoiceQuery)->reorder()->sum('balanceAmount') ?? 0),
            ],
        ];
    }

    private function shouldPaginate(Request $request): bool
    {
        return $request->filled('poPage')
            || $request->filled('grnPage')
            || $request->filled('invoicePage');
    }

    private function resolvePerPage(Request $request): int
    {
        $raw = $this->firstFilled($request, ['perPage', 'limit', 'per_page']);
        $perPage = (int) ($raw ?? self::DEFAULT_PER_PAGE);

        if ($perPage <= 0) {
            return self::DEFAULT_PER_PAGE;
        }

        return min($perPage, self::MAX_PER_PAGE);
    }

    private function firstFilled(Request $request, array $keys): mixed
    {
        foreach ($keys as $key) {
            $value = $request->input($key);
            if ($value !== null && $value !== '') {
                return $value;
            }
        }

        return null;
    }

    private function normalizeString(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return strtolower(trim((string) $value));
    }

    private function vendorMatchesFilters(Vendor $vendor, ?string $vendorType, ?string $vendorCategory): bool
    {
        if ($vendorType !== null && strtolower((string) $vendor->vendor_type) !== $vendorType) {
            return false;
        }

        if ($vendorCategory !== null && strtolower((string) $vendor->vendor_category) !== $vendorCategory) {
            return false;
        }

        return true;
    }

    private function emptyPayload(Vendor $vendor): array
    {
        $emptyMeta = [
            'paginated' => false,
            'current_page' => 1,
            'last_page' => 1,
            'per_page' => 0,
            'total' => 0,
        ];

        return [
            'vendor' => (new \App\Http\Resources\PublicVendorResource($vendor))->resolve(),
            'purchaseOrders' => [],
            'grns' => [],
            'supplierInvoices' => [],
            'meta' => [
                'purchaseOrders' => $emptyMeta,
                'grns' => $emptyMeta,
                'supplierInvoices' => $emptyMeta,
            ],
            'summary' => [
                'purchaseOrders' => ['count' => 0, 'totalGrandTotal' => 0.0],
                'grns' => ['count' => 0, 'totalReceivedQty' => 0.0, 'totalAcceptedQty' => 0.0],
                'supplierInvoices' => ['count' => 0, 'totalGrandTotal' => 0.0, 'totalPaid' => 0.0, 'totalBalance' => 0.0],
            ],
        ];
    }
}
