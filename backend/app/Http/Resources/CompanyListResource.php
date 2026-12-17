<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompanyListResource extends JsonResource
{
    use ExposesUserAttribution;

    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'nameEn' => $this->nameEn,
            'nameBn' => $this->nameBn,
            'comEx' => $this->comEx,
            'mobile' => $this->mobile,
            'phone' => $this->phone,
            'email' => $this->email,
            'website' => $this->website,
            'tin' => $this->tin,
            'bin' => $this->bin,
            'status' => $this->status,
            ...$this->attributionPayload(),
        ];
    }
}
