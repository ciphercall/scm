<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChicksZoneHeadResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id, // Assuming resourceId is the ID of the resource
            'cZone' => [
                'id' => $this->cZoneId,
                'name' => $this->zoneName,
            ],
            'heads' => $this->heads->map(function ($head) {
                return [
                    'id' => $head['zonalHead'],
                    'employeeId' => $head['employeeId'],
                    'employeeName' => $head['employeeName'],
                ];
            }),
        ];
    }
}