<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RouteResource extends JsonResource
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
            'name' => $this->name,
            'routeDetail' => $this->routeDetail,
            'sourceLocation' => $this->sourceLocation,
            'destinationLocation' => $this->destinationLocation,
            'estimatedDistanceKm' => $this->estimatedDistanceKm,
            'estimatedTimeMinutes' => $this->estimatedTimeMinutes,
            'routeType' => $this->routeType,
            'remarks' => $this->remarks,
            'status' => $this->status,
        ];
    }
}
