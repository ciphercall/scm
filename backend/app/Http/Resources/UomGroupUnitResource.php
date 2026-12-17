<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UomGroupUnitResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uomGroupId' => $this->uomGroupId,
            'unitId' => $this->unitId,
            'conversionFactorToReference' => (float) $this->conversionFactorToReference,
            'isActive' => (bool) $this->isActive,
            'unit' => $this->whenLoaded('unit', fn () => [
                'id' => $this->unit->id,
                'name' => $this->unit->name,
            ]),
        ];
    }
}
