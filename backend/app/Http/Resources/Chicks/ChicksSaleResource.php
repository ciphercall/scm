<?php

namespace App\Http\Resources\Chicks;

use App\Models\Route;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChicksSaleResource extends JsonResource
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
            'chicksId' => $this->chicksId,
            'booking' => [
                'id' => optional($this->booking)->id,
                'cBookingId' => optional($this->booking)->cBookingId,
                'dealerCode' => optional(optional($this->booking)->dealer)->dealerCode,
                'tradeName' => optional(optional($this->booking)->dealer)->tradeName,
                'zoneName' => optional(optional(optional($this->booking)->dealer)->zone)->zoneName,
                'advanceAmount' => optional($this->booking)->advanceAmount,
            ],
            'saleCategory' => [
                'id' => optional($this->saleCategory)->id,
                'name' => optional($this->saleCategory)->name,
                'companyId' => optional($this->saleCategory)->companyId,
            ],
            'dealer' => [
                'id' => optional($this->dealer)->id,
                'tradeName' => optional($this->dealer)->tradeName,
                'dealerCode' => optional($this->dealer)->dealerCode,
                'contactPerson' => optional($this->dealer)->contactPerson,
                'phone' => optional($this->dealer)->phone,
                'zoneName' => optional(optional($this->dealer)->zone)->zoneName,
            ],
             'dealerBalance'=> (float) ($this->current_balance ?? 0),
             'chicksBalance' => (float) ($this->chicksCurrentBalance ?? 0),
            'sector' => [
                'id' => optional($this->sector)->id,
                'name' => optional($this->sector)->name,
                'description' => optional($this->sector)->description,
            ],
            'company' => [
                'id' => optional($this->company)->id,
                'nameEn' => optional($this->company)->nameEn,
            ],
            'commission' => [
                'id' => optional($this->commission)->id,
                'commissionNo' => optional($this->commission)->commissionNo,
            ],
            'cZone' => [
                'id' => optional($this->cZone)->id,
                'zoneName' => optional($this->cZone)->zoneName,
            ],

            'routeIds' => $this->routeIds ?? [],     // <— raw ids (JSON array)
            'routes'   => $this->routes->map(fn($r) => [
                'id'   => $r->id,
                'name' => $r->name,
            ]),
            'saleType' => $this->saleType,
            'employee' => [
                'id' => optional($this->employee)->id,
                'employeeId' => optional($this->employee)->employeeId,
                'employeeName' => optional($this->employee)->employeeName,
            ],
            //'salesPerson' => $this->salesPerson,
            'isMultiDelivery' => $this->isMultiDelivery,
            'deliveryAddress' => $this->deliveryAddress,
            'dueAmount' => $this->dueAmount,
            'totalAmount' => $this->totalAmount,
            'subTotal' => $this->subTotal,
            'discount' => $this->discount,
            'discountType' => $this->discountType,
            'fDiscount' => $this->fDiscount,
            'vat' => $this->vat,
            'invoiceDate' => $this->invoiceDate,
            'dueDate' => $this->dueDate,
            'pOverRideBy' => $this->pOverRideBy,
            'transportCost' => $this->transportCost,
            'othersCost' => is_array($this->othersCost)
            ? $this->othersCost
            : (is_string($this->othersCost) ? (json_decode($this->othersCost, true) ?: []) : []),

            'paymentStatus' => $this->paymentStatus,
            'paymentType' => $this->paymentType,
            'note' => $this->note,
            'hNote' => $this->hNote,
            'crBy' => optional($this->createdBy)->name,
            'appBy' => optional($this->approvedBy)->name,
            'authBy' => optional($this->authBy)->name,
            'status' => $this->status,
            'chicks_details' => ChicksSaleDetailResource::collection($this->whenLoaded('chicksDetails')),

            'chicks_returns' => $this->returnDetails->map(function ($item) {
                $size = (float) ($item->product->sizeOrWeight ?? 0);
                $returnQty = (float) $item->rQty;
                $boxQty = $size > 0 ? round($returnQty / $size, 2) : 0;
                $salePrice = (float) $item->salePrice;

                return [
                    'product' => [
                        'id'            => $item->product->id ?? null,
                        'productName'   => $item->product->productName ?? null,
                        'shortName'     => $item->product->shortName ?? null,
                        'sizeOrWeight'  => $item->product->sizeOrWeight ?? null,
                    ],
                    'return_qty'      => $returnQty,
                    'return_box_qty' => $boxQty,
                    'sale_price'     => $salePrice,
                    //'return_amount'  => round($boxQty * $salePrice, 2),
                    'return_amount'  => round($returnQty * $salePrice, 2),
                ];
            })->values(),



            // 'deliveries' => $this->whenLoaded('deliveries', function () {
            //     return $this->deliveries->map(function ($d) {
            //         return [
            //             'id'            => $d->id,
            //             'dealerId'      => $d->dealerId,
            //             'sectorId'      => $d->sectorId,
            //             'saleId'        => $d->saleId,
            //             'routeId'       => $d->routeId,
            //             'driverId'      => $d->driverId,
            //             'helperId'      => $d->helperId,
            //             'invoiceDate'   => optional($d->invoiceDate)?->format('Y-m-d'),
            //             'deliveryDate'  => optional($d->deliveryDate)?->format('Y-m-d'),
            //             'isOurEmployee' => $d->isOurEmployee,
            //             'outDriverInfo' => $d->outDriverInfo ?? [],
            //             'isOutDriver'   => $d->isOutDriver,
            //             'receiverType'  => $d->receiverType,
            //             'recName'       => $d->recName,
            //             'recPhone'      => $d->recPhone,
            //             'dAddress'      => $d->dAddress,
            //             'note'          => $d->note,
            //             'crBy'          => $d->crBy,
            //             'appBy'         => $d->appBy,
            //             'deliverBy'     => $d->deliverBy,
            //             'status'        => $d->status,

            //             // children (delivery_details)
            //             'details' => $d->details->map(function ($dd) {
            //                 return [
            //                     'id'         => $dd->id,
            //                     'deliveryId' => $dd->deliveryId,
            //                     'pId'        => $dd->pId,           // product id (as in your table)
            //                     'invoiceName'=> $dd->invoiceName,
            //                     'batchNo'    => $dd->batchNo,
            //                     'sQty'       => $dd->sQty,
            //                     'recQty'     => $dd->recQty,
            //                     'dQty'       => $dd->dQty,
            //                     'note'       => $dd->note,
            //                     'created_at' => optional($dd->created_at)?->toDateTimeString(),
            //                     'updated_at' => optional($dd->updated_at)?->toDateTimeString(),
            //                 ];
            //             }),
            //         ];
            //     });
            // }),
        ];
    }

}
