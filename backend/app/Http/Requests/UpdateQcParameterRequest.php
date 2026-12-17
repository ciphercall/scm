<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class UpdateQcParameterRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Update rules — same shape as Store, but every field is optional (`sometimes`).
     * The scope-xor check still applies: when either categoryId or productId is included
     * in the payload, exactly one of them must end up non-null on the resulting record.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'parameterName' => 'sometimes|required|string|max:255',
            'parameterNameBn' => 'sometimes|nullable|string|max:255',
            'categoryId' => 'sometimes|nullable|exists:categories,id',
            'productId' => 'sometimes|nullable|exists:products,id',
            'dataType' => 'sometimes|required|in:boolean,numeric,text,select,range',
            'options' => 'sometimes|nullable|array',
            'minValue' => 'sometimes|nullable|numeric',
            'maxValue' => 'sometimes|nullable|numeric',
            'unit' => 'sometimes|nullable|string|max:50',
            'tolerance' => 'sometimes|nullable|numeric|min:0',
            'isMandatory' => 'sometimes|nullable|boolean',
            'failOnOutOfRange' => 'sometimes|nullable|boolean',
            'displayOrder' => 'sometimes|nullable|integer|min:0',
            'isActive' => 'sometimes|nullable|boolean',
            'createdBy' => 'sometimes|nullable|exists:users,id',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            // Only enforce the xor check when the caller actually touched either field;
            // otherwise the existing (already-valid) scope on the record is preserved.
            if (!$this->has('categoryId') && !$this->has('productId')) {
                return;
            }

            $existing = $this->route('qc_parameter');
            $categoryId = $this->has('categoryId') ? $this->input('categoryId') : $existing?->categoryId;
            $productId = $this->has('productId') ? $this->input('productId') : $existing?->productId;

            $hasCategory = $categoryId !== null && $categoryId !== '';
            $hasProduct = $productId !== null && $productId !== '';

            if ($hasCategory && $hasProduct) {
                $v->errors()->add('scope', 'A QC parameter must target either a category or a product, not both.');
            } elseif (!$hasCategory && !$hasProduct) {
                $v->errors()->add('scope', 'A QC parameter must target either a category or a product.');
            }
        });
    }

    public function messages(): array
    {
        return [
            'parameterName.required' => 'Parameter name is required.',
            'dataType.required' => 'Data type is required.',
        ];
    }
}
