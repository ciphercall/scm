<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuotationComparisonResource extends JsonResource
{
    public function toArray($request): array
    {
        return [
            'comparisonNo' => $this->comparisonNo,
            'comparisonDate' => $this->comparisonDate,
            'status' => $this->status,
            'recommendedQuotationId' => $this->recommendedQuotationId,
            'comparisonData' => $this->comparisonData,
        ];
    }
}
