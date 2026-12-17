<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMaterialIssueItemRequest extends FormRequest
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
        'requestedQty' => 'required|numeric|min:0.0001',
        'requestItemId' => 'nullable|integer|exists:product_request_items,id',
        'quarantineItemId' => 'nullable|integer|exists:quarantine_items,id',
        'uomId' => 'nullable|integer|exists:units,id',
        'uom' => 'nullable|string',
        'stockId' => 'nullable|integer|exists:stocks,id',
        'batchNo' => 'nullable|string|max:255',
        'lotNo' => 'nullable|string|max:255',
        // Issue sources are always `good` — `used` stock is custodied
        // (in_custody pool) and can never be issued.
        'stockCondition' => 'sometimes|nullable|string|in:good',

        // Serial-tracked products: Auto, or typed serials
        // (newline/comma/semicolon separated string, or an array).
        'serialAuto' => 'sometimes|boolean',
        'serialNo' => 'sometimes|nullable',
    ];
}
}
