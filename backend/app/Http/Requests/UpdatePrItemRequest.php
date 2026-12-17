<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePrItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'preferredVendorId' => ['nullable', 'exists:vendors,id'],

            'quantity' => ['sometimes', 'numeric', 'gt:0'],
            'uomId' => ['sometimes', 'nullable', 'integer', 'exists:units,id'],
            'uom' => ['sometimes', 'nullable', 'string', 'max:20'],

            'estimatedPrice' => ['sometimes', 'nullable', 'numeric', 'gte:0'],
            'taxRate' => ['sometimes', 'nullable', 'numeric', 'gte:0', 'lte:100'],

            'specifications' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'remarks' => ['sometimes', 'nullable', 'string', 'max:2000'],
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
