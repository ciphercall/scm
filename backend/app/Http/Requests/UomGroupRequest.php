<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UomGroupRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => 'required|string|max:100',
            'code' => 'nullable|string|max:50',
            'referenceUnitId' => 'required|integer|exists:units,id',
            'companyId' => 'nullable|integer|exists:companies,id',
            'note' => 'nullable|string',
            'status' => 'nullable|string|in:active,inactive',
            'units' => 'required|array|min:1',
            'units.*.unitId' => 'required_with:units|integer|exists:units,id',
            'units.*.conversionFactorToReference' => 'required_with:units|numeric|min:0.000001',
            'units.*.isActive' => 'nullable|boolean',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $unitIds = collect($this->input('units', []))
                ->pluck('unitId')
                ->filter()
                ->map(fn ($id) => (int) $id);

            if ($unitIds->count() !== $unitIds->unique()->count()) {
                $validator->errors()->add('units', 'Duplicate units are not allowed in a group.');
            }
        });
    }
}
