<?php

namespace App\Services;

use App\Models\GoodsReceiveNote;
use App\Models\ProductionOutput;
use App\Models\StockReceive;
use App\Models\StockTransfer;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class PublicLabourBillAccountService
{
    private const PRODUCTION_STATUSES = [
        'posted',
        'cancelled',
    ];

    private const GRN_STATUSES = [
        'completed',
        'cancelled',
    ];

    private const TRANSFER_STATUSES = [
        'in_transit',
        'partially_received',
        'received',
        'completed',
        'cancelled',
    ];

    private const RECEIVE_STATUSES = [
        'received',
        'cancelled',
    ];

    /**
     * Post labour information together with the FULL source SCM document
     * (including the known nested relations/details for that document type)
     * to the Accounts/Sales application.
     *
     * The caller only needs to provide transactionType + transactionId and
     * the labour-specific fields. Source-document data is always reloaded
     * from SCM so the receiving Accounts app gets the authoritative snapshot.
     */
    public function post(array $data): array
    {
        if (!config('services.sales.enabled', true)) {
            Log::warning('Labour bill skipped: integration disabled (SALES_ENABLED=false).');

            return [
                'posted' => false,
                'skipped' => true,
                'message' => 'Sales/Accounts integration is disabled.',
            ];
        }

        $transactionType = $this->normalizeTransactionType(
            (string) ($data['transactionType'] ?? '')
        );

        $transactionId = trim((string) ($data['transactionId'] ?? ''));

        if ($transactionId === '') {
            throw ValidationException::withMessages([
                'transactionId' => ['A valid transactionId is required.'],
            ]);
        }

        $document = $this->resolveDocumentWithDetails(
            $transactionType,
            $transactionId
        );

        $status = strtolower(trim((string) $document->status));
        $allowedStatuses = $this->allowedStatuses($transactionType);

        if (!in_array($status, $allowedStatuses, true)) {
            Log::warning('Labour bill skipped: document status not allowed', [
                'transactionType' => $transactionType,
                'transactionId' => $transactionId,
                'status' => $status,
                'allowedStatuses' => $allowedStatuses,
            ]);

            return [
                'posted' => false,
                'skipped' => true,
                'message' => "Labour bill was not posted because {$transactionType} #{$transactionId} is in status '{$status}'.",
                'transactionType' => $transactionType,
                'transactionId' => $transactionId,
                'status' => $status,
                'allowedStatuses' => $allowedStatuses,
            ];
        }

        // Fall back to the labour stored on the source document when the
        // caller does not pass one (Production: labourId, GRN: unloadById).
        $documentLabourId = $this->labourIdFor($transactionType, $document) ?: null;

        $documentDepotId = match ($transactionType) {
            'Production', 'GRN' => $document->sectorId ?? null,
            'Transfer' => $document->fromSectorId ?? null,
            'Receive' => $document->receiveStore ?? null,
        };

        $documentQty = match ($transactionType) {
            'Production' => $document->goodQty ?? null,
            'Transfer' => $document->totalQty ?? null,
            default => null,
        };

        $labourId = (int) ($data['labourId'] ?? $documentLabourId ?? 0);
        $depotId = (int) ($data['depotId'] ?? $documentDepotId ?? 0);
        $workType = trim((string) ($data['workType'] ?? ''));
        $qty = round((float) ($data['qty'] ?? $documentQty ?? 0), 4);

        if ($labourId <= 0) {
            throw ValidationException::withMessages([
                'labourId' => ['A valid labourId is required.'],
            ]);
        }

        if ($depotId <= 0) {
            throw ValidationException::withMessages([
                'depotId' => ['A valid depotId is required.'],
            ]);
        }

        if ($workType === '') {
            throw ValidationException::withMessages([
                'workType' => ['The workType field is required.'],
            ]);
        }

        if ($qty <= 0) {
            throw ValidationException::withMessages([
                'qty' => ['Labour quantity must be greater than zero.'],
            ]);
        }

        $sourceDocument = $document->toArray();

        $documentNo = $this->resolveDocumentNo($transactionType, $document);

        $accountsTransactionType = $this->resolveAccountsTransactionType($transactionType);

        // Match status with the Accounts app's existing labour workflow.
        // Accounts only accepts pending/approved/declined — a cancelled SCM
        // document maps to "declined" there.
        $accountsStatus = $status === 'cancelled' ? 'declined' : 'approved';

        $note = $this->buildLabourNote(
            transactionType: $transactionType,
            document: $document,
            labourId: $labourId,
            depotId: $depotId,
            workType: $workType,
            qty: $qty
        );

        $unitId = (int) (
            $data['unitId']
            ?? $document->uomId
            ?? 1
        );

        // Internal auto-posts pass SCM IDs; translate them to Accounts IDs.
        // Manual/HTTP posts already send Accounts IDs and skip this.
        if (($data['mapFromScmIds'] ?? false) === true) {
            $mapped = $this->mapScmIdsToAccounts($labourId, $depotId, $unitId);

            if ($mapped === null) {
                return [
                    'posted' => false,
                    'skipped' => true,
                    'message' => 'Labour bill not posted: no SCM-to-Accounts ID mapping (see config/labour_accounts.php).',
                    'transactionType' => $transactionType,
                    'transactionId' => $transactionId,
                ];
            }

            [$labourId, $depotId, $unitId] = $mapped;
        }

        $labourName = trim((string) (
            $data['labourName']
            ?? ($transactionType === 'GRN' ? $document->unloadBy : null)
            ?? ''
        ));

        $depotName = trim((string) (
            $data['depotName']
            ?? data_get($document, 'sector.name')
            ?? data_get($document, 'destinationSector.name')
            ?? data_get($document, 'fromSector.name')
            ?? data_get($document, 'transfer.toSector.name')
            ?? ''
        ));

        $unitName = trim((string) (
            $data['unitName']
            ?? data_get($document, 'unit.name')
            ?? $document->uom
            ?? 'kg'
        ));

        // Bill amount: use the value from the request if sent, otherwise the
        // total labour amount for the document. GRN stores the unload bill and
        // Transfer/Receive store the labour bill (both already totals);
        // Production stores a per-unit labour rate, so its total is rate × qty.
        $documentLabourTotal = $this->labourAmountFor($transactionType, $document);

        $bAmount = array_key_exists('bAmount', $data) && $data['bAmount'] !== null
            ? round((float) $data['bAmount'], 2)
            : round($documentLabourTotal, 2);

        if ($bAmount <= 0) {
            throw ValidationException::withMessages([
                'bAmount' => ['Labour bill amount is zero. Check labourCost on the source document or pass bAmount.'],
            ]);
        }

        $payload = [
            // Shape required by the Accounts API
            'labInfo' => ['id' => $labourId, 'name' => $labourName],
            'depot' => ['id' => $depotId, 'name' => $depotName],
            'unit' => ['id' => $unitId, 'name' => $unitName],
            'bAmount' => $bAmount,

            // Flat fields kept for compatibility
            'labourId' => $labourId,
            'labourName' => $labourName,

            'depotId' => $depotId,
            'depotName' => $depotName,

            'unitId' => $unitId,
            'unitName' => $unitName,

            'transactionId' => (string) ($documentNo ?: $transactionId),
            'transactionType' => $accountsTransactionType,

            'workType' => $workType,

            'tDate' => $data['tDate']
                ?? $this->resolveTransactionDate($transactionType, $document),

            'qty' => $qty,
            'status' => $accountsStatus,

            'crBy' => $data['crBy'] ?? null,
            'appBy' => $data['appBy'] ?? null,

            'note' => $note,

            'source' => [
                'system' => 'SCM',
                'transactionType' => $transactionType,
                'transactionId' => $transactionId,
                'status' => $status,
                'documentNo' => $documentNo,
                'document' => $sourceDocument,
            ],
        ];

        // ---- Build URL (must be defined BEFORE it is logged/used) ----
        $baseUrl = rtrim((string) config('services.sales.base_url'), '/');

        if ($baseUrl === '') {
            throw new RuntimeException(
                'Sales/Accounts base URL is not configured. Set SALES_API_BASE_URL.'
            );
        }

        $path = '/' . ltrim(
            (string) config('services.sales.labour_bill_path', '/api/sales/labour-details'),
            '/'
        );

        $url = $baseUrl . $path;

        // Stable retry key for the same labour/source transaction.
        $idempotencyKey = hash('sha256', implode('|', [
            'SCM-LABOUR',
            $transactionType,
            $transactionId,
            $labourId,
            $depotId,
            Str::lower($workType),
        ]));

        $request = Http::acceptJson()
            ->asJson()
            ->timeout((int) config('services.sales.timeout', 20))
            ->withHeaders([
                'X-Idempotency-Key' => $idempotencyKey,
                'X-Source-System' => 'SCM',
            ]);

        if ($token = config('services.sales.token')) {
            $request = $request->withToken($token);
        }

        // Log the outgoing request (without the huge source.document body).
        $payloadForLog = $payload;
        unset($payloadForLog['source']['document']);

        Log::info('Labour bill POST request', [
            'url' => $url,
            'idempotencyKey' => $idempotencyKey,
            'payload' => $payloadForLog,
        ]);

        $response = $request->post($url, $payload);

        Log::info('Labour bill POST response', [
            'url' => $url,
            'status' => $response->status(),
            'body' => $response->body(),
        ]);

        $body = $response->json();

        // Fail on HTTP errors AND on HTTP 200 with {"success": false}.
        $bodyRejected = is_array($body) && (($body['success'] ?? true) === false);

        if (!$response->successful() || $bodyRejected) {
            throw new RuntimeException(
                'Accounts labour bill posting failed. HTTP ' .
                $response->status() . ': ' .
                $response->body()
            );
        }

        return [
            'posted' => true,
            'skipped' => false,
            'message' => 'Labour bill with full source document posted to Accounts successfully.',
            'transactionType' => $transactionType,
            'transactionId' => $transactionId,
            'status' => $status,
            'url' => $url,
            'idempotencyKey' => $idempotencyKey,
            'payload' => $payload,
            'accountsResponse' => $body,
        ];
    }

    private function resolveAccountsTransactionType(string $transactionType): string
    {
        return match ($transactionType) {
            'Production' => 'productionOutput',
            'GRN' => 'grnReceive',
            'Transfer' => 'stockTransfer',
            'Receive' => 'stockReceive',
            default => $transactionType,
        };
    }

    private function buildProductionLabourNote(Model $document): string
    {
        return data_get($document, 'product.productName')
            ?? data_get($document, 'product.name')
            ?? 'Product';
    }

    private function buildItemsNote($items): string
    {
        return collect($items ?? [])
            ->map(function ($item) {
                return data_get($item, 'product.productName')
                    ?? data_get($item, 'product.name')
                    ?? 'Product #' . data_get($item, 'productId');
            })
            ->filter()
            ->unique()
            ->implode(', ');
    }

    private function buildLabourNote(
        string $transactionType,
        Model $document,
        int $labourId,
        int $depotId,
        string $workType,
        float $qty
    ): string {
        $documentNo = $this->resolveDocumentNo($transactionType, $document);
        $qtyText = $this->formatNoteNumber($qty);

        $note = match ($transactionType) {
            'Production' => $this->buildProductionLabourNote($document),
            'GRN' => $this->buildItemsNote($document->items),
            'Transfer' => $this->buildItemsNote($document->items),
            'Receive' => $this->buildItemsNote(data_get($document, 'transfer.items', [])),
            default => '',
        };

        // Fallback so the note is never empty.
        if (trim($note) === '') {
            $note = sprintf(
                'SCM Labour | Ref: %s | Labour ID: %s | Depot ID: %s | Work: %s | Qty: %s',
                $documentNo,
                $labourId,
                $depotId,
                $workType,
                $qtyText
            );
        }

        return $note;
    }

    private function formatNoteNumber(float $value): string
    {
        return rtrim(
            rtrim(number_format($value, 4, '.', ''), '0'),
            '.'
        );
    }

    /**
     * Total labour amount for the document. GRN (unloadBill) and
     * Transfer/Receive (labourBill) already store totals; Production stores a
     * per-unit labour rate in labourCost, so its total is rate × produced qty.
     */
    public function labourAmountFor(string $transactionType, Model $document): float
    {
        return match ($transactionType) {
            'Production' => (float) ($document->labourCost ?? 0) * (float) ($document->goodQty ?? 0),
            'GRN' => (float) ($document->unloadBill ?? 0),
            'Transfer', 'Receive' => (float) ($document->labourBill ?? 0),
            default => 0.0,
        };
    }

    /** SCM labour ID stored on the document, 0 when none. */
    public function labourIdFor(string $transactionType, Model $document): int
    {
        return (int) match ($transactionType) {
            'Production' => $document->labourId ?? 0,
            'GRN' => $document->unloadById ?? 0,
            'Transfer' => $document->loadBy ?? 0,
            'Receive' => $document->labourId ?? 0,
            default => 0,
        };
    }

    /**
     * @return array{0:int,1:int,2:int}|null [labourId, depotId, unitId] in Accounts IDs
     */
    private function mapScmIdsToAccounts(int $labourId, int $depotId, int $unitId): ?array
    {
        $accountsLabourId = config("labour_accounts.labour.{$labourId}");
        $accountsDepotId = config("labour_accounts.depot.{$depotId}");
        $accountsUnitId = config("labour_accounts.unit.{$unitId}")
            ?? config('labour_accounts.default_unit_id', 1);

        if (!$accountsLabourId || !$accountsDepotId) {
            Log::warning('Labour bill skipped: missing SCM-to-Accounts ID mapping', [
                'scmLabourId' => $labourId,
                'scmDepotId' => $depotId,
                'mappedLabourId' => $accountsLabourId,
                'mappedDepotId' => $accountsDepotId,
            ]);

            return null;
        }

        return [(int) $accountsLabourId, (int) $accountsDepotId, (int) $accountsUnitId];
    }

    private function normalizeTransactionType(string $type): string
    {
        return match (strtolower(trim($type))) {
            'production', 'productionoutput', 'production_output' => 'Production',
            'grn', 'goodsreceivenote', 'goods_receive_note' => 'GRN',
            'transfer', 'stocktransfer', 'stock_transfer' => 'Transfer',
            'receive', 'stockreceive', 'stock_receive' => 'Receive',
            default => throw ValidationException::withMessages([
                'transactionType' => [
                    'transactionType must be Production, GRN, Transfer, or Receive.',
                ],
            ]),
        };
    }

    /**
     * Load the complete document plus relations that are already used by the
     * corresponding SCM services. toArray() then includes all model columns
     * and the loaded nested data in the outgoing source.document object.
     */
    private function resolveDocumentWithDetails(
        string $transactionType,
        string $transactionId
    ): Model {
        return match ($transactionType) {
            'Production' => ProductionOutput::query()
                ->with([
                    'product',
                    'sector',
                    'destinationSector',
                    'workOrder.company',
                    'workOrder.items.product',
                    'workOrder.localStocks',
                ])
                ->where('outputNo', $transactionId)
                ->firstOrFail(),

            'GRN' => GoodsReceiveNote::query()
                ->with([
                    'items.product.category',
                    'items.product.subCategory',
                    'items.product.childCategory',
                    'items.product.unit',
                    'items.unit',
                    'items.poItem',
                    'purchaseOrder.items.product',
                    'vendor',
                    'company',
                    'sector',
                    'chunks.items.product',
                ])
                ->where('grnNo', $transactionId)
                ->firstOrFail(),

            'Transfer' => StockTransfer::query()
                ->with([
                    'items.product',
                    'fromSector',
                    'toSector',
                ])
                ->where('transferNo', $transactionId)
                ->firstOrFail(),

            'Receive' => StockReceive::query()
                ->with([
                    'details',
                    'transfer.items.product',
                    'transfer.fromSector',
                    'transfer.toSector',
                ])
                ->where('invoiceNo', $transactionId)
                ->firstOrFail(),
        };
    }

    private function allowedStatuses(string $transactionType): array
    {
        return match ($transactionType) {
            'Production' => self::PRODUCTION_STATUSES,
            'GRN' => self::GRN_STATUSES,
            'Transfer' => self::TRANSFER_STATUSES,
            'Receive' => self::RECEIVE_STATUSES,
        };
    }

    private function resolveTransactionDate(string $transactionType, Model $document): string
    {
        $date = match ($transactionType) {
            'Production' => $document->outputDate ?? $document->created_at,
            'GRN' => $document->grnDate ?? $document->created_at,
            'Transfer' => $document->transferDate ?? $document->dispatchedAt ?? $document->created_at,
            'Receive' => $document->invoiceDate ?? $document->created_at,
        };

        return $date
            ? Carbon::parse($date)->toDateString()
            : now()->toDateString();
    }

    private function resolveDocumentNo(string $transactionType, Model $document): string|int|null
    {
        return match ($transactionType) {
            'Production' => $document->outputNo ?? $document->id,
            'GRN' => $document->grnNo ?? $document->id,
            'Transfer' => $document->transferNo ?? $document->id,
            'Receive' => $document->invoiceNo ?? $document->id,
        };
    }
}