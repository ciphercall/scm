<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FreightRuleResource extends JsonResource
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
            'ruleCode' => $this->ruleCode,
            'ruleName' => $this->ruleName,
            'chargeType' => $this->chargeType,
            'chargeValue' => $this->chargeValue,
            'minOrderValue' => $this->minOrderValue,
            'maxWeight' => $this->maxWeight,
            'vendorId' => $this->vendorId,
            'vendor' => [
                'id' => $this->vendor->id ?? null,
                'name' => $this->vendor->display_name ?? null,
            ],
            'zoneId' => $this->zoneId,
            'companyId' => $this->companyId,
             'company' => [
                'id' => $this->company->id ?? null,
                'nameEn' => $this->company->nameEn ?? null,
            ],
            'description' => $this->description,
            'status' => $this->status,
            'createdBy' => $this->whenLoaded('creator', fn () => $this->attributionUser($this->creator)),
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
            ...$this->attributionPayload(),
        ];
    }
}
