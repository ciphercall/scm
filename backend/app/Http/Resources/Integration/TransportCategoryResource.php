<?php

namespace App\Http\Resources\Integration;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransportCategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'companyId' => $this->companyId,
            'status' => $this->status,
            'subCategories' => TransportSubCategoryResource::collection(
                $this->whenLoaded('subCategories')
            ),
        ];
    }
}
