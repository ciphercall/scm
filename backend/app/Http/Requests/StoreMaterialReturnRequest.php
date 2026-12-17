<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreMaterialReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            // 'returnNo' => 'required|string|max:100|unique:material_returns,returnNo',

            'companyId' => 'required|integer|exists:companies,id',
            'sectorId' => 'required|integer|exists:sectors,id',
            'issueId' => 'nullable|integer|exists:material_issues,id',

            // Full multi-issue selection (this return can be built from
            // several issues at once). issueId above stays the primary/
            // first one for backward compat; the service syncs the full
            // set from this into the material_return_issues pivot.
            'issueIds' => 'sometimes|array',
            'issueIds.*' => 'integer|exists:material_issues,id',

            'departmentId' => 'nullable|integer|exists:departments,id',
            'projectId' => 'nullable|integer|exists:projects,id',
            'returnedBy' => 'required|integer|exists:users,id',
            'createdBy' => 'required|integer|exists:users,id',

            'returnDate' => 'required|date',
            'returnTypeId' => 'nullable|integer', 
            'flockId' => 'nullable|integer|exists:flock_info,id', // assuming a flocks table exists
            'vehicleId' => [
                'nullable',
                'integer',
                Rule::exists('vehicles', 'externalTransportId')
                    ->where('companyId', $this->input('companyId')),
            ],// assuming a vehicles table exists
            'employeeId' => 'nullable|integer|exists:employees,id', // assuming an employees table exists
            'returnType' => 'nullable|in:excess_return,defective_return,project_completion,other',
            'returnReason' => 'nullable|string|max:255',
            'remarks' => 'nullable|string|max:500',

            'status' => 'nullable|in:draft,pending_inspection,inspected,accepted,partially_accepted,rejected,completed,cancelled',

            // Items array validation
            // 'items' => 'required|array|min:1',

            // 'items.*.productId' => 'required|integer|exists:products,id',
            // 'items.*.issuedQty' => 'required|numeric|min:0',
            // 'items.*.returnQty' => 'required|numeric|min:0',
            // 'items.*.acceptedQty' => 'nullable|numeric|min:0',
            // 'items.*.rejectedQty' => 'nullable|numeric|min:0',
            // 'items.*.unitPrice' => 'required|numeric|min:0',
            // 'items.*.total' => 'nullable|numeric|min:0',
            // 'items.*.remarks' => 'nullable|string|max:255',
        ];
    }
}
