<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class SectorRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     *
     * @return bool
     */
    public function authorize()
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $companyId = $this->input('companyId');
        if ($companyId === '' || $companyId === null) {
            $this->merge(['companyId' => null]);
        }
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array
     */
    public function rules()
    {
        return [
            'name' => 'required|string|max:255',
            'sectorCode' => [
                'nullable',
                'integer',
                Rule::unique('sectors', 'sectorCode')->ignore($this->route('sector')),
            ],
            'companyId' => [
                'nullable',
                Rule::exists('companies', 'id'),
            ],
            'description' => 'nullable|string|max:500',
            'isFarm' => 'nullable',
            'feedDepotCost' => 'nullable',
            'chicksDepotCost' => 'nullable',
            'sectorType' => 'nullable',
            'inchargeName' => 'nullable',
            'inchargePhone' => 'nullable',
            'inchargeAddress' => 'nullable',
            'storeType' => 'nullable',
            'status' => 'nullable|string|max:255',
            'isMainInventory' => 'nullable|boolean',
        ];
    }

    /**
     * Pivot sync and main-inventory rules require a company when flagged as main.
     */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            if ($this->boolean('isMainInventory') && ! $this->filled('companyId')) {
                $validator->errors()->add(
                    'companyId',
                    'A company is required when this sector is marked as main inventory.',
                );
            }
        });
    }
}