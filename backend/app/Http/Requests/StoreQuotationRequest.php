<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreQuotationRequest extends FormRequest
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
            'rfqId' => 'required|exists:rfqs,id',
            'vendorId' => 'required|exists:vendors,id',
            'quotationDate' => 'required|date',
            'validUntil' => 'required|date|after_or_equal:quotationDate',
            'deliveryDays' => 'nullable|integer|min:0',
            'currency' => 'nullable|string|max:5',
            'paymentTerms' => 'nullable|string',
            'paymentTermDays' => 'nullable|integer|min:0',
            'deliveryTerms' => 'nullable|string',
            'remarks' => 'nullable|string',
            'attachments' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.rfqItemId' => 'required|exists:rfq_items,id',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.warrantyDays' => 'nullable|integer|min:0', // <--- ADD THIS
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

