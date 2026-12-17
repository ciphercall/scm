<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ConfirmPutawayItemRequest extends FormRequest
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
             'stockId' => 'nullable',
             'productId' => 'required|exists:products,id',
             'grnItemId' => 'required|exists:grn_items,id',
             'qcInspectionId' => 'nullable|exists:qc_inspections,id',
             'putwayId' => 'required|exists:putaways,id',
             'quantity' => 'required|numeric|min:1',
             'putawayQty' => 'required|numeric',
        ];
    }
}

