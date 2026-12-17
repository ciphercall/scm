<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreTransferItemRequest extends FormRequest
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
            'productId' => 'required|exists:products,id',
            'requestItemId' => 'nullable|exists:product_request_items,id',
            'quarantineItemId' => 'nullable|exists:quarantine_items,id', 
            'requestedQty' => 'required|numeric|min:0.0001',
            'transferFor' => 'nullable|string|max:100|in:production,maintenance,cleaning_purpose,construction,project,sales,other',
            'uomId' => 'nullable|integer|exists:units,id',
            'uom' => 'nullable|string',
            'batchNo' => 'nullable|string|max:100',
            'lotNo' => 'nullable|string|max:100',
            // Used stock is always custodied (in_custody) and cannot be a
            // transfer source — only `good` is dispatchable.
            'requestedStockCondition' => 'nullable|string|in:good',
        ];
    }
}
