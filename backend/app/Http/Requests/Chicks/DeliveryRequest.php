<?php

namespace App\Http\Requests\Chicks;

use Illuminate\Foundation\Http\FormRequest;

class DeliveryRequest extends FormRequest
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
            'isOurEmployee' => 'nullable',
            'outDriverInfo' => 'nullable',
            'isOutDriver' => 'nullable',
            'invoiceDate' => 'date|max:55',
            'deliveryDate' => 'date|max:55',
            'receiverType' => 'nullable',
            'recName' => 'nullable',
            'recPhone' => 'nullable',
            'dAddress' => 'nullable',
            'hNote' => 'nullable|string|max:500',
            'note' => 'nullable|string|max:500',
            'status' => 'nullable|string|max:255',
        ];
    }
}