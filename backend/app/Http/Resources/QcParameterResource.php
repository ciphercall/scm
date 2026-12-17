<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QcParameterResource extends JsonResource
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
            'parameterCode' => $this->parameterCode,
            'parameterName' => $this->parameterName,
            'parameterNameBn' => $this->parameterNameBn,
            'categoryId' => $this->categoryId,
            'productId' => $this->productId,
            'category' => [
                'id' => $this->category?->id,
                'name' => $this->category?->name,
            ],
            'product' => [
                'id' => $this->product?->id,
                'productName' => $this->product?->productName,
            ],
            'dataType' => $this->dataType,
            'options' => $this->options,
            'minValue' => $this->minValue,
            'maxValue' => $this->maxValue,
            'unit' => $this->unit,
            'tolerance' => $this->tolerance,
            'isMandatory' => $this->isMandatory,
            'failOnOutOfRange' => $this->failOnOutOfRange,
            'displayOrder' => $this->displayOrder,
            'isActive' => $this->isActive,
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'username' => $this->creator->username,
            ] : null),
            'createdBy' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'username' => $this->creator->username,
            ] : null),
            'updater' => $this->whenLoaded('updater', fn () => $this->updater ? [
                'id' => $this->updater->id,
                'name' => $this->updater->name,
                'username' => $this->updater->username,
            ] : null),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->submitter ? [
                'id' => $this->submitter->id,
                'name' => $this->submitter->name,
                'username' => $this->submitter->username,
            ] : null),
            'approver' => $this->whenLoaded('approver', fn () => $this->approver ? [
                'id' => $this->approver->id,
                'name' => $this->approver->name,
                'username' => $this->approver->username,
            ] : null),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
