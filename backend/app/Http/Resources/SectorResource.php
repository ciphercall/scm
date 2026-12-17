<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Resources\Json\JsonResource;

class SectorResource extends JsonResource
{
    use ExposesUserAttribution;

    public function toArray($request)
    {
        return [
            'id' => $this->id,
            'sectorCode' => $this->sectorCode,
            'company' => $this->company ? [
                'id' => $this->company->id ?? null,
                'nameEn' => $this->company->nameEn ?? null,
            ] : null,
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
            'description' => $this->description,
            'status' => $this->status,
            'source' => $this->source,
            ...$this->attributionPayload(),
        ];
    }
}
