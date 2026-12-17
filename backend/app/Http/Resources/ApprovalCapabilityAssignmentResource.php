<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApprovalCapabilityAssignmentResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $definition = $this->approvalCapability;
        $value = $this->value;

        if ($definition?->valueType === 'decimal') {
            $value = (float) $value;
        } elseif ($definition?->valueType === 'integer') {
            $value = (int) $value;
        }

        return [
            'id' => $this->id,
            'approvalCapabilityId' => $this->approvalCapabilityId,
            'key' => $definition?->key,
            'label' => $definition?->label,
            'description' => $definition?->description,
            'parentPermission' => $definition?->parentPermission,
            'valueType' => $definition?->valueType,
            'aggregationStrategy' => $definition?->aggregationStrategy,
            'scopeType' => $definition?->scopeType,
            'options' => $definition?->options ?? [],
            'companyId' => $this->companyId,
            'companyName' => $this->company?->nameEn,
            'value' => $value,
        ];
    }
}