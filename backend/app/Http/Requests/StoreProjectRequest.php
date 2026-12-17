<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreProjectRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true; // set to true if all authenticated users can create
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'projectCode' => 'required|string|max:50|unique:projects,projectCode',
            'projectName' => 'required|string|max:255',
            'projectNameBn' => 'nullable|string|max:255',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'startDate' => 'required|date',
            'endDate' => 'nullable|date|after_or_equal:startDate',
            'budget' => 'nullable|numeric|min:0',
            'spent' => 'nullable|numeric|min:0',
            'description' => 'nullable|string',
            'status' => 'nullable|in:planning,active,on_hold,completed,cancelled',
            'managerId' => 'nullable|exists:employees,id',
        ];
    }

    /**
     * Custom error messages.
     *
     * @return array<string,string>
     */
    public function messages(): array
    {
        return [
            'projectCode.required' => 'Project code is required.',
            'projectCode.unique' => 'Project code must be unique.',
            'projectName.required' => 'Project name is required.',
            'companyId.required' => 'Company is required.',
            'companyId.exists' => 'Company does not exist.',
            'sectorId.required' => 'Sector is required.',
            'sectorId.exists' => 'Sector does not exist.',
            'startDate.required' => 'Start date is required.',
            'startDate.date' => 'Start date must be a valid date.',
            'endDate.date' => 'End date must be a valid date.',
            'endDate.after_or_equal' => 'End date must be after or equal to start date.',
            'managerId.required' => 'Project manager is required.',
            'managerId.exists' => 'Manager does not exist.',
        ];
    }
}