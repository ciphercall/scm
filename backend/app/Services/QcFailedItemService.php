<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\QcChunkLog;
use App\Models\QcFailedItem;
use App\Models\QcInspection;
use App\Models\Stock;
use App\Models\StockLedger;
use App\Models\VendorReturn;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class QcFailedItemService
{
    public function __construct(
        protected StockService $stockService,
        protected VendorReturnService $vendorReturnService,
        protected StockReturnDestinationService $returnDestinationService,
    ) {
    }

    public function materializeFromChunk(QcChunkLog $log): ?QcFailedItem
    {
        $failedDelta = max(0.0, (float) ($log->failedQtyDelta ?? 0));

        if ($failedDelta <= 0) {
            return null;
        }

        $existing = QcFailedItem::query()->where('qcChunkLogId', $log->id)->first();

        if ($existing) {
            return $existing;
        }

        return DB::transaction(function () use ($log, $failedDelta) {
            $log->loadMissing([
                'inspection.purchaseOrder',
                'inspection.purchaseOrderItem',
                'inspection.product',
                'grn.items',
            ]);

            $inspection = $log->inspection;

            if (! $inspection) {
                return null;
            }

            $po = $inspection->purchaseOrder;
            $vendorId = $po?->vendorId ?? $inspection->getAttribute('vendorId');

            if (! $vendorId) {
                return null;
            }

            $grnItemId = $inspection->grnItemId;
            $chunkGrn = $log->grn;
            if ($chunkGrn) {
                $chunkGrn->loadMissing('items');
                $grnItemId = $chunkGrn->items->first()?->id ?? $grnItemId;
            }

            $poItem = $inspection->purchaseOrderItem;
            $unitCost = (float) (
                $inspection->grnItem?->unitPrice
                ?? $poItem?->unitPrice
                ?? 0
            );

            $item = QcFailedItem::query()->create([
                'qcInspectionId' => $inspection->id,
                'qcChunkLogId' => $log->id,
                'grnItemId' => $grnItemId,
                'companyId' => $inspection->companyId,
                'sectorId' => $inspection->sectorId,
                'vendorId' => $vendorId,
                'poId' => $inspection->poId,
                'poItemId' => $inspection->poItemId,
                'productId' => $inspection->productId,
                'failedQty' => $failedDelta,
                'returnedQty' => 0,
                'status' => QcFailedItem::STATUS_PENDING,
                'batchNo' => $log->batchNo ?? $inspection->batchNo,
                'lotNo' => $log->lotNo ?? $inspection->lotNo,
                'serialNo' => $log->serialNo,
                'expiryDate' => $log->expiryDate ?? $inspection->expiryDate,
                'uomId' => $poItem?->uomId ?? $inspection->uomId,
                'unitCost' => $unitCost,
                'recordedAt' => $log->recordedAt ?? now(),
                'createdBy' => $log->recordedBy
                    ?? $inspection->createdBy
                    ?? $inspection->inspectedBy
                    ?? auth()->id(),
            ]);

            $sourceKey = sprintf('qc_failed:chunk:%d', $log->id);

            if (! StockLedger::query()->where('sourceKey', $sourceKey)->exists()) {
                try {
                    $stock = $this->stockService->addStock([
                        'productId' => $item->productId,
                        'sectorId' => $item->sectorId,
                        'companyId' => $item->companyId,
                        'batchNo' => $item->batchNo,
                        'lotNo' => $item->lotNo,
                        'serialNo' => $item->serialNo,
                        'manufactureDate' => $inspection->manufactureDate,
                        'expiryDate' => $item->expiryDate,
                        'quantity' => $failedDelta,
                        'uomId' => $item->uomId,
                        'unitCost' => $unitCost,
                        'stockPool' => Stock::POOL_QC_FAILED,
                        'stockCondition' => Stock::CONDITION_GOOD,
                        'status' => 'in_qc',
                        'referenceNo' => $inspection->inspectionNo,
                        'sourceKey' => $sourceKey,
                        'transactionType' => 'qc_failed_in',
                        'documentType' => QcFailedItem::class,
                        'documentId' => $item->id,
                        'vendorId' => $vendorId,
                        'remarks' => 'QC failed quantity isolated from issuable stock',
                        'createdBy' => $log->recordedBy ?? auth()->id() ?? 1,
                    ]);
                } catch (QueryException $exception) {
                    if (! $this->isUniqueViolation($exception)) {
                        throw $exception;
                    }

                    $stock = Stock::query()
                        ->where('companyId', $item->companyId)
                        ->where('sectorId', $item->sectorId)
                        ->where('productId', $item->productId)
                        ->where('batchNo', $item->batchNo)
                        ->where('lotNo', $item->lotNo)
                        ->where('stockPool', Stock::POOL_QC_FAILED)
                        ->first();
                }

                if (isset($stock)) {
                    $item->update([
                        'stockId' => $stock->id,
                        'updatedBy' => auth()->id(),
                    ]);
                }
            }

            return $item->fresh();
        });
    }

    public function buildIndexQuery(Request $request): Builder
    {
        $query = QcFailedItem::query()
            ->with([
                'inspection:id,inspectionNo,status,result,failureReason',
                'purchaseOrder:id,poNo',
                'product:id,productName,productId',
                'vendor:id,display_name,legal_name',
                'sector:id,name,salesPointName',
                'company:id,nameEn',
                'vendorReturn:id,returnNo,status,expectedResolution',
                'chunkLog:id,parameterResults,remarks,challanNo',
                'creator:id,name,username',
                'updater:id,name,username',
                'submitter:id,name,username',
                'approver:id,name,username',
            ])
            ->orderByDesc('recordedAt')
            ->orderByDesc('id');

        if ($search = $request->input('search')) {
            $query->where(function (Builder $q) use ($search) {
                $q->where('batchNo', 'ilike', "%{$search}%")
                    ->orWhere('lotNo', 'ilike', "%{$search}%")
                    ->orWhereHas('inspection', fn (Builder $iq) => $iq->where('inspectionNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('purchaseOrder', fn (Builder $pq) => $pq->where('poNo', 'ilike', "%{$search}%"))
                    ->orWhereHas('product', function (Builder $pq) use ($search) {
                        $pq->where('productName', 'ilike', "%{$search}%")
                            ->orWhere('productId', 'ilike', "%{$search}%");
                    })
                    ->orWhereHas('vendor', function (Builder $vq) use ($search) {
                        $vq->where('display_name', 'ilike', "%{$search}%")
                            ->orWhere('legal_name', 'ilike', "%{$search}%");
                    });
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        foreach (['companyId', 'sectorId', 'vendorId', 'productId', 'poId'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->input($filter));
            }
        }

        if (!$request->filled('productId') && ($request->filled('categoryId') || $request->filled('subCategoryId') || $request->filled('childCategoryId'))) {
            $categoryId = $request->input('categoryId');
            $subCategoryId = $request->input('subCategoryId');
            $childCategoryId = $request->input('childCategoryId');
            $query->whereHas('product', function (Builder $productQuery) use ($categoryId, $subCategoryId, $childCategoryId) {
                if ($categoryId) {
                    $productQuery->where('categoryId', $categoryId);
                }
                if ($subCategoryId) {
                    $productQuery->where('subCategoryId', $subCategoryId);
                }
                if ($childCategoryId) {
                    $productQuery->where('childCategoryId', $childCategoryId);
                }
            });
        }

        if ($request->filled('startDate')) {
            $query->whereDate('recordedAt', '>=', $request->input('startDate'));
        }

        if ($request->filled('endDate')) {
            $query->whereDate('recordedAt', '<=', $request->input('endDate'));
        }

        return $query;
    }

    public function paginate(Request $request, int $default = 15, int $max = 100): LengthAwarePaginator
    {
        $limit = (int) ($request->input('per_page') ?? $request->input('limit') ?? $request->input('perPage') ?? $default);
        $limit = min(max($limit, 1), $max);

        return $this->buildIndexQuery($request)->paginate($limit);
    }

    public function summary(array $filters = []): array
    {
        $query = QcFailedItem::query();

        foreach (['companyId', 'sectorId', 'vendorId', 'productId', 'poId'] as $key) {
            if (! empty($filters[$key])) {
                $query->where($key, $filters[$key]);
            }
        }

        if (! empty($filters['startDate'])) {
            $query->whereDate('recordedAt', '>=', $filters['startDate']);
        }

        if (! empty($filters['endDate'])) {
            $query->whereDate('recordedAt', '<=', $filters['endDate']);
        }

        $aggregates = (clone $query)->selectRaw('
            COALESCE(SUM(CASE WHEN status = ? THEN "failedQty" ELSE 0 END), 0) AS pending_qty,
            COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) AS pending_lines,
            COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) AS return_drafts,
            COALESCE(SUM(CASE WHEN status IN (?, ?, ?) THEN 1 ELSE 0 END), 0) AS in_transit,
            COALESCE(SUM(CASE WHEN status = ? THEN 1 ELSE 0 END), 0) AS resolved
        ', [
            QcFailedItem::STATUS_PENDING,
            QcFailedItem::STATUS_PENDING,
            QcFailedItem::STATUS_RETURN_DRAFT,
            QcFailedItem::STATUS_RETURN_IN_PROGRESS,
            QcFailedItem::STATUS_RETURNED,
            QcFailedItem::STATUS_REPLACEMENT_PENDING,
            QcFailedItem::STATUS_RESOLVED,
        ])->first();

        return [
            'pendingQty' => (float) ($aggregates->pending_qty ?? 0),
            'pendingLines' => (int) ($aggregates->pending_lines ?? 0),
            'returnDrafts' => (int) ($aggregates->return_drafts ?? 0),
            'inTransit' => (int) ($aggregates->in_transit ?? 0),
            'resolved' => (int) ($aggregates->resolved ?? 0),
        ];
    }

    public function returnToVendor(QcFailedItem $item, array $payload): VendorReturn
    {
        if ($item->status !== QcFailedItem::STATUS_PENDING) {
            throw ValidationException::withMessages([
                'status' => ['Only pending QC failed items can be returned to the vendor.'],
            ]);
        }

        if ($item->remainingQty <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['No remaining failed quantity is available to return.'],
            ]);
        }

        $destination = $this->returnDestinationService->resolveLineDestination(
            // (int) $item->companyId,
            (int) $item->sectorId,
            [
                'returnDestination' => $payload['replacementReceiveDestination']
                    ?? $payload['returnDestination']
                    ?? StockReturnDestinationService::DESTINATION_SOURCE_STORE,
                'mainSectorId' => $payload['replacementMainSectorId'] ?? $payload['mainSectorId'] ?? null,
            ],
        );

        return DB::transaction(function () use ($item, $destination, $payload) {
            $vendorReturn = $this->vendorReturnService->createFromQcFailedItem($item, $destination, $payload);

            $item->update([
                'status' => QcFailedItem::STATUS_RETURN_DRAFT,
                'vendorReturnId' => $vendorReturn->id,
                'updatedBy' => auth()->id(),
            ]);

            return $vendorReturn->fresh([
                'items.product',
                'vendor',
                'sector',
                'company',
                'qcInspection',
            ]);
        });
    }

    public function syncStatusFromVendorReturn(VendorReturn $vendorReturn): void
    {
        $items = QcFailedItem::query()
            ->where('vendorReturnId', $vendorReturn->id)
            ->get();

        if ($items->isEmpty()) {
            return;
        }

        $status = match ($vendorReturn->status) {
            'draft' => QcFailedItem::STATUS_RETURN_DRAFT,
            'pending_approval', 'approved', 'pending_pickup' => QcFailedItem::STATUS_RETURN_IN_PROGRESS,
            'shipped', 'received_by_vendor' => QcFailedItem::STATUS_RETURNED,
            'replacement_received' => QcFailedItem::STATUS_REPLACEMENT_PENDING,
            'closed' => QcFailedItem::STATUS_RESOLVED,
            'cancelled' => QcFailedItem::STATUS_PENDING,
            default => null,
        };

        if ($status === null) {
            return;
        }

        foreach ($items as $item) {
            $updates = ['status' => $status, 'updatedBy' => auth()->id()];

            if (in_array($status, [
                QcFailedItem::STATUS_RETURNED,
                QcFailedItem::STATUS_REPLACEMENT_PENDING,
                QcFailedItem::STATUS_RESOLVED,
            ], true)) {
                $updates['returnedQty'] = $item->failedQty;
            }

            if ($status === QcFailedItem::STATUS_PENDING) {
                $updates['returnedQty'] = 0;
                $updates['vendorReturnId'] = null;
            }

            $item->update($updates);
        }
    }

    public function backfillExistingChunks(): int
    {
        $count = 0;

        QcChunkLog::query()
            ->where('failedQtyDelta', '>', 0)
            ->whereDoesntHave('failedItem')
            ->orderBy('id')
            ->chunkById(100, function ($logs) use (&$count) {
                foreach ($logs as $log) {
                    if ($this->materializeFromChunk($log)) {
                        $count++;
                    }
                }
            });

        return $count;
    }

    private function isUniqueViolation(QueryException $exception): bool
    {
        $sqlState = (string) ($exception->errorInfo[0] ?? $exception->getCode());

        return in_array($sqlState, ['23505', '23000'], true)
            || str_contains(strtolower($exception->getMessage()), 'unique');
    }
}
