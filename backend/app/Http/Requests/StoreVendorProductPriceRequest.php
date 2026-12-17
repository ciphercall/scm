<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreVendorProductPriceRequest extends FormRequest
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
            'vendorId' => 'required|exists:vendors,id',
            'productId' => 'required|exists:products,id',
            'unitPrice' => 'required|numeric|min:0',
            'minOrderQty' => 'nullable|numeric|min:0',
            'currency' => 'nullable|string|max:10',
            'effectiveFrom' => 'required|date',
            'effectiveTo' => 'nullable|date|after_or_equal:effectiveFrom',
            'priceBreaks' => 'nullable|array',
            'isContractPrice' => 'nullable|boolean',
            'contractNo' => 'nullable|string|max:255',
            'isActive' => 'nullable|boolean',
            'createdBy' => 'nullable|exists:users,id',
        ];
    }

    public function messages(): array
    {
        return [
            'vendorId.required' => 'Vendor is required.',
            'productId.required' => 'Product is required.',
            'unitPrice.required' => 'Unit price is required.',
            'effectiveFrom.required' => 'Effective from date is required.',
        ];
    }
}
