<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePoItemRequest extends FormRequest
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
            'quantity' => 'sometimes|numeric|min:0.0001',
            'unitPrice' => 'sometimes|numeric|min:0',

            'discount' => 'nullable|numeric|min:0',
            'discountPercent' => 'nullable|numeric|min:0|max:100',

            'taxRate' => 'nullable|numeric|min:0',
            'expectedDeliveryDate' => 'nullable|date',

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

