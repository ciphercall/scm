<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Existing serial lifecycle operations. Never creates another inventory_serials row.
 * Call from the ACTUAL committed transfer / scrap / wastage completion workflows,
 * not from an unapproved quarantine draft or decision.
 */
class InventorySerialLifecycleService
{
    public function __construct(
        private InventorySerialTransactionService $transactions
    ) {}

    /**
     * Move one existing serial between holders. Must be called from the same
     * DB transaction that confirms the physical stock / custody movement.
     */
    public function assign(
        int $serialId,
        string $toHolderType,
        int $toHolderId,
        ?int $toSectorId,
        string $referenceType,
        int $referenceId,
        ?int $userId = null
    ): InventorySerial {
        return DB::transaction(function () use (
            $serialId, $toHolderType, $toHolderId, $toSectorId,
            $referenceType, $referenceId, $userId
        ) {
            $serial = InventorySerial::query()->lockForUpdate()->findOrFail($serialId);

            if (in_array($serial->status, [
                InventorySerial::STATUS_SCRAPPED,
                InventorySerial::STATUS_LOST,
                InventorySerial::STATUS_QUARANTINE,
            ], true)) {
                throw ValidationException::withMessages([
                    'serialId' => ['Inactive or quarantined serial cannot be reassigned before proper release.'],
                ]);
            }

            if (!in_array($toHolderType, InventorySerial::HOLDER_TYPES, true) || $toHolderId < 1) {
                throw ValidationException::withMessages(['toHolderType' => ['Invalid destination holder.']]);
            }

            $before = $serial->only(['sectorId', 'stockId', 'holderType', 'holderId', 'status']);
            $changed = (string) ($serial->holderType ?? '') !== $toHolderType
                || (int) ($serial->holderId ?? 0) !== $toHolderId
                || ($toSectorId !== null && (int) $serial->sectorId !== $toSectorId);
            if (!$changed) {
                return $serial; // duplicate request: no duplicate transaction
            }

            $serial->holderType = $toHolderType;
            $serial->holderId = $toHolderId;
            if ($toSectorId !== null) $serial->sectorId = $toSectorId;
            $serial->status = InventorySerial::STATUS_ISSUED;
            $serial->updated_by = $userId;
            $serial->save();

            $this->transactions->record(
                $serial,
                InventorySerialTransaction::TYPE_CUSTODY_ASSIGN,
                $referenceType,
                $referenceId,
                [
                    'fromSectorId' => $before['sectorId'],
                    'toSectorId' => $serial->sectorId,
                    'fromStockId' => $before['stockId'],
                    'toStockId' => $serial->stockId,
                    'fromHolderType' => $before['holderType'],
                    'fromHolderId' => $before['holderId'],
                    'toHolderType' => $toHolderType,
                    'toHolderId' => $toHolderId,
                    'remarks' => 'Serial transferred to new holder',
                ],
                $userId
            );
            return $serial->fresh();
        });
    }

    /**
     * Finalize a serial only after the related scrap or wastage document
     * is COMPLETED. This is NOT called at quarantine decision time.
     */
    public function finalizeDisposal(
        int $serialId,
        string $documentType,
        int $documentId,
        ?int $userId = null
    ): InventorySerial {
        if (!in_array($documentType, ['scrap', 'wastage'], true)) {
            throw ValidationException::withMessages(['documentType' => ['Expected scrap or wastage.']]);
        }

        return DB::transaction(function () use ($serialId, $documentType, $documentId, $userId) {
            $serial = InventorySerial::query()->lockForUpdate()->findOrFail($serialId);
            if ($serial->status === InventorySerial::STATUS_SCRAPPED) {
                return $serial; // already inactive, do not create another event
            }
            if ($serial->status === InventorySerial::STATUS_LOST) {
                throw ValidationException::withMessages(['serialId' => ['Lost serial cannot be disposed.']]);
            }

            $before = $serial->only(['sectorId', 'stockId', 'holderType', 'holderId']);
            $serial->status = InventorySerial::STATUS_SCRAPPED;
            $serial->holderType = null;
            $serial->holderId = null;
            $serial->updated_by = $userId;
            $serial->save();

            $this->transactions->record(
                $serial,
                InventorySerialTransaction::TYPE_DISPOSED,
                $documentType,
                $documentId,
                [
                    'fromSectorId' => $before['sectorId'],
                    'toSectorId' => $serial->sectorId,
                    'fromStockId' => $before['stockId'],
                    'toStockId' => $serial->stockId,
                    'fromHolderType' => $before['holderType'],
                    'fromHolderId' => $before['holderId'],
                    'remarks' => ucfirst($documentType) . ' completed; serial made inactive',
                ],
                $userId
            );
            return $serial->fresh();
        });
    }
}
