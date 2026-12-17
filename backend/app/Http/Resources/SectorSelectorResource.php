<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SectorSelectorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'sectorCode' => $this->sectorCode,
            'name' => $this->name,
            'label' => $this->name ?: $this->salesPointName,

            'companyId' => $this->companyId,

            'company' => [
                'id' => $this->company?->id,
                'nameEn' => $this->company?->nameEn,
                'name' => $this->company?->name,
            ],

            'salesPointName' => $this->salesPointName,
            'isSalesPoint' => $this->isSalesPoint,
            'sectorType' => $this->sectorType,
            'storeType' => $this->storeType,
            'status' => $this->status,
            'isMainInventory' => (bool) $this->isMainInventory,
            'inchargeAddress' => $this->inchargeAddress,
        ];
    }
}