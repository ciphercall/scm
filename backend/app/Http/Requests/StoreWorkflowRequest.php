<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreWorkflowRequest extends FormRequest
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
            'workflowCode' => ['required', 'string', 'max:50', Rule::unique('workflows', 'workflowCode')->ignore($this->route('workflow'))],
            'workflowName' => ['required', 'string', 'max:255'],
            'documentType' => ['required', 'string', Rule::in([
                'product_request',
                'purchase_requisition',
                'rfq',
                'purchase_order',
                'grn',
                'qc',
                'payment',
                'transfer',
                'wastage',
                'disposal',
                'material_issue',
                'material_return',
                'stock_adjustment',
                'vendor_return',
            ])],
            'companyId' => ['nullable', 'integer', 'exists:companies,id'],
            'description' => ['nullable', 'string'],
            'isActive' => ['nullable', 'boolean'],
            'createdBy' => ['nullable', 'integer', 'exists:users,id'],
            'steps' => ['nullable', 'array'],
            'steps.*.stepOrder' => ['required_with:steps', 'integer', 'min:1'],
            'steps.*.stepName' => ['required_with:steps', 'string', 'max:255'],
            'steps.*.approverType' => ['required_with:steps', 'string', Rule::in([
                'role', 'user', 'department_head', 'sector_head', 'manager', 'custom',
            ])],
            'steps.*.roleId' => ['nullable', 'integer', 'exists:roles,id', 'required_if:steps.*.approverType,role'],
            'steps.*.userId' => ['nullable', 'integer', 'exists:users,id', 'required_if:steps.*.approverType,user,custom'],
            'steps.*.departmentId' => ['nullable', 'integer', 'exists:departments,id', 'required_if:steps.*.approverType,department_head'],
            'steps.*.sectorId' => ['nullable', 'integer', 'exists:sectors,id', 'required_if:steps.*.approverType,sector_head'],
            'steps.*.sectorId' => ['nullable', 'integer', 'exists:sectors,id', 'required_if:steps.*.approverType,manager'],
            'steps.*.categoryId' => ['nullable', 'integer', 'exists:categories,id'],
            'steps.*.amountThreshold' => ['nullable', 'numeric', 'min:0'],
            'steps.*.amountCeiling' => ['nullable', 'numeric', 'min:0'],
            'steps.*.canSkip' => ['nullable', 'boolean'],
            'steps.*.requiresComment' => ['nullable', 'boolean'],
            'steps.*.timeoutHours' => ['nullable', 'integer', 'min:1'],
            'steps.*.escalateToUserId' => ['nullable', 'integer', 'exists:users,id'],
            'steps.*.isActive' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'workflowCode.required' => 'Workflow code is required.',
            'workflowName.required' => 'Workflow name is required.',
            'documentType.required' => 'Document type is required.',
            'documentType.in' => 'Document type is invalid.',
        ];
    }
}
