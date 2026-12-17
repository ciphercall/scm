<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePublicVendorQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'quotationDate' => 'nullable|date',
            'validUntil' => 'nullable|date',
            'deliveryDays' => 'nullable|integer|min:0',
            'currency' => 'nullable|string|max:5',
            'freightCharges' => 'nullable|numeric|min:0',
            'otherCharges' => 'nullable|numeric|min:0',
            'discountPercent' => 'nullable|numeric|min:0|max:100',
            'paymentTerms' => 'nullable|string',
            'paymentTermDays' => 'nullable|integer|min:0',
            'deliveryTerms' => 'nullable|string',
            'warrantyMonths' => 'nullable|integer|min:0',
            'warrantyTerms' => 'nullable|string',
            'remarks' => 'nullable|string',
            'submittedByName' => 'nullable|string|max:255',
            'submittedByEmail' => 'nullable|email|max:255',
            'items' => 'required|array|min:1',
            'items.*.rfqItemId' => 'required|exists:rfq_items,id',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.uom' => 'nullable|string|max:50',
            'items.*.unitPrice' => 'required|numeric|min:0',
            'items.*.discount' => 'nullable|numeric|min:0',
            'items.*.discountPercent' => 'nullable|numeric|min:0|max:100',
            'items.*.taxRate' => 'nullable|numeric|min:0',
            'items.*.leadTimeDays' => 'nullable|integer|min:0',
            'items.*.brand' => 'nullable|string|max:255',
            'items.*.origin' => 'nullable|string|max:255',
            'items.*.specifications' => 'nullable|string',
            'items.*.remarks' => 'nullable|string',
        ];
    }
}