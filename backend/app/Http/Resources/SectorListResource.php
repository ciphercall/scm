<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SectorListResource extends JsonResource
{
    use ExposesUserAttribution;

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'sectorCode' => $this->sectorCode,
            'companyId' => $this->companyId,
            'company' => $this->whenLoaded('company', fn () => [
                'id' => $this->company?->id,
                'nameEn' => $this->company?->nameEn,
            ]),
            'name' => $this->name,
            'isFarm' => $this->isFarm,
            'isSalesPoint' => $this->isSalesPoint,
            'isMainInventory' => (bool) $this->isMainInventory,
            'salesPointName' => $this->salesPointName,
            'feedDepotCost' => $this->feedDepotCost,
            'chicksDepotCost' => $this->chicksDepotCost,
            'sectorType' => $this->sectorType,
            'inchargeName' => $this->inchargeName,
            'inchargePhone' => $this->inchargePhone,
            'inchargeAddress' => $this->inchargeAddress,
            'storeType' => $this->storeType,
            'status' => $this->status,
            ...$this->attributionPayload(),
        ];
    }
}
