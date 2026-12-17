<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CompanyResource extends JsonResource
{
    use ExposesUserAttribution;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $imagePath = trim(config('imagepath.company'), '/') . $this->image;
        $imageUrl = $this->image
            ? rtrim($request->root(), '/') . '/' . ltrim($imagePath, '/')
            : null;

        return [
            'id' => $this->id,
            'nameEn' => $this->nameEn,
            'nameBn' => $this->nameBn,
            'sloganEn' => $this->sloganEn,
            'sloganBn' => $this->sloganBn,
            'mobile' => $this->mobile,
            'phone' => $this->phone,
            'email' => $this->email,
            'website' => $this->website,
            'image' => $imageUrl,
            'tin' => $this->tin,
            'bin' => $this->bin,
            'addressEn' => $this->addressEn,
            'addressBn' => $this->addressBn,
            'comEx' => $this->comEx,
            'status' => $this->status,
            ...$this->attributionPayload(),
        ];
    }
}
