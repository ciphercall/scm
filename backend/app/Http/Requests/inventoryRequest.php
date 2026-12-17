<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class inventoryRequest extends FormRequest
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
            'unitId' => 'required|integer|exists:units,id',
            'productId' => 'required|integer|exists:products,id',
            'companyId' => 'nullable|integer|exists:companies,id',
            'quantity' => 'required|numeric|min:0',
            'sales_endpoint_id' => 'nullable|integer|exists:sales_endpoints,id',
            'date' => 'required|date',
            'crBy' => 'nullable|integer',

        ];
    }
}
