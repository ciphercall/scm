<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FlockResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'flockName' => $this->flockName,
            'flockType' => $this->flockType,
            'breed' => $this->breed,
            'origin' => $this->origin,
            'sector' => [
                'id' => $this->sector->id ?? null,
                'name' => $this->sector->name ?? null,
                'description' => $this->sector->description ?? null,
            ],
            'flockStartDate' => $this->startDate,
            'male' => $this->male,
            'female' => $this->female,
            'priceM' => $this->priceM,
            'priceF' => $this->priceF,
            'chicksType' => $this->chicksType,
            'others' => $this->others,
            'note' => $this->note,
            'crBy' => $this->crBy,
            'appBy' => $this->appBy,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
        ];
    }
}
