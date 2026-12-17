<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QcInspectionDetailResource extends JsonResource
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
            'inspectionId' => $this->inspectionId,
            'parameterId' => $this->parameterId,
            'parameter' => $this->relationLoaded('parameter') && $this->parameter ? [
                'id' => $this->parameter->id,
                'code' => $this->parameter->parameterCode ?? null,
                'name' => $this->parameter->parameterName ?? null,
                'parameterName' => $this->parameter->parameterName ?? null,
                'unit' => $this->parameter->unit ?? null,
            ] : null,
            'parameterName' => $this->parameterName,
            'unit' => $this->unit,
            'specification' => $this->specification,
            'actualValue' => $this->actualValue,
            'minValue' => $this->minValue,
            'maxValue' => $this->maxValue,
            'isPassed' => $this->isPassed,
            'remarks' => $this->remarks,
            
            // New added fields
            'moisture' => $this->moisture,
            'fungus' => $this->fungus,
            'packagesQty' => $this->packagesQty,
            'packagesWeight' => $this->packagesWeight,
            'image' => $this->image,
            'deductionType' => $this->deductionType,
            'deductionQtyFlat' => $this->deductionQtyFlat,
            'deductionQtyPercentage' => $this->deductionQtyPercentage,
            // Full multi-entry deduction list (the columns above only ever held
            // the single legacy value). Frontend normalizeDetail() falls back to
            // deductionType/Flat/Percentage when this is empty, so older rows
            // that never had the `deductions` column populated still render.
            'deductions' => $this->deductions ?? null,

            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}