<?php

namespace App\Services;

use App\Models\InvoiceWisePaymentReceive;

class InvoiceWisePaymentService
{

    public function setPaymentInvoice(int $paymentReceiveId,int $saleInvoiceId,float $dueAmount,float $paidAmount, string $paidDate, string $status, string $note,$invoiceType)
    {
        InvoiceWisePaymentReceive::create([
            'paymentReceiveId' => $paymentReceiveId ?? null,
            'saleInvoiceId' => $saleInvoiceId ?? null,
            'dueAmount' => $dueAmount,
            'paidAmount' => $paidAmount,
            'paidDate' => $paidDate,
            'note' => $note,
            'status' => $status,
            'invoiceType'=>$invoiceType
        ]);
    }
}
