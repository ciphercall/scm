<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

/**
 * Manual / legacy serial assignment to already-created SCM documents.
 *
 * DESIGN:
 * - referenceId = MAIN document/header id only.
 * - itemId is used only to identify the selected product/quantity.
 * - itemId is NOT stored in inventory_serials_transactions.
 * - existing serials are never reused: a versioned variant
 *   (SN-1 -> SN-1_v2, ...) is created so serials stay
 *   globally unique per company.
 * - missing serials are created in inventory_serials.
 */
class InventorySerialSourceService
{
    public const SOURCES = [
       'receive' => [
            'label'            => 'Receive',
            'table'            => 'stock_receives',
            'numberColumn'     => 'invoiceNo',
            'dateColumn'       => 'invoiceDate',
            'sectorColumn'     => 'receiveStore',   // destination sector
            'vendorColumn'     => null,

            'itemTable'        => 'stock_receive_details',
            'itemForeignKey'   => 'receiveId',
            'productColumn'    => 'productId',
            'qtyColumn'        => 'receivedQty',

            'referenceType'    => InventorySerialTransaction::REFERENCE_STOCK_RECEIVE,   
            'transactionType'  => InventorySerialTransaction::TYPE_TRANSFER_RECEIVE,
            'status'           => InventorySerial::STATUS_IN_RECEIVE,
        ],

        'issue' => [
            'label'            => 'Issue',
            'table'            => 'material_issues',
            'numberColumn'     => 'issueNo',
            'dateColumn'       => 'issueDate',
            'sectorColumn'     => 'sectorId',

            'itemTable'        => 'material_issue_items',
            'itemForeignKey'   => 'issueId',
            'productColumn'    => 'productId',
            // issuedQty is preferred for old completed issues.
            'qtyColumn'        => 'issuedQty',
            'fallbackQtyColumn'=> 'approvedQty',
            'fallbackQty2Column'=> 'requestedQty',

            'referenceType'    => InventorySerialTransaction::REFERENCE_MATERIAL_ISSUE,
            'transactionType'  => InventorySerialTransaction::TYPE_ISSUE,
            'status'           => InventorySerial::STATUS_ISSUED,
        ],

        'transfer' => [
            'label'            => 'Transfer',
            'table'            => 'stock_transfers',
            'numberColumn'     => 'transferNo',
            'dateColumn'       => 'transferDate',
            'sectorColumn'     => 'toSectorId',

            'itemTable'        => 'stock_transfer_items',
            'itemForeignKey'   => 'transferId',
            'productColumn'    => 'productId',
            'qtyColumn'        => 'dispatchedQty',
            'fallbackQtyColumn'=> 'requestedQty',

            'referenceType'    => InventorySerialTransaction::REFERENCE_STOCK_TRANSFER,
            'transactionType'  => InventorySerialTransaction::TYPE_TRANSFER_OUT,
            'status'           => InventorySerial::STATUS_IN_TRANSFER,
        ],

        'return' => [
            'label'            => 'Return',
            'table'            => 'material_returns',
            'numberColumn'     => 'returnNo',
            'dateColumn'       => 'returnDate',
            'sectorColumn'     => 'sectorId',

            'itemTable'        => 'material_return_items',
            'itemForeignKey'   => 'returnId',
            'productColumn'    => 'productId',
            'qtyColumn'        => 'returnedQty',

            'referenceType'    => InventorySerialTransaction::REFERENCE_MATERIAL_RETURN,
            'transactionType'  => InventorySerialTransaction::TYPE_RETURN,
            'status'           => InventorySerial::STATUS_RETURNED,
        ],
    ];

    public function __construct(
        private InventorySerialService $serials,
        private InventorySerialTransactionService $transactions,
        private SerialVersionResolver $versionResolver
    ) {
    }

    public function config(string $source): array
    {
        return self::SOURCES[$source]
            ?? throw ValidationException::withMessages([
                'source' => 'Unknown document type.',
            ]);
    }

    public function documents(
        string $source,
        ?string $search = null,
        ?array $sectorIds = null,
        ?string $issueType = null,
        int $limit = 30
    ): array {
        $c = $this->config($source);

        $this->assertConfiguredTable($c['table']);
        $this->assertConfiguredTable($c['itemTable']);

        $hasIssueType = Schema::hasColumn($c['table'], 'issueType');

        $q = DB::table($c['table'])
            ->orderByDesc('id')
            ->limit($limit);

        if (Schema::hasColumn($c['table'], 'deleted_at')) {
            $q->whereNull('deleted_at');
        }

        if (
            $sectorIds !== null &&
            !empty($c['sectorColumn']) &&
            Schema::hasColumn($c['table'], $c['sectorColumn'])
        ) {
            $q->whereIn($c['sectorColumn'], $sectorIds);
        }

        if (
            $search !== null &&
            trim($search) !== '' &&
            Schema::hasColumn($c['table'], $c['numberColumn'])
        ) {
            $q->where(
                $c['numberColumn'],
                'ilike',
                '%' . trim($search) . '%'
            );
        }

        // Issue type filter: only tables with an issueType column
        // (material_issues) can narrow by it.
        if ($issueType !== null && trim($issueType) !== '' && $hasIssueType) {
            $q->where('issueType', trim($issueType));
        }

        return $q->get()->map(function ($row) use ($c, $hasIssueType) {
            return [
                'id' => (int) $row->id,

                'number' => (string) (
                    $row->{$c['numberColumn']}
                    ?? "#{$row->id}"
                ),

                'sectorId' => !empty($c['sectorColumn'])
                    ? ($row->{$c['sectorColumn']} ?? null)
                    : null,

                'date' => !empty($c['dateColumn'])
                    ? ($row->{$c['dateColumn']} ?? null)
                    : null,

                'status' => $row->status ?? null,

                'issueType' => $hasIssueType
                    ? ($row->issueType ?? null)
                    : null,
            ];
        })->all();
    }

    /**
     * Return document product lines with assigned/remaining serial quantity.
     *
     * IMPORTANT:
     * Because referenceItemId is intentionally NOT stored,
     * assigned qty is calculated by:
     *
     * referenceType + referenceId + productId
     *
     * Same-product duplicate lines inside one document are therefore treated
     * as one product pool.
     */
    public function items(string $source, int $documentId): array
    {
        $c = $this->config($source);

        $doc = DB::table($c['table'])
            ->where('id', $documentId)
            ->first();

        abort_if(!$doc, 404, 'Document not found.');

        $lines = DB::table($c['itemTable'])
            ->where($c['itemForeignKey'], $documentId)
            ->when(
                Schema::hasColumn($c['itemTable'], 'deleted_at'),
                fn ($q) => $q->whereNull('deleted_at')
            )
            ->orderBy('id')
            ->get();

        $productIds = $lines
            ->pluck($c['productColumn'])
            ->filter()
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        $products = DB::table('products')
            ->whereIn('id', $productIds)
            ->get(['id', 'productName', 'hasSerialTracking'])
            ->keyBy('id');

        /*
         * No referenceItemId.
         * Count by MAIN document + product.
         */
        $assignedByProduct = InventorySerialTransaction::query()
            ->join(
                'inventory_serials',
                'inventory_serials.id',
                '=',
                'inventory_serials_transactions.serialId'
            )
            ->where(
                'inventory_serials_transactions.referenceType',
                $c['referenceType']
            )
            ->where(
                'inventory_serials_transactions.referenceId',
                $documentId
            )
            ->where(
                'inventory_serials_transactions.transactionType',
                $c['transactionType']
            )
            ->selectRaw(
                '"inventory_serials"."productId" as "productId",
                 COUNT(DISTINCT "inventory_serials_transactions"."serialId") as total'
            )
            ->groupBy('inventory_serials.productId')
            ->pluck('total', 'productId')
            ->all();

        /*
         * Group same product lines because with MAIN-reference-only tracking
         * there is intentionally no item identity in the transaction table.
         */
        $items = $lines
            ->groupBy(fn ($line) => (int) $line->{$c['productColumn']})
            ->map(function ($sameProductLines, $productId) use (
                $c,
                $products,
                $assignedByProduct
            ) {
                $productId = (int) $productId;
                $product = $products[$productId] ?? null;

                $quantity = (int) floor(
                    $sameProductLines->sum(
                        fn ($line) => $this->resolveLineQty($line, $c)
                    )
                );

                $assigned = (int) ($assignedByProduct[$productId] ?? 0);

                return [
                    // UI still needs one id to know which product pool was selected.
                    // It is NOT stored in the transaction table.
                    'id' => (int) $sameProductLines->first()->id,

                    'productId' => $productId,

                    'product_name' =>
                        $product->productName
                        ?? "Product #{$productId}",

                    'hasSerialTracking' =>
                        (bool) ($product->hasSerialTracking ?? false),

                    'quantity' => $quantity,
                    'assigned' => $assigned,
                    'remaining' => max(0, $quantity - $assigned),
                ];
            })
            ->filter(fn ($row) => $row['hasSerialTracking'])
            ->values()
            ->all();

        return [
            'document' => [
                'id' => (int) $doc->id,

                'number' => (string) (
                    $doc->{$c['numberColumn']}
                    ?? "#{$doc->id}"
                ),

                'sectorId' => !empty($c['sectorColumn'])
                    ? ($doc->{$c['sectorColumn']} ?? null)
                    : null,
            ],

            'defaults' => [
                'sectorId' => !empty($c['sectorColumn'])
                    ? ($doc->{$c['sectorColumn']} ?? null)
                    : null,

                'vendorId' => !empty($c['vendorColumn'])
                    ? ($doc->{$c['vendorColumn']} ?? null)
                    : null,

                'status' => $c['status'],
            ],

            'items' => $items,
        ];
    }

    /**
     * Legacy/manual serial assignment.
     *
     * Existing serial (same product, another product or soft-deleted):
     *     the existing row is NEVER reused or linked — a versioned
     *     variant (SN-1 -> SN-1_v2, ...) is created instead and the
     *     mapping is reported under the "resolutions" key of the
     *     return value; a new transaction row is attached to the
     *     variant.
     *
     * Missing serial:
     *     inventory_serials row is created
     *     new transaction row is attached
     */
    public function assign(
        string $source,
        int $documentId,
        int $itemId,
        array $serialNos,
        ?string $batchId,
        $user = null
    ): array {
        $serialNos = array_values(array_filter(
            array_map(
                fn ($serial) => trim((string) $serial),
                $serialNos
            ),
            fn ($serial) => $serial !== ''
        ));

        return DB::transaction(function () use (
            $source,
            $documentId,
            $itemId,
            $serialNos,
            $batchId,
            $user
        ) {
            $c = $this->config($source);

            $doc = DB::table($c['table'])
                ->where('id', $documentId)
                ->lockForUpdate()
                ->first();

            abort_if(!$doc, 404, 'Document not found.');

            $context = $this->items($source, $documentId);

            /*
             * Since same-product lines are grouped, itemId identifies the
             * selected product pool only. It never enters transaction table.
             */
            $selected = collect($context['items'])
                ->firstWhere('id', $itemId);

            if (!$selected) {
                throw ValidationException::withMessages([
                    'itemId' =>
                        'Selected product is not available for serial assignment.',
                ]);
            }

            if (count($serialNos) > (int) $selected['remaining']) {
                throw ValidationException::withMessages([
                    'serial_numbers' =>
                        "Only {$selected['remaining']} serial number(s) can still be assigned for this product.",
                ]);
            }

            $this->validateSubmittedDuplicates($serialNos);

            $companyId = $this->serials->resolveCompanyId(
                null,
                (int) $selected['productId'],
                $user
            );

            if (!$companyId) {
                throw ValidationException::withMessages([
                    'serial_numbers' =>
                        'Could not resolve company for this product.',
                ]);
            }

            $defaults = $context['defaults'];

            $transactionDate = $this->resolveTransactionDate(
                $doc,
                $c
            );

            $result = [];

            $resolutions = [];

            foreach ($serialNos as $serialNo) {
                /*
                 * PostgreSQL-safe case-insensitive lookup.
                 */
                $serial = InventorySerial::withTrashed()
                    ->where('companyId', $companyId)
                    ->whereRaw(
                        'LOWER("serial_no") = LOWER(?)',
                        [$serialNo]
                    )
                    ->lockForUpdate()
                    ->first();

                /*
                 * Same serial + same event + same MAIN document is not allowed twice.
                 * The guard inspects the FOUND row before any versioning, so a
                 * serial that is already attached to this document is still
                 * rejected instead of being versioned.
                 */
                if ($serial) {
                    $alreadyAttached = InventorySerialTransaction::query()
                        ->where('serialId', $serial->id)
                        ->where(
                            'transactionType',
                            $c['transactionType']
                        )
                        ->where(
                            'referenceType',
                            $c['referenceType']
                        )
                        ->where(
                            'referenceId',
                            $documentId
                        )
                        ->exists();

                    if ($alreadyAttached) {
                        throw ValidationException::withMessages([
                            'serial_numbers' =>
                                "Serial {$serialNo} is already assigned to this {$c['label']}.",
                        ]);
                    }
                }

                /*
                 * The serial already exists in this company — soft-deleted,
                 * owned by another product, or owned by this product. The
                 * existing row is NEVER reused or linked: a versioned
                 * variant (SN-1 -> SN-1_v2, ...) is created so serials
                 * stay globally unique per company.
                 *
                 * The full submitted list is reserved so case-variant
                 * duplicates inside one batch don't collide.
                 */
                $resolution = null;

                if ($serial) {
                    $resolution = $this->versionResolver->resolve(
                        (string) $companyId,
                        $serialNo,
                        $serialNos
                    );

                    $serial = null;
                }

                $isNew = !$serial;

                if (!$serial) {
                    $serial = InventorySerial::create([
                        'companyId' => $companyId,
                        'productId' => (int) $selected['productId'],
                        'sectorId' => $defaults['sectorId'] ?? null,
                        'vendorId' => $defaults['vendorId'] ?? null,
                        'batchId' => $batchId ?: null,
                        'serial_no' => $resolution['assigned'] ?? $serialNo,
                        'isSoftGen' => false,
                        'status' => $defaults['status'],
                        'created_by' => $user?->id,
                        'updated_by' => $user?->id,
                    ]);
                }

                if ($resolution !== null) {
                    $resolutions[] = [
                        'submitted' => $resolution['submitted'],
                        'assigned' => $resolution['assigned'],
                    ];
                }

                /*
                 * IMPORTANT:
                 * referenceId = MAIN/header id.
                 * NO referenceItemId.
                 */
                $this->transactions->record(
                    $serial,
                    $c['transactionType'],
                    $c['referenceType'],
                    $documentId,
                    [
                        'transactionDate' => $transactionDate,

                        'fromSectorId' =>
                            $source === 'transfer'
                                ? ($doc->fromSectorId ?? null)
                                : null,

                        'toSectorId' =>
                            $source === 'transfer'
                                ? ($doc->toSectorId ?? null)
                                : ($defaults['sectorId'] ?? null),

                        'status' => 'completed',

                        'remarks' =>
                            "Serial manually assigned to {$c['label']} "
                            . ($doc->{$c['numberColumn']}
                                ?? "#{$documentId}"),
                    ],
                    $user?->id
                );

                /*
                 * Every assignment lands on a fresh inventory_serials row
                 * (the submitted serial or its versioned variant), so its
                 * current state can be initialized from this source.
                 */
                if ($isNew) {
                    $serial->status = $defaults['status'];

                    if (!empty($defaults['sectorId'])) {
                        $serial->sectorId = $defaults['sectorId'];
                    }

                    $serial->updated_by = $user?->id;
                    $serial->save();
                }

                $result[] = $serial->fresh();
            }

            $collection = collect($result);

            if (method_exists($this->serials, 'attachNames')) {
                $this->serials->attachNames($collection);
            }

            /*
             * Flat "resolutions" key reports every submitted serial that
             * was renamed to a versioned variant (SN-1 -> SN-1_v2).
             */
            return array_merge(
                $collection->all(),
                ['resolutions' => $resolutions]
            );
        });
    }

    private function resolveLineQty(object $line, array $c): float
    {
        foreach ([
            $c['qtyColumn'] ?? null,
            $c['fallbackQtyColumn'] ?? null,
            $c['fallbackQty2Column'] ?? null,
        ] as $column) {
            if (!$column) {
                continue;
            }

            $value = (float) ($line->{$column} ?? 0);

            if ($value > 0) {
                return $value;
            }
        }

        return 0;
    }

    private function validateSubmittedDuplicates(array $serialNos): void
    {
        $seen = [];
        $duplicates = [];

        foreach ($serialNos as $serialNo) {
            $key = mb_strtolower($serialNo);

            if (isset($seen[$key])) {
                $duplicates[] = $serialNo;
            }

            $seen[$key] = true;
        }

        if ($duplicates) {
            throw ValidationException::withMessages([
                'serial_numbers' =>
                    'Serial listed more than once: '
                    . implode(', ', array_unique($duplicates)),
            ]);
        }
    }

    private function resolveTransactionDate(
        object $doc,
        array $c
    ): mixed {
        if (
            !empty($c['dateColumn']) &&
            !empty($doc->{$c['dateColumn']})
        ) {
            return $doc->{$c['dateColumn']};
        }

        return $doc->created_at ?? now();
    }

    private function assertConfiguredTable(string $table): void
    {
        if (!Schema::hasTable($table)) {
            throw ValidationException::withMessages([
                'source' =>
                    "Configured source table '{$table}' does not exist.",
            ]);
        }
    }
}
