<?php

namespace App\Http\Requests;

use App\Models\Product;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreGrnItemRequest extends FormRequest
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
            'poItemId' => 'required|exists:purchase_order_items,id',
            'productId' => 'required|exists:products,id',
            'weightScaleId' => 'nullable|integer',
            'orderedQty' => 'required|numeric|min:0',
            'receivedQty' => 'required|numeric|min:0',
            'unitPrice' => 'required|numeric|min:0',
            'uomId' => 'nullable|integer|exists:units,id',
            'uom' => 'nullable|string|max:100',
            'batchNo' => 'nullable|string|max:100',
            'serialNo' => 'nullable|string|max:500',
            'expiryDate' => 'nullable|date',
            'remarks' => 'nullable|string',
        ];
    }

    /**
     * Configure the validator instance.
     */
    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $productId = $this->input('productId');
            if (!$productId) {
                return;
            }

            $product = Product::find($productId);
            if (!$product) {
                return;
            }

            // Check batch tracking requirement
            if ($product->hasBatchTracking && !$this->input('batchNo')) {
                $validator->errors()->add('batchNo', 'Batch number is required for this product.');
            }

            // Check serial tracking requirement
            if ($product->hasSerialTracking && !$this->input('serialNo')) {
                $validator->errors()->add('serialNo', 'Serial number is required for this product.');
            }

            // Check expiry tracking requirement
            if ($product->hasExpiryTracking && !$this->input('expiryDate')) {
                $validator->errors()->add('expiryDate', 'Expiry date is required for this product.');
            }
        });
    }
}
