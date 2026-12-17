<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreFreightRuleRequest extends FormRequest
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
            // 'ruleCode' => ['required', 'string', 'max:50', Rule::unique('freight_rules', 'ruleCode')->ignore($this->route('freight_rule'))],
            'ruleName' => ['required', 'string', 'max:255'],
            'chargeType' => ['required', 'string', Rule::in(['flat', 'percentage', 'weight_based', 'volume_based', 'per_unit'])],
            'chargeValue' => ['required', 'numeric', 'min:0'],
            'minOrderValue' => ['nullable', 'numeric', 'min:0'],
            'maxWeight' => ['nullable', 'numeric', 'min:0'],
            'vendorId' => ['nullable', 'integer', 'exists:vendors,id'],
            'zoneId' => ['nullable', 'integer', 'exists:zones,id'],
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
            'description' => ['nullable', 'string'],
            'status' => ['nullable', 'string', Rule::in(['active', 'inactive'])],
            'createdBy' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'ruleCode.required' => 'Rule code is required.',
            'ruleName.required' => 'Rule name is required.',
            'chargeType.required' => 'Charge type is required.',
            'chargeValue.required' => 'Charge value is required.',
        ];
    }
}
