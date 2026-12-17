<?php

namespace App\Http\Resources\Chicks;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChicksSaleReturnResource extends JsonResource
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
            'saleReturnId' => $this->saleReturnId,
            'chicks' => [
                'id' => $this->chicks->id ?? null,
                'chicksId' => $this->chicks->chicksId ?? null,
                'dealerCode' => $this->chicks->dealer->dealerCode ?? null,
                'tradeName' => $this->chicks->dealer->tradeName ?? null,
                'contactPerson' => $this->chicks->dealer->contactPerson ?? null,
                'phone' => $this->chicks->dealer->phone ?? null,
                'zoneName' => $this->chicks->dealer->zone->zoneName ?? null,
            ],
            'dealer' => [
                'id' => $this->dealer->id ?? null,
                'tradeName' => $this->dealer->tradeName ?? null,
                'dealerCode' => $this->dealer->dealerCode ?? null,
                'contactPerson' => $this->dealer->contactPerson ?? null,
                'phone' => $this->dealer->phone ?? null,
                'zoneName' => $this->dealer->zone->zoneName ?? null,
            ],
            'booking' => [
                'id' => optional($this->booking)->id,
                'cBookingId' => optional($this->booking)->cBookingId,
                'dealerCode' => optional(optional($this->booking)->dealer)->dealerCode,
                'tradeName' => optional(optional($this->booking)->dealer)->tradeName,
                'zoneName' => optional(optional(optional($this->booking)->dealer)->zone)->zoneName,
                'advanceAmount' => optional($this->booking)->advanceAmount,
            ],
            'cZone' => [
                'id' => optional($this->cZone)->id,
                'zoneName' => optional($this->cZone)->zoneName,
            ],
            'sector' => [
                'id' => optional($this->sector)->id,
                'name' => optional($this->sector)->name,
                'description' => optional($this->sector)->description,
            ],
            'employee' => [
                'id' => optional($this->employee)->id,
                'employeeId' => optional($this->employee)->employeeId,
                'employeeName' => optional($this->employee)->employeeName,
            ],
            //'returnBy' => $this->returnBy, //employee
            'returnDate' => $this->returnDate,
            'invoiceDate' => $this->invoiceDate,
            'returnType' => $this->returnType,
            'reasonSummary' => $this->reasonSummary,
            'totalReturnQty' => $this->totalReturnQty,
            'totalReturnAmount' => $this->totalReturnAmount,
            'detectionAmount' => $this->detectionAmount,
            'remarks' => $this->remarks,
            'crBy' => $this->createdBy ? $this->createdBy->name : null,
            'appBy' => $this->approvedBy ? $this->approvedBy->name : null,
            'status' => $this->status,
            'sales_return_details' => ChicksSaleReturnDetailsResource::collection($this->saleReturnDetails),
          ];
        }
}
