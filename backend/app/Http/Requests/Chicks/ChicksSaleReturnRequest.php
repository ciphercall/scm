<?php

namespace App\Http\Requests\Chicks;

use Illuminate\Foundation\Http\FormRequest;

class ChicksSaleReturnRequest extends FormRequest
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
            'returnType' => 'nullable',
            'reasonSummary' => 'nullable',
            'invoiceDate' => 'date|max:55',
            'returnDate' => 'date|max:55',
            'totalReturnQty' => 'nullable',
            'totalReturnAmount' => 'nullable',
            'detectionAmount' => 'nullable',
            'remarks' => 'nullable|string|max:500',
            'status' => 'nullable|string|max:255',
        ];
    }
}