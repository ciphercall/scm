<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ProductRequest extends FormRequest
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
        $isUpdate = $this->isMethod('PUT') || $this->isMethod('PATCH');
        $brandRulesPrefix = $isUpdate ? 'sometimes|' : '';

        return [
            'productName' => $isUpdate ? 'sometimes|nullable|string|max:255' : 'required|string|max:255',
            'productType' => $isUpdate ? 'sometimes|nullable|string|max:255' : 'nullable|string|max:255',
            'sn' => 'nullable',
            'qrCode' => 'nullable',
            'batchNo' => 'nullable',
            'categoryId' => $isUpdate ? 'sometimes|nullable|exists:categories,id' : 'required|exists:categories,id',
            'brand' => $brandRulesPrefix . 'nullable|string|max:255',
            'brandId' => $brandRulesPrefix . 'nullable|exists:brands,id',
            'variant' => 'nullable|string|max:255',
            'barcode' => 'nullable|string|max:255',
            'defaultBatchNo' => 'nullable|string|max:255',
            'hasBatchTracking' => 'nullable|boolean',
            'hasExpiryTracking' => 'nullable|boolean',
            'hasSerialTracking' => 'nullable|boolean',
            'shelfLifeDays' => 'nullable|integer|min:0',
            'reorderLevel' => 'nullable|integer|min:0',
            'minQuantity' => 'nullable|integer|min:0',
            'maxQuantity' => 'nullable|integer|min:0',
            'overHeadCost' => 'nullable|numeric|min:0',
            'safetyStock' => 'nullable|integer|min:0',
            'leadTimeDays' => 'nullable|integer|min:0',
            'qcRequired' => 'nullable|boolean',
            'qcParameters' => 'nullable|array',
            'qcSamplingMethod' => 'nullable|in:full,random,aql,skip_lot',
            'storageCondition' => 'nullable|string|max:255',
            'storageTemp' => 'nullable|numeric',
            'handlingInstructions' => 'nullable|string|max:255',
            'warrantyMonths' => 'nullable|integer|min:0',
            'warrantyPolicy' => 'nullable|array',
            'hasWarranty' => 'nullable|boolean',
            'weight' => 'nullable|numeric',
            'weightUnit' => 'nullable|string|max:10',
            'length' => 'nullable|numeric',
            'width' => 'nullable|numeric',
            'height' => 'nullable|numeric',
            'dimensionUnit' => 'nullable|string|max:10',
            'costingMethod' => 'nullable|in:fifo,lifo,average,specific',
            'lastPurchasePrice' => 'nullable|numeric|min:0',
            'averagePurchasePrice' => 'nullable|numeric|min:0',
            'abcClass' => 'nullable|in:A,B,C',
            'isConsumable' => 'nullable|boolean',
            'isAsset' => 'nullable|boolean',
            'isService' => 'nullable|boolean',
            'preferredVendorId' => 'nullable|exists:vendors,id',
            'basePrice' => $isUpdate ? 'sometimes|nullable|numeric|min:0' : 'required|numeric|min:0',
            'sizeOrWeight' => 'nullable',
            'shortName' => 'nullable',
            'oldProductId' => 'nullable|string|max:255',
            'productForm' => 'nullable',
            'warranty' => 'nullable',
            'minStock' => 'nullable',
            'description' => 'nullable|string|max:500',
            'status' => 'nullable|string|max:255',
            'isRawMaterial' => 'nullable|boolean',
            'isScaleable' => 'nullable|boolean',
            'isForeign' => 'nullable|boolean',
            'isPersonal' => 'nullable|boolean',
            'multiImage' => ['nullable', 'array', 'max:2'],
            'multiImage.*' => ['image', 'mimes:jpg,jpeg,png,webp'],
        ];
    }
}