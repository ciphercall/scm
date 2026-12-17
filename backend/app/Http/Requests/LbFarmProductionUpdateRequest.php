<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class LbFarmProductionUpdateRequest extends FormRequest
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
            'sectorId' => 'required|integer|exists:sectors,id',

            'batchNo' => 'required|string|max:255',

            'productId' => 'required|integer|exists:products,id',

            'qty' => 'required|numeric|min:1',

            'productionDate' => 'required|date', // Ensure the date is required
            'note' => 'nullable|string|max:500', // Optional note, limited to 500 characters values
        ];
    }
}