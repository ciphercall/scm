<?php

namespace App\Http\Resources;

use App\Http\Resources\Concerns\ExposesUserAttribution;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentReceiveInfoResource extends JsonResource
{
    use ExposesUserAttribution;

    public function toArray(Request $request): array
    {
        $company = $this->resource->relationLoaded('company') ? $this->company : null;
        $dealer = $this->resource->relationLoaded('dealer') ? $this->dealer : null;
        $employee = $this->resource->relationLoaded('employee') ? $this->employee : null;
        $bank = $this->resource->relationLoaded('bank') ? $this->bank : null;
        $paymentFor = $this->resource->relationLoaded('pFor') ? $this->pFor : null;
        $createdBy = $this->resource->relationLoaded('createBy') ? $this->createBy : null;
        $approvedBy = $this->resource->relationLoaded('approvedBy') ? $this->approvedBy : null;
        $invoiceRows = [];

        if ($this->resource->relationLoaded('invoicePaymentReceivesList')) {
            $invoiceRows = $this->invoicePaymentReceivesList->map(function ($item) {
                $saleInvoice = $item->relationLoaded('saleInvoice') ? $item->saleInvoice : null;

                return [
                    'saleInvoiceId' => $item->saleInvoiceId,
                    'dueAmount' => $item->dueAmount,
                    'paidAmount' => $item->paidAmount,
                    'paidDate' => $item->paidDate,
                    'saleInvoiceDetails' => $saleInvoice ? [
                        'saleId' => $saleInvoice->saleId ?? null,
                        'invoiceDate' => $saleInvoice->invoiceDate ?? null,
                        'dueDate' => $saleInvoice->invoiceDate ?? null,
                        'totalAmount' => $saleInvoice->totalAmount ?? null,
                    ] : null,
                ];
            })->values();
        }

        return [
            'id' => $this->id,
            'voucherNo' => $this->voucherNo,
            'company' => [
                'id' => $company->id ?? null,
                'nameEn' => $company->nameEn ?? null,
            ],
            'recType' => $this->recType == 1 ? 'Dealer' : 'Employee',
            'dealer' => $this->recType == 1 ? [
                'id' => $dealer->id ?? null,
                'tradeName' => $dealer->tradeName ?? null,
                'dealerCode' => $dealer->dealerCode ?? null,
                'contactPerson' => $dealer->contactPerson ?? null,
                'phone' => $dealer->phone ?? null,
                'zoneName' => $dealer && $dealer->relationLoaded('zone') ? ($dealer->zone->zoneName ?? null) : null,
                'address' => $dealer->address ?? null,
            ] : null,
            'employee' => $this->recType == 2 ? [
                'id' => $employee->id ?? null,
                'name' => ($employee->first_name ?? '') . ($employee->last_name ?? ''),
                'code' => $employee->emp_id ?? null,
                'email' => $employee->email ?? null,
                'phone' => $employee->phone_number ?? null,
            ] : null,
            'amount' => $this->amount,
            'recDate' => $this->recDate,
            //'paymentType' => $this->paymentType,
            'bank' => [
                'id' => $bank->id ?? null,
                'bankName' => $bank->bankName ?? null,
                'accountNo' => $bank->accountNo ?? null,
                'shortName' => $bank->shortName ?? null,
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
            'createdBy' => $createdBy->name ?? null,
            'appBy' => $approvedBy->name ?? null,
            'creator' => $this->resource->relationLoaded('creator')
                ? $this->attributionUser($this->creator)
                : $this->attributionUser($createdBy),
            'updater' => $this->whenLoaded('updater', fn () => $this->attributionUser($this->updater)),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->attributionUser($this->submitter)),
            'approver' => $this->resource->relationLoaded('approver')
                ? $this->attributionUser($this->approver)
                : $this->attributionUser($approvedBy),
            // 'payment_receive_invoice_list' => $this->invoiceType == 1 && $this->paymentReceiveInvoiceList
            //     ? PaymentReceiveInvoiceResource::collection($this->paymentReceiveInvoiceList)
            //     : null,
            'payment_receive_invoice_list' => $invoiceRows,
        ];
    }
}