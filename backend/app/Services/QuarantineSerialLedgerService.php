<?php

namespace App\Services;

use App\Models\InventorySerial;
use App\Models\InventorySerialTransaction;
use App\Models\QuarantineEntry;
use App\Models\QuarantineItem;
use App\Models\Vehicle;
use Illuminate\Validation\ValidationException;

/**
 * Keeps the Inventory Serial ledger in step with quarantine stock movements:
 *   stock -> quarantine : status 'quarantine' + 'quarantine_in'  transaction
 *   quarantine -> stock : previous state restored + 'quarantine_out' transaction
 *
 * Missing inventory_serials records are rejected; an existing master serial is updated, not duplicated.
 */
class QuarantineSerialLedgerService
{
    public function __construct(private InventorySerialTransactionService $ledger)
    {
    }

    /** Move every serial named on the entry's lines into quarantine. */
    public function moveIn(QuarantineEntry $entry, ?int $userId = null): void
    {
        foreach ($entry->items as $item) {
            foreach ($this->serialsOf($entry, $item) as $serial) {
                if ($serial->status === InventorySerial::STATUS_QUARANTINE) {
                    $alreadyHere = InventorySerialTransaction::query()
                        ->where('serialId', $serial->id)
                        ->where('transactionType', InventorySerialTransaction::TYPE_QUARANTINE_IN)
                        ->where('referenceType', InventorySerialTransaction::REFERENCE_QUARANTINE)
                        ->where('referenceId', $entry->id)
                        ->exists();

                    if (!$alreadyHere) {
                        throw ValidationException::withMessages([
                            'serialNo' => ["Serial {$serial->serial_no} is already quarantined under another entry."],
                        ]);
                    }
                    continue; // same entry was already processed
                }

                if (in_array($serial->status, [InventorySerial::STATUS_SCRAPPED, InventorySerial::STATUS_LOST], true)) {
                    throw ValidationException::withMessages([
                        'serialNo' => ["Inactive serial {$serial->serial_no} cannot enter quarantine."],
                    ]);
                }

                // A vehicle's serial holderId is ALWAYS its externalTransportId.
                // Quarantine changes the status, not vehicle ownership/custody.
                // The quarantine document records the separate recheck location.
                if (in_array($entry->source, ['vehicle', 'transport_vehicle'], true)) {
                    $vehicle = Vehicle::query()
                        ->whereKey((int) $entry->sourceId)
                        ->where('companyId', (int) $entry->companyId)
                        ->first();

                    if (!$vehicle || !$vehicle->externalTransportId) {
                        throw ValidationException::withMessages([
                            'sourceId' => ["Quarantine {$entry->entryNo} has no resolvable external vehicle ID."],
                        ]);
                    }

                    if ($serial->holderType !== 'vehicle' ||
                        (int) $serial->holderId !== (int) $vehicle->externalTransportId) {
                        throw ValidationException::withMessages([
                            'serialNo' => ["Serial {$serial->serial_no} is not assigned to {$vehicle->vehicleNo} (external vehicle ID {$vehicle->externalTransportId}); its saved holder is {$serial->holderType} #{$serial->holderId}."],
                        ]);
                    }
                }

                $this->ledger->apply(
                    $serial,
                    [
                        'status' => InventorySerial::STATUS_QUARANTINE,
                        'sectorId' => $entry->sectorId,
                        // Keep holderType/holderId/custodyAssignmentId unchanged.
                    ],
                    InventorySerialTransaction::TYPE_QUARANTINE_IN,
                    InventorySerialTransaction::REFERENCE_QUARANTINE,
                    (int) $entry->id,
                    [
                        'fromHolderType' => $serial->holderType,
                        'fromHolderId' => $serial->holderId,
                        'toHolderType' => $serial->holderType,
                        'toHolderId' => $serial->holderId,
                        'remarks' => "Moved to quarantine {$entry->entryNo}",
                    ],
                    $userId
                );
            }
        }
    }

    /**
     * Take serials of one line out of quarantine.
     *
     * @param int|null $limit          release at most this many (partial return); null = all
     * @param int|null $returnSectorId land them here; null = restore the pre-quarantine place/holder
     */
    public function release(
        QuarantineEntry $entry,
        QuarantineItem $item,
        ?int $limit = null,
        ?int $returnSectorId = null,
        ?int $userId = null,
        string $remarks = 'Released from quarantine'
    ): void {
        $released = 0;

        foreach ($this->serialsOf($entry, $item) as $serial) {
            if ($limit !== null && $released >= $limit) {
                break;
            }
            if ($serial->status !== InventorySerial::STATUS_QUARANTINE) {
                continue;
            }

            $origin = InventorySerialTransaction::query()
                ->where('serialId', $serial->id)
                ->where('transactionType', InventorySerialTransaction::TYPE_QUARANTINE_IN)
                ->where('referenceType', InventorySerialTransaction::REFERENCE_QUARANTINE)
                ->where('referenceId', $entry->id)
                ->orderByDesc('id')
                ->first();

            if (!$origin) {
                throw ValidationException::withMessages([
                    'serialNo' => ["Serial {$serial->serial_no} has no quarantine-in history for {$entry->entryNo}."],
                ]);
            }

            $restoreHolder = $returnSectorId === null && $origin->fromHolderType && $origin->fromHolderType !== 'sector';

            $this->ledger->apply(
                $serial,
                [
                    'status' => $restoreHolder ? InventorySerial::STATUS_ISSUED : InventorySerial::STATUS_IN_STOCK,
                    'sectorId' => $returnSectorId ?? $origin?->fromSectorId ?? $entry->sectorId,
                    'holderType' => $restoreHolder ? $origin->fromHolderType : null,
                    'holderId' => $restoreHolder ? $origin->fromHolderId : null,
                ],
                InventorySerialTransaction::TYPE_QUARANTINE_OUT,
                InventorySerialTransaction::REFERENCE_QUARANTINE,
                (int) $entry->id,
                [
                    'toHolderType' => $restoreHolder ? $origin->fromHolderType : null,
                    'toHolderId' => $restoreHolder ? $origin->fromHolderId : null,
                    'remarks' => "{$remarks} ({$entry->entryNo})",
                ],
                $userId
            );

            $released++;
        }
    }

    /** @return \Illuminate\Support\Collection<int, InventorySerial> */
    private function serialsOf(QuarantineEntry $entry, QuarantineItem $item)
    {
        $names = array_values((array) app(ProductSerialService::class)->parseSerials((string) $item->serialNo));

        return collect($names)->map(function ($name) use ($entry, $item) {
            $serial = InventorySerial::query()
                ->where('companyId', $entry->companyId)
                ->where('productId', $item->productId)
                ->whereRaw('LOWER("serial_no") = LOWER(?)', [trim($name)])
                ->lockForUpdate()
                ->first();

            if (!$serial) {
                throw ValidationException::withMessages([
                    'serialNo' => ["Serial {$name} was not found for this company/product."],
                ]);
            }
            return $serial;
        })->unique('id')->values();
    }
}
