<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;


class UpdateMaterialReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'companyId' => 'required|integer|exists:companies,id',
            'sectorId' => 'required|integer|exists:sectors,id',
            'issueId' => 'nullable|integer|exists:material_issues,id',

            // Full multi-issue selection — see StoreMaterialReturnRequest
            // for why this is separate from issueId.
            'issueIds' => 'sometimes|array',
            'issueIds.*' => 'integer|exists:material_issues,id',

            'departmentId' => 'nullable|integer|exists:departments,id',
            'projectId' => 'nullable|integer|exists:projects,id',
            'returnedBy' => 'required|integer|exists:users,id',
            'createdBy' => 'required|integer|exists:users,id',

            'returnDate' => 'required|date',
        'returnTypeId' => 'nullable|integer',
        'flockId' => 'nullable|integer|exists:flock_info,id',
        'vehicleId' => [
            'nullable',
            'integer',
            Rule::exists('vehicles', 'externalTransportId')
                ->where('companyId', $this->input('companyId')),
        ],
        'employeeId' => 'nullable|integer|exists:employees,id',
            'returnType' => 'nullable|in:excess_return,defective_return,project_completion,other',
            'returnReason' => 'nullable|string|max:255',
            'remarks' => 'nullable|string|max:500',

            'status' => 'nullable|in:draft,pending_inspection,inspected,accepted,partially_accepted,rejected,completed,cancelled',
        ];
    }
}
