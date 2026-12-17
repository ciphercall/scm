<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TaxRuleResource extends JsonResource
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
            'taxCode' => $this->taxCode,
            'taxName' => $this->taxName,
            'taxNameBn' => $this->taxNameBn,
            'taxType' => $this->taxType,
            'rate' => $this->rate,
            'isInclusive' => $this->isInclusive,
            'categoryId' => $this->categoryId,
            'category' => [
                'id' => $this->category->id ?? null,
                'name' => $this->category->name ?? null,
            ],
            'companyId' => $this->companyId,
            'company' => [
            'id'   => $this->company?->id,
            'nameEn' => $this->company?->nameEn,
        ],
            'effectiveFrom' => $this->effectiveFrom,
            'effectiveTo' => $this->effectiveTo,
            'description' => $this->description,
            'status' => $this->status,
            'createdBy' => $this->whenLoaded('creator', fn () => $this->attributionUser($this->creator)),
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
            ...$this->attributionPayload(),
        ];
    }
}
