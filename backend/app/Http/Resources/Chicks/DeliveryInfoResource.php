<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DeliveryInfoResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id'             => $this->id,
            'dealer' => [
                'id' => $this->dealer->id ?? null,
                'tradeName' => $this->dealer->tradeName ?? null,
                'tradeNameBn' => $this->dealer->tradeNameBn ?? null,
                'addressBn' => $this->dealer->addressBn ?? null,
                'dealerCode' => $this->dealer->dealerCode ?? null,
                'contactPerson' => $this->dealer->contactPerson ?? null,
                'phone' => $this->dealer->phone ?? null,
            ],

            'sector' => [
                'id' => optional($this->sector)->id,
                'name' => optional($this->sector)->name,
                'description' => optional($this->sector)->description,
            ],
            'chicks' => [
                'id' => $this->chicks->id ?? null,
                'chicksId' => $this->chicks->chicksId ?? null,
                'employeeName' => $this->chicks->employee->employeeName ?? null,
                'employeePhone' => $this->chicks->employee->phone_number ?? null,
                'dealerCode' => $this->chicks->dealer->dealerCode ?? null,
                'tradeName' => $this->chicks->dealer->tradeName ?? null,
                'tradeNameBn' => $this->dealer->tradeNameBn ?? null,
                'contactPerson' => $this->chicks->dealer->contactPerson ?? null,
                'phone' => $this->chicks->dealer->phone ?? null,
                'zoneName' => $this->chicks->dealer->zone->zoneName ?? null,
            ],
            'road' => [
                'id' => $this->road->id ?? null,
                'name' => $this->road->name ?? null,
            ],
            'driver' => [
                'id' => $this->driver->id ?? null,
                'name' => $this->driver->name ?? null,
            ],
            'vehicle' => [
                'id' => $this->vehicle->id ?? null,
                'vehicleNo' => $this->vehicle->vehicleNo ?? null,
            ],
            'outSideVehicleInfo'       => $this->outSideVehicleInfo,
            'dOrderId'       => $this->dOrderId,
            'distanceInfo' => json_decode($this->distanceInfo, true),
            'helperId'       => $this->helperId,
            'invoiceDate'    => $this->invoiceDate,
            'deliveryDate'   => $this->deliveryDate,
            'isOurEmployee'  => $this->isOurEmployee,
             'outDriverInfo' => is_array($this->outDriverInfo)
            ? $this->outDriverInfo
            : (is_string($this->outDriverInfo)
                ? json_decode($this->outDriverInfo, true)
                : null),
            'isOutDriver'    => $this->isOutDriver,
            'receiverType'   => $this->receiverType,
            'recName'        => $this->recName,
            'recPhone'       => $this->recPhone,
            'dAddress'       => $this->dAddress,
            'hNote'           => $this->hNote,
            'note'           => $this->note,
             'crBy'           => $this->createdBy ? $this->createdBy->name : null,
             'appBy'          => $this->approvedBy ? $this->approvedBy->name : null,
             'deliveryBy'     => $this->deliverBy ? $this->deliverBy->name : null,
            'status'         => $this->status,
            'delivery_details' => DeliveryDetailResource::collection($this->whenLoaded('deliveryDetails')),

        ];
    }
}
