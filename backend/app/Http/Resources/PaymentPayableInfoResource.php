<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentPayableInfoResource extends JsonResource
{
    use ExposesUserAttribution;

    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $company = $this->resource->relationLoaded('company') ? $this->company : null;
        $dealer = $this->resource->relationLoaded('dealer') ? $this->dealer : null;
        $employee = $this->resource->relationLoaded('employee') ? $this->employee : null;
        $bank = $this->resource->relationLoaded('bank') ? $this->bank : null;
        $paymentFor = $this->resource->relationLoaded('pFor') ? $this->pFor : null;
        $createdBy = $this->resource->relationLoaded('createBy') ? $this->createBy : null;
        $approvedBy = $this->resource->relationLoaded('approvedBy') ? $this->approvedBy : null;

        return [
            'id' => $this->id,

            'voucherNo' => $this->voucherNo,
            'company' => [
                'id' => $company->id ?? null,
                'nameEn' => $company->nameEn ?? null,
            ],
            'paidType' => $this->paidType == 1 ? 'Dealer' : 'Employee',
            'dealer' => $this->paidType == 1 ? [
                'id' => $dealer->id ?? null,
                'tradeName' => $dealer->tradeName ?? null,
                'dealerCode' => $dealer->dealerCode ?? null,
                'contactPerson' => $dealer->contactPerson ?? null,
                'phone' => $dealer->phone ?? null,
                'zoneName' => $dealer && $dealer->relationLoaded('zone') ? ($dealer->zone->zoneName ?? null) : null,
            ] : null,
            'employee' => $this->paidType == 2 ? [
                'id' => $employee->id ?? null,
                'name' => ($employee->first_name ?? '') . ($employee->last_name ?? ''),
                'code' => $employee->emp_id ?? null,
                'email' => $employee->email ?? null,
                'phone' => $employee->phone_number ?? null,
            ] : null,
            'amount' => $this->amount,
            'paidDate' => $this->paidDate,
             //'paymentType' => $this->paymentType,
             'bank' => [
                     'id' => $bank->id ?? null,
                     'bankName' => $bank->bankName ?? null,
                     'accountNo' => $bank->accountNo ?? null,
            ],
            'paymentMode' => $this->paymentMode,
            //'paymentFor' => $this->paymentFor,
            'pFor' => [
                'id' => $paymentFor->id ?? null,
                'name' => $paymentFor->name ?? null,
            ],
            'invoiceType' => $this->invoiceType == 1 ? 'With Voucher' : 'Without Voucher',
            'checkNo' => $this->checkNo ?? null,
            'checkDate' => $this->checkDate ?? null,
            'trxId' => $this->trxId ?? null,
            'ref' => $this->ref ?? null,
            'note' => $this->note,
            'status' => $this->status,
            'createdBy' => $createdBy->name ?? ($this->createdBy ?? null),
            'appBy' => $approvedBy->name ?? null,
            'creator' => $this->resource->relationLoaded('creator')
                ? $this->attributionUser($this->creator)
                : $this->attributionUser($createdBy),
            'updater' => $this->whenLoaded('updater', fn () => $this->attributionUser($this->updater)),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->attributionUser($this->submitter)),
            'approver' => $this->resource->relationLoaded('approver')
                ? $this->attributionUser($this->approver)
                : $this->attributionUser($approvedBy),
            'payment_payable_invoice_list' => $this->invoiceType == 1 && $this->resource->relationLoaded('invoiceWisePaymentPayable')
                ? PaymentPayableInvoiceResource::collection($this->invoiceWisePaymentPayable)
                : [],

        ];
   }
}