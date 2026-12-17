<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompanySelectorResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nameEn' => $this->nameEn,
            'nameBn' => $this->nameBn,
            'label' => $this->nameEn ?: $this->nameBn,
            'status' => $this->status,
        ];
    }
}