<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

/**
 * from_sector_name, to_sector_name and reference_no are attached by InventorySerialTransactionService::history().
 */
class InventorySerialTransactionResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id'              => $this->id,
            'serialId'        => $this->serialId,
            'productId'       => $this->productId,
            'transactionType' => $this->transactionType,
            'referenceType'   => $this->referenceType,
            'referenceId'     => $this->referenceId,
            'fromSectorId'    => $this->fromSectorId,
            'toSectorId'      => $this->toSectorId,
            'from_sector_name' => $this->from_sector_name,
            'to_sector_name'  => $this->to_sector_name,
            'fromStockId'     => $this->fromStockId,
            'toStockId'       => $this->toStockId,
            'fromHolderType'  => $this->fromHolderType,
            'fromHolderId'    => $this->fromHolderId,
            'toHolderType'    => $this->toHolderType,
            'toHolderId'      => $this->toHolderId,
            'from_holder_name' => $this->from_holder_name,
            'to_holder_name'  => $this->to_holder_name,

            // Attached by InventorySerialTransactionService::attachSerialProductFields()
            'serial_no'    => $this->serial_no,
            'barcode_no'   => $this->barcode_no,
            'product_name' => $this->product_name,
            'reference_no' => $this->reference_no,
            'transactionDate' => optional($this->transactionDate)->toISOString(),
            'status'          => $this->status,
            'remarks'         => $this->remarks,
            'created_by'      => $this->created_by,
            'approved_by'     => $this->approved_by,
            'approved_at'     => optional($this->approved_at)->toISOString(),
        ];
    }
}
