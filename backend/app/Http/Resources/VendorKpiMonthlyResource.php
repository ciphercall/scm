<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VendorKpiMonthlyResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
       return [
            'id' => $this->id,
            'period' => [
                'year' => $this->year,
                'month' => $this->month,
            ],
            'volume' => [
                'poCount' => $this->po_count,
                'grnCount' => $this->grn_count,
                'totalSpend' => (float) $this->total_spend,
            ],
            'performance' => [
                'onTimeRate' => $this->ontime_delivery_rate . '%',
                'avgLeadDays' => $this->avg_lead_days,
                'qcPassRate' => $this->qc_pass_rate . '%',
                'defectRate' => $this->defect_rate . '%',
            ],
            'updatedAt' => $this->updated_at->format('Y-m-d'),
        ];
    }
}
