<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CategoryResource extends JsonResource
{
    use ExposesUserAttribution;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'company' => $this->company ? [
                'id' => $this->company->id ?? null,
                'nameEn' => $this->company->nameEn ?? null,
            ] : null,
            'note' => $this->note,
            // 'crBy' => $this->createdBy ? $this->createdBy->name : null,
            // 'appBy' => $this->approvedBy ? $this->approvedBy->name : null,
            'crBy' => $this->relationLoaded('createdBy') ? optional($this->getRelation('createdBy'))->name : null,
            'appBy' => $this->relationLoaded('approvedBy') ? optional($this->getRelation('approvedBy'))->name : null,

            'status' => $this->status,
            ...$this->legacyAttributionPayload(),
        ];
    }
}
