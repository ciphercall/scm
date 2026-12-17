<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateQuotationRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
 
    public function rules(): array
    {
        return [
            'quotationDate' => 'nullable|date',
            'validUntil' => 'nullable|date|after_or_equal:quotationDate',
            'deliveryDays' => 'nullable|integer|min:0',
            'currency' => 'nullable|string|max:5',
            'freightCharges' => 'nullable|numeric|min:0',
            'otherCharges' => 'nullable|numeric|min:0',
            'discountPercent' => 'nullable|numeric|min:0|max:100',
            'discountAmount' => 'nullable|numeric|min:0',
            'paymentTerms' => 'nullable|string',
            'paymentTermDays' => 'nullable|integer|min:0',
            'deliveryTerms' => 'nullable|string',
            'remarks' => 'nullable|string',
            'items' => 'sometimes|array|min:1',
            'items.*.rfqItemId' => 'required|exists:rfq_items,id',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.warrantyDays' => 'nullable|integer|min:0', 
            'items.*.warrantyTerms' => 'nullable|string',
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
