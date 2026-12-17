<?php

namespace App\Http\Resources\Integration;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransportChildCategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->childCategoryName,
            'subCategoryId' => $this->subCategoryId,
            'status' => $this->status,
        ];
    }
}
