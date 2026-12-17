<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateInvoiceFromGrnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'parentGrnId'    => ['required', 'integer', 'exists:goods_receive_notes,id'],
            'chunkGrnIds'    => ['required', 'array', 'min:1'],
            'chunkGrnIds.*'  => ['integer', 'exists:goods_receive_notes,id'],
            'companyId'      => ['nullable', 'integer', 'exists:companies,id'],
            'vendorId'       => ['nullable', 'integer', 'exists:vendors,id'],
            'invoiceDate'    => ['required', 'date'],
            'dueDate' => ['required', 'date', 'after_or_equal:invoiceDate'],
            'taxRate'        => ['nullable', 'numeric', 'min:0'],
            'roundAmount'    => ['nullable', 'numeric'],
            'paymentType'    => ['nullable', 'string', 'in:challan_wise,scale_wise,manual'],
            'paymentStatus'  => ['nullable', 'string', 'in:due,partial,paid'],
            'accountHead'    => ['nullable', 'string', 'max:255'],
            'paymentHead'    => ['nullable', 'string', 'max:255'],

            'freightCharges'          => ['nullable', 'numeric', 'min:0'],
            'otherCharges'            => ['nullable', 'numeric', 'min:0'],
            'deliveryExpense'         => ['nullable', 'numeric', 'min:0'],
            'additionalExpense'       => ['nullable', 'numeric', 'min:0'],
            'additionalExpenseReason' => ['nullable', 'string', 'max:255'],
            'poDiscountPercent'       => ['nullable', 'numeric', 'min:0', 'max:100'],
            'poDiscountAmount'        => ['nullable', 'numeric', 'min:0'],
            'unloadBill'              => ['nullable', 'numeric', 'min:0'],
            // Lets the client explicitly zero out the parent GRN's unload
            // bill on this specific invoice (e.g. it was already billed on
            // a sibling chunk-invoice from the same parent GRN).
            'includeUnloadBill'       => ['nullable', 'boolean'],
            // Lets the client explicitly opt out of PO-level discounts and
            // expenses (freight, other charges, delivery expense,
            // additional expense, PO discount %/amount) even on the final
            // chunk-invoice for a PO. Cannot force them ON for a
            // non-final chunk-invoice — the backend still gates that on
            // whether any billable quantity remains for the parent GRN.
            'includePoAdjustments'    => ['nullable', 'boolean'],

            'itemOverrides' => ['nullable', 'array'],
            'itemOverrides.*.grnItemId' => ['required', 'integer', 'exists:grn_items,id'],
            'itemOverrides.*.quantity' => ['nullable', 'numeric', 'min:0'],
            'itemOverrides.*.unitPrice' => ['nullable', 'numeric', 'min:0'],
            'itemOverrides.*.discount' => ['nullable', 'numeric', 'min:0'],
            'itemOverrides.*.discountPercent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'itemOverrides.*.taxRate' => ['nullable', 'numeric', 'min:0'],
            'itemOverrides.*.roundAmount' => ['nullable', 'numeric'],
            'itemOverrides.*.remarks' => ['nullable', 'string'],

            // 'invoiceId' => [
            //     'nullable',
            //     'integer',
            //     'exists:supplier_invoices,id',
            // ],
        ];
    }
}