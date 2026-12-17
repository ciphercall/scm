<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuotationComparisonDataResource extends JsonResource
{
    public function toArray($request): array
    {
        $vendorName = $this->vendor?->display_name
            ?? $this->vendor?->legal_name
            ?? $this->vendor?->tradeName;

        return [
            'id' => $this->id,
            'quotationNo' => $this->quotationNo,
            'vendorId' => $this->vendorId,
            'vendor' => $vendorName,
            'priceScore' => $this->priceScore,
            'deliveryScore' => $this->deliveryScore,
            'qualityScore' => $this->qualityScore,
            'vendorRatingScore' => $this->vendorRatingScore,
            'historicalProductScore' => $this->historicalProductScore,
            'qualityScoreSource' => $this->qualityScoreSource,
            'totalScore' => $this->totalScore,
            'rank' => $this->rank,
        ];
    }
}

