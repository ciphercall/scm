<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\ResourceCollection;

class PurchaseOrderCollection extends ResourceCollection
{
    public function toArray($request)
    {
        $currentPage = $this->currentPage();
        $lastPage = $this->lastPage();
        $perPage = $this->perPage();

        return [
            'data' => PurchaseOrderResource::collection($this->collection),
            'meta' => [
                'total' => $this->total(),
                'current_page' => $currentPage,
                'last_page' => $lastPage,
                'per_page' => $perPage,
                'currentPage' => $currentPage,
                'lastPage' => $lastPage,
                'perPage' => $perPage,
            ],
        ];
    }
}
