<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class VehicleResource extends JsonResource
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
            'vehicleNo' => $this->vehicleNo,
            'vehicleType' => $this->vehicleType,
            'brand' => $this->brand,
            'model' => $this->model,
            'engineNo' => $this->engineNo,
            'chassisNo' => $this->chassisNo,
            'registrationNo' => $this->registrationNo,
            'registrationDate' => $this->registrationDate,
            'purchaseDate' => $this->purchaseDate,
            'capacityKg' => $this->capacityKg,
            'boxQty' => $this->boxQty,
            'fuelType' => $this->fuelType,
            'currentMeterReading' => $this->currentMeterReading,
            'status' => $this->status,
            'remarks' => $this->remarks,
        ];
    }
}