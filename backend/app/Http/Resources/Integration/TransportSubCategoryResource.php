<?php

namespace App\Http\Resources\Integration;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TransportSubCategoryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->subCategoryName,
            'categoryId' => $this->categoryId,
            'status' => $this->status,
            'childCategories' => TransportChildCategoryResource::collection(
                $this->whenLoaded('childCategories')
            ),
        ];
    }
}
