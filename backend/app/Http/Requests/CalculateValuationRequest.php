<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CalculateValuationRequest extends FormRequest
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
            'productId' => 'required|exists:products,id',
            'sectorId' => 'required|exists:sectors,id',
            'method' => 'nullable|in:fifo,lifo,weighted_average,standard,specific',
            'date' => 'nullable|date',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'productId.required' => 'Product is required',
            'productId.exists' => 'Invalid product',
            'sectorId.required' => 'Sector is required',
            'sectorId.exists' => 'Invalid sector',
            'method.in' => 'Invalid valuation method',
        ];
    }
}