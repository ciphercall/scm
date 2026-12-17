<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreWorkflowStepRequest extends FormRequest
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
            'workflowId' => ['nullable', 'integer', 'exists:workflows,id'],
            'stepOrder' => ['required', 'integer', 'min:1'],
            'stepName' => ['required', 'string', 'max:255'],
            'approverType' => ['required', 'string', Rule::in([
                'role', 'user', 'department_head', 'sector_head', 'manager', 'custom',
            ])],
            'roleId' => ['nullable', 'integer', 'exists:roles,id', 'required_if:approverType,role'],
            'userId' => ['nullable', 'integer', 'exists:users,id', 'required_if:approverType,user,custom'],
            'departmentId' => ['nullable', 'integer', 'exists:departments,id', 'required_if:approverType,department_head'],
            'sectorId' => ['nullable', 'integer', 'exists:sectors,id', 'required_if:approverType,sector_head'],
            'sectorId' => ['nullable', 'integer', 'exists:sectors,id', 'required_if:approverType,manager'],
            'categoryId' => ['nullable', 'integer', 'exists:categories,id'],
            'amountThreshold' => ['nullable', 'numeric', 'min:0'],
            'amountCeiling' => ['nullable', 'numeric', 'min:0'],
            'canSkip' => ['nullable', 'boolean'],
            'requiresComment' => ['nullable', 'boolean'],
            'timeoutHours' => ['nullable', 'integer', 'min:1'],
            'escalateToUserId' => ['nullable', 'integer', 'exists:users,id'],
            'isActive' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'workflowId.required' => 'Workflow is required.',
            'stepOrder.required' => 'Step order is required.',
            'stepName.required' => 'Step name is required.',
            'approverType.required' => 'Approver type is required.',
        ];
    }
}
