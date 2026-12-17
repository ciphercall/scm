<?php

namespace App\Services;

use App\Models\Product;
use App\Models\ProductAllowedUom;
use App\Models\Stock;
use App\Models\UomGroup;
use App\Models\UomGroupUnit;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProductUomEditGuardService
{
    private const TERMINAL_PRODUCT_REQUEST_STATUSES = ['cancelled', 'rejected', 'closed'];

    private const TERMINAL_PURCHASE_REQUISITION_STATUSES = ['cancelled', 'rejected', 'closed'];

    private const TERMINAL_RFQ_STATUSES = ['cancelled', 'closed'];

    private const TERMINAL_PURCHASE_ORDER_STATUSES = ['cancelled', 'closed'];

    public function buildContext(Product $product): array
    {
        $product->loadMissing(['unit', 'allowedUoms']);

        $totalStockQty = $this->totalStockQty((int) $product->id);
        $openProcurement = $this->openProcurementBreakdown((int) $product->id);
        $openProcurementCount = array_sum($openProcurement);

        $lockReasons = [];
        if ($totalStockQty > 0) {
            $lockReasons[] = 'stock';
        }
        if ($openProcurementCount > 0) {
            $lockReasons[] = 'procurement';
        }

        $isLocked = $lockReasons !== [];
        $enforcedUnitId = $product->unitId ? (int) $product->unitId : null;
        $matchingGroups = $enforcedUnitId
            ? $this->matchingUomGroups($enforcedUnitId)
            : collect();

        $resolvedUomGroupId = $isLocked
            ? $this->resolveUomGroupId($product, $matchingGroups)
            : ($product->uomGroupId ? (int) $product->uomGroupId : null);

        $resolvedGroup = $resolvedUomGroupId
            ? $matchingGroups->firstWhere('id', $resolvedUomGroupId)
            : null;

        return [
            'isLocked' => $isLocked,
            'canEditUom' => !$isLocked,
            'canEditAllowedUoms' => $isLocked && $resolvedUomGroupId !== null,
            'lockReasons' => $lockReasons,
            'totalStockQty' => $totalStockQty,
            'openProcurementCount' => $openProcurementCount,
            'openProcurement' => $openProcurement,
            'enforcedUnitId' => $enforcedUnitId,
            'enforcedUnitName' => $product->unit?->name,
            'matchingUomGroupIds' => $matchingGroups->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
            'resolvedUomGroupId' => $resolvedUomGroupId,
            'resolvedUomGroupName' => $resolvedGroup?->name,
        ];
    }

    public function assertUomChangesAllowed(Product $product, Request $request): void
    {
        $context = $this->buildContext($product);

        if (!$context['isLocked']) {
            return;
        }

        $errors = [];

        // NOTE: unitId is intentionally not blocked here even when locked —
        // changing it is now handled by ProductUnitCascadeService, which
        // relabels the unit across every table that references this
        // product (stock, GRN, PR/PO/RFQ lines, etc.) after save.

        if ($request->exists('isScaleable') && $request->boolean('isScaleable') !== (bool) $product->isScaleable) {
            $errors['isScaleable'][] = 'Scaleable setting cannot be changed while stock or open procurement exists.';
        }

        $requestedGroupId = $request->input('uomGroupId', $product->uomGroupId);
        $resolvedGroupId = $context['resolvedUomGroupId'];

        if ($resolvedGroupId === null) {
            if ($this->requestValueChanged($request, 'uomGroupId', $product->uomGroupId)) {
                $errors['uomGroupId'][] = 'UOM group cannot be changed: the current base unit is not in any active UOM group.';
            }
        } elseif ($request->exists('uomGroupId') && (int) $requestedGroupId !== (int) $resolvedGroupId) {
            $errors['uomGroupId'][] = 'A compatible UOM group is enforced while stock or open procurement exists.';
        }

        foreach ($this->validateAllowedUomChanges($product, $request, $context) as $field => $messages) {
            $errors[$field] = array_merge($errors[$field] ?? [], (array) $messages);
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    private function totalStockQty(int $productId): float
    {
        return (float) Stock::query()
            ->where('productId', $productId)
            ->sum('quantity');
    }

    /**
     * @return array{productRequests: int, purchaseRequisitions: int, rfqs: int, purchaseOrders: int}
     */
    private function openProcurementBreakdown(int $productId): array
    {
        return [
            'productRequests' => $this->countOpenProductRequests($productId),
            'purchaseRequisitions' => $this->countOpenPurchaseRequisitions($productId),
            'rfqs' => $this->countOpenRfqs($productId),
            'purchaseOrders' => $this->countOpenPurchaseOrders($productId),
        ];
    }

    private function countOpenProductRequests(int $productId): int
    {
        return (int) DB::table('product_request_items')
            ->join('product_requests', 'product_request_items.requestId', '=', 'product_requests.id')
            ->where('product_request_items.productId', $productId)
            ->whereNotIn('product_requests.status', self::TERMINAL_PRODUCT_REQUEST_STATUSES)
            ->distinct()
            ->count('product_requests.id');
    }

    private function countOpenPurchaseRequisitions(int $productId): int
    {
        return (int) DB::table('purchase_requisition_items')
            ->join('purchase_requisitions', 'purchase_requisition_items.prId', '=', 'purchase_requisitions.id')
            ->where('purchase_requisition_items.productId', $productId)
            ->whereNotIn('purchase_requisitions.status', self::TERMINAL_PURCHASE_REQUISITION_STATUSES)
            ->where(function ($query) {
                $query
                    ->where('purchase_requisition_items.pendingQty', '>', 0)
                    ->orWhereColumn('purchase_requisition_items.quantity', '>', 'purchase_requisition_items.orderedQty');
            })
            ->distinct()
            ->count('purchase_requisitions.id');
    }

    private function countOpenRfqs(int $productId): int
    {
        return (int) DB::table('rfq_items')
            ->join('rfqs', 'rfq_items.rfqId', '=', 'rfqs.id')
            ->where('rfq_items.productId', $productId)
            ->whereNotIn('rfqs.status', self::TERMINAL_RFQ_STATUSES)
            ->distinct()
            ->count('rfqs.id');
    }

    private function countOpenPurchaseOrders(int $productId): int
    {
        return (int) DB::table('purchase_order_items')
            ->join('purchase_orders', 'purchase_order_items.poId', '=', 'purchase_orders.id')
            ->where('purchase_order_items.productId', $productId)
            ->whereNotIn('purchase_orders.status', self::TERMINAL_PURCHASE_ORDER_STATUSES)
            ->where(function ($query) {
                $query
                    ->where('purchase_order_items.pendingQty', '>', 0)
                    ->orWhereColumn('purchase_order_items.quantity', '>', 'purchase_order_items.receivedQty');
            })
            ->distinct()
            ->count('purchase_orders.id');
    }

    /**
     * @return Collection<int, UomGroup>
     */
    private function matchingUomGroups(int $unitId): Collection
    {
        return UomGroup::query()
            ->where('status', 'active')
            ->whereHas('groupUnits', function ($query) use ($unitId) {
                $query
                    ->where('unitId', $unitId)
                    ->where('isActive', true);
            })
            ->orderBy('name')
            ->get();
    }

    /**
     * @param  Collection<int, UomGroup>  $matchingGroups
     */
    private function resolveUomGroupId(Product $product, Collection $matchingGroups): ?int
    {
        if ($matchingGroups->isEmpty()) {
            return null;
        }

        $currentGroupId = $product->uomGroupId ? (int) $product->uomGroupId : null;

        if ($currentGroupId && $matchingGroups->contains('id', $currentGroupId)) {
            return $currentGroupId;
        }

        $referenceMatch = $matchingGroups->first(
            fn (UomGroup $group) => (int) $group->referenceUnitId === (int) $product->unitId
        );

        if ($referenceMatch) {
            return (int) $referenceMatch->id;
        }

        return (int) $matchingGroups->first()->id;
    }

    private function requestValueChanged(Request $request, string $field, mixed $currentValue): bool
    {
        if (!$request->exists($field) && $field !== 'unitId') {
            return false;
        }

        $incoming = $request->input($field, $currentValue);

        if ($incoming === null || $incoming === '') {
            $normalizedIncoming = null;
        } else {
            $normalizedIncoming = is_numeric($incoming) ? (int) $incoming : $incoming;
        }

        $normalizedCurrent = $currentValue === null || $currentValue === ''
            ? null
            : (is_numeric($currentValue) ? (int) $currentValue : $currentValue);

        return $normalizedIncoming !== $normalizedCurrent;
    }

    private function allowedUomIdsMatch(Product $product, Request $request): bool
    {
        $current = ProductAllowedUom::query()
            ->where('productId', $product->id)
            ->pluck('unitId')
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->sort()
            ->values()
            ->all();

        $requested = collect($request->input('allowedUomIds', []))
            ->filter(fn ($id) => is_numeric($id))
            ->map(fn ($id) => (int) $id)
            ->sort()
            ->values()
            ->all();

        return $current === $requested;
    }

    /**
     * @return array<string, array<int, string>>
     */
    private function validateAllowedUomChanges(Product $product, Request $request, array $context): array
    {
        if (!$request->has('allowedUomIds') || $this->allowedUomIdsMatch($product, $request)) {
            return [];
        }

        $resolvedGroupId = $context['resolvedUomGroupId'] ?? null;

        if ($resolvedGroupId === null) {
            return [
                'allowedUomIds' => [
                    'Allowed units cannot be changed while stock or open procurement exists.',
                ],
            ];
        }

        $requested = collect($request->input('allowedUomIds', []))
            ->filter(fn ($id) => is_numeric($id))
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        $groupUnitIds = UomGroupUnit::query()
            ->where('uomGroupId', $resolvedGroupId)
            ->where('isActive', true)
            ->pluck('unitId')
            ->map(fn ($id) => (int) $id)
            ->all();

        $invalid = $requested->filter(
            fn (int $unitId) => !in_array($unitId, $groupUnitIds, true)
        );

        if ($invalid->isNotEmpty()) {
            return [
                'allowedUomIds' => [
                    'Allowed units must belong to the enforced UOM group.',
                ],
            ];
        }

        $baseUnitId = $product->unitId ? (int) $product->unitId : null;

        if ($baseUnitId !== null && !$requested->contains($baseUnitId)) {
            return [
                'allowedUomIds' => [
                    'Base unit must remain in allowed units.',
                ],
            ];
        }

        return [];
    }
}
