<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateMaterialIssueRequest extends FormRequest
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
            // 'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'departmentId' => 'nullable|exists:departments,id',
            'projectId' => 'nullable|exists:projects,id',
            // 'vehicleId' => 'nullable|exists:vehicles,id',
            'vehicleId' => 'nullable',
            'flockId' => 'nullable',
            'employeeId' => 'nullable|exists:employees,id',
            'requestedBy' => 'nullable|exists:users,id',
            'createdBy' => 'nullable|exists:users,id',
            'issueDate' => 'required|date',
            'issueType' => 'required|string|max:255',
            'issueTypeId' => 'nullable|integer',
            // Sector issues always restock as `used`; ignored for other issue types.
            'destinationCondition' => 'nullable|string|in:used',
            // 'flockId' => 'nullable|exists:flock_info,id',
            'remarks' => 'nullable|string',
            'requestIds' => 'nullable|array',
            'requestIds.*' => 'integer|exists:product_requests,id',
            'driverId' => 'nullable|integer',
            'mechanicId' => 'nullable|integer',
            'oddoMeter' => 'nullable|integer',
            'problemType' => 'nullable|array',
            'problemType.*' => 'string|max:255',

        ];
    }
}
