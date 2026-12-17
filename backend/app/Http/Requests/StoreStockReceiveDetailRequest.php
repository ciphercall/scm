<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreStockReceiveDetailRequest extends FormRequest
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
            'transferItemId' => 'required|integer|exists:stock_transfer_items,id',
            'receiveQty' => 'required|numeric|min:0',
            'conversionFactor' => 'nullable|numeric|gt:0',
            'uomId' => 'nullable|exists:units,id',
            'expiredDate' => 'nullable|date',
            'batchNo' => 'nullable|string|max:255',
            'lotNo' => 'nullable|string|max:255',
            'note' => 'nullable|string',
            'unitCost' => 'nullable|numeric|min:0',
        ];
    }
}