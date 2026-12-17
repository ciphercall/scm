<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AdjustStockRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // Authorization handled by middleware
    }

    /**
     * Get the validation rules that apply to the request.
     */
    public function rules(): array
    {
        return [
            'quantity' => 'required|numeric|not_in:0',
            'unitCost' => 'nullable|numeric|min:0',
            'referenceNo' => 'nullable|string|max:50',
            'transactionDate' => 'nullable|date',
            'remarks' => 'required|string|min:3|max:500',
            'uomId' => 'nullable|integer|exists:units,id',
            'usage' => 'nullable|string|in:issue,transfer,purchase',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'quantity.required' => 'Adjustment quantity is required',
            'quantity.not_in' => 'Adjustment quantity cannot be zero',
            'remarks.required' => 'A reason / remarks is required for stock adjustments',
            'remarks.min' => 'Reason / remarks must be at least 3 characters',
        ];
    }
}