<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProjectRequest extends FormRequest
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
        $projectId = $this->route('project')?->id ?? $this->route('projectId') ?? $this->route('id');

        return [
            'projectCode' => 'required|string|max:50|unique:projects,projectCode,' . $projectId,
            'projectName' => 'required|string|max:255',
            'projectNameBn' => 'nullable|string|max:255',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'startDate' => 'nullable|date',
            'endDate' => 'nullable|date|after_or_equal:startDate',
            'budget' => 'nullable|numeric|min:0',
            'spent' => 'nullable|numeric|min:0',
            'description' => 'nullable|string',
            'status' => 'nullable|in:planning,active,on_hold,completed,cancelled',
            'managerId' => 'nullable|exists:employees,id',
        ];
    }
}
