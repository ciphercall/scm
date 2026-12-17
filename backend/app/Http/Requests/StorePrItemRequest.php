<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePrItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'productId' => ['required', 'exists:products,id'],
            'preferredVendorId' => ['nullable', 'exists:vendors,id'],

            'quantity' => ['required', 'numeric', 'gt:0'],
            'uomId' => ['nullable', 'integer', 'exists:units,id'],
            'uom' => ['nullable', 'string', 'max:20'],

            'estimatedPrice' => ['nullable', 'numeric', 'gte:0'],
            'taxRate' => ['nullable', 'numeric', 'gte:0', 'lte:100'],

            'specifications' => ['nullable', 'string', 'max:2000'],
            'remarks' => ['nullable', 'string', 'max:2000'],
        ];
    }

    protected function prepareForValidation(): void
    {
        if ($this->has('quantity')) {
            $this->merge([
                'quantity' => (float) $this->quantity,
            ]);
        }
    }
}
