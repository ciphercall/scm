<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreTaxRuleRequest extends FormRequest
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
            // 'taxCode' => ['required', 'string', 'max:50', Rule::unique('tax_rules', 'taxCode')->ignore($this->route('tax_rule'))],
            'taxName' => ['required', 'string', 'max:255'],
            'taxNameBn' => ['nullable', 'string', 'max:255'],
            'taxType' => ['required', 'string', Rule::in(['vat', 'income_tax', 'customs', 'ait', 'excise', 'other'])],
            'rate' => ['required', 'numeric', 'min:0'],
            'isInclusive' => ['nullable', 'boolean'],
            'categoryId' => ['nullable', 'integer', 'exists:categories,id'],
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
            'effectiveFrom' => ['required', 'date'],
            'effectiveTo' => ['nullable', 'date', 'after_or_equal:effectiveFrom'],
            'description' => ['nullable', 'string'],
            'status' => ['nullable', 'string', Rule::in(['active', 'inactive'])],
            'createdBy' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'taxCode.required' => 'Tax code is required.',
            'taxName.required' => 'Tax name is required.',
            'taxType.required' => 'Tax type is required.',
            'rate.required' => 'Tax rate is required.',
        ];
    }
}
