<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class StoreQcParameterRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'parameterName' => 'required|string|max:255',
            'parameterNameBn' => 'nullable|string|max:255',

            'categoryId' => 'nullable|exists:categories,id',

            // Multi products
            'productIds' => 'nullable|array|min:1',
            'productIds.*' => 'required|integer|distinct|exists:products,id',

            'dataType' => 'required|in:boolean,numeric,text,select,range',
            'options' => 'nullable|array',
            'minValue' => 'nullable|numeric',
            'maxValue' => 'nullable|numeric',
            'unit' => 'nullable|string|max:50',
            'tolerance' => 'nullable|numeric|min:0',
            'isMandatory' => 'nullable|boolean',
            'failOnOutOfRange' => 'nullable|boolean',
            'displayOrder' => 'nullable|integer|min:0',
            'isActive' => 'nullable|boolean',
            'createdBy' => 'nullable|exists:users,id',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {

            $categoryId = $this->input('categoryId');
            $productIds = $this->input('productIds', []);

            $hasCategory =
                $categoryId !== null &&
                $categoryId !== '';

            $hasProducts =
                is_array($productIds) &&
                count($productIds) > 0;

            // Either category OR products
            if ($hasCategory && $hasProducts) {
                $v->errors()->add(
                    'scope',
                    'A QC parameter must target either a category or products, not both.'
                );
            }

            if (!$hasCategory && !$hasProducts) {
                $v->errors()->add(
                    'scope',
                    'A QC parameter must target either a category or at least one product.'
                );
            }
        });
    }

    public function messages(): array
    {
        return [
            'parameterName.required' => 'Parameter name is required.',
            'dataType.required' => 'Data type is required.',

            'productIds.array' => 'Products must be an array.',
            'productIds.min' => 'Please select at least one product.',
            'productIds.*.exists' => 'One or more selected products are invalid.',
            'productIds.*.distinct' => 'Duplicate products are not allowed.',
        ];
    }
}