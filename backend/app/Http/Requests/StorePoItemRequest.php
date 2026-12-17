<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePoItemRequest extends FormRequest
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
            'productId' => 'required|exists:products,id',
            'prItemId' => 'nullable|exists:purchase_requisition_items,id',
            'quotationItemId' => 'nullable|exists:vendor_quotation_items,id',

            'quantity' => 'required|numeric|min:0.0001',
            'uomId' => 'nullable|integer|exists:units,id',
            'uom' => 'nullable|string|max:50',

            'unitPrice' => 'required|numeric|min:0',
            'discount' => 'nullable|numeric|min:0',
            'discountPercent' => 'nullable|numeric|min:0|max:100',

            'taxRate' => 'nullable|numeric|min:0',
            'expectedDeliveryDate' => 'nullable|date',

            'brand' => 'nullable|string',
            'origin' => 'nullable|string',
            'specifications' => 'nullable|string',
            'packagingType' => 'nullable|string|in:sack,bottle,drum,container,carton,bundle',
            'withPackaging' => 'nullable|boolean',
            'remarks' => 'nullable|string',
        ];
    }

    public function withValidator($validator)
    {
        $validator->after(function ($validator) {
            if (filter_var($this->input('withPackaging', false), FILTER_VALIDATE_BOOLEAN) && empty($this->input('packagingType'))) {
                $validator->errors()->add('packagingType', 'Packaging type is required when with packaging is checked.');
            }
        });
    }
}
