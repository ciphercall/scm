<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

/**
 * product_name, sector_name and holder_name are attached by InventorySerialService::attachNames().
 */
class InventorySerialResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'id'        => $this->id,
            'companyId' => $this->companyId,
            'productId' => $this->productId,
            'vendorId'  => $this->vendorId,
            'batchId'   => $this->batchId,
            'sectorId'  => $this->sectorId,
            'stockId'   => $this->stockId,

            'holderType'          => $this->holderType,
            'holderId'            => $this->holderId,
            'custodyAssignmentId' => $this->custodyAssignmentId,

            'product_name' => $this->product_name,
            'sector_name'  => $this->sector_name,
            'holder_name'  => $this->holder_name,

            'serial_no'  => $this->serial_no,
            'barcode_no' => $this->barcode_no,
            'isSoftGen'  => (bool) $this->isSoftGen,

            'purchase_date'     => optional($this->purchase_date)->toDateString(),
            'activation_date'   => optional($this->activation_date)->toDateString(),
            'warranty_months'   => $this->warranty_months,
            'expiry_date'       => optional($this->expiry_date)->toDateString(),
            'is_under_warranty' => $this->is_under_warranty,

            'status' => $this->status,

            'created_by' => $this->created_by,
            'updated_by' => $this->updated_by,
            'created_at' => optional($this->created_at)->toISOString(),
            'updated_at' => optional($this->updated_at)->toISOString(),
        ];
    }
}
