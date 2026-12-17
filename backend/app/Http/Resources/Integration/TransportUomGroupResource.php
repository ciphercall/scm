<?php

namespace App\Http\Resources\Integration;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransportUomGroupResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'code' => $this->code,
            'referenceUnitId' => $this->referenceUnitId,
            'companyId' => $this->companyId,
            'status' => $this->status,
            'groupUnits' => TransportUomGroupUnitResource::collection(
                $this->whenLoaded('groupUnits')
            ),
        ];
    }
}
