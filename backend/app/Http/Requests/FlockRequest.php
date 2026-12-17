<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class FlockRequest extends FormRequest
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
            'flockName' => 'required|string|max:100',
            'flockType' => 'nullable|string|max:50',
            'breed' => 'nullable|string|max:100',
            'origin' => 'nullable|string|max:100',
            'startDate' => 'required|date',
            'sectorId' => 'required|exists:sectors,id',
            'male' => 'nullable|numeric|min:0',
            'female' => 'nullable|numeric|min:0',
            'priceM' => 'nullable|numeric|min:0',
            'priceF' => 'nullable|numeric|min:0',
            'chicksType' => 'nullable|string|max:100',
            'others' => 'nullable|string',
            'note' => 'nullable|string',
        ];
    }
}
