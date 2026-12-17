<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ApprovalCapabilityResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'approvalCapabilityId' => $this->id,
            'key' => $this->key,
            'label' => $this->label,
            'description' => $this->description,
            'parentPermission' => $this->parentPermission,
            'valueType' => $this->valueType,
            'aggregationStrategy' => $this->aggregationStrategy,
            'scopeType' => $this->scopeType,
            'options' => $this->options ?? [],
            'isActive' => (bool) $this->isActive,
        ];
    }
}