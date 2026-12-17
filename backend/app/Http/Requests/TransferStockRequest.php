<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class TransferStockRequest extends FormRequest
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
     */
    public function rules(): array
    {
        return [
            'quantity' => 'required|numeric|min:0.0001',
            'toSectorId' => 'nullable|exists:sectors,id',
            'referenceNo' => 'required|string|max:50',
            'transactionDate' => 'nullable|date',
            'remarks' => 'nullable|string|max:500',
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
            'quantity.required' => 'Transfer quantity is required',
            'quantity.min' => 'Transfer quantity must be greater than zero',
            'referenceNo.required' => 'Reference number is required',
        ];
    }
}