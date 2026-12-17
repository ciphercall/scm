<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DesignationResource extends JsonResource
{
    use ExposesUserAttribution;

    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'leaveCount' => $this->leaveCount,
            'description' => $this->description,
            'department' => [
                'id' => $this->department->id ?? null,
                'name' => $this->department->name ?? null,
            ],
            'status' => $this->status,
            ...$this->attributionPayload(),
        ];
    }
}
