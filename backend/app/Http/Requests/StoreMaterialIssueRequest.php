<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMaterialIssueRequest extends FormRequest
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
    // public function rules(): array
    // {
    //     return [
    //         // 'companyId' => 'required|exists:companies,id',
    //         'sectorId' => 'required|exists:sectors,id',
    //         'departmentId' => 'nullable|exists:departments,id',
    //         'projectId' => 'nullable|exists:projects,id',
    //         'issueTypeId' => 'nullable|integer',
    //         'flockId' => 'nullable|exists:flock_info,id',
    //         'requestedBy' => 'nullable|exists:users,id',
    //         'createdBy' => 'nullable|exists:users,id',
    //         'issueDate' => 'required|date',
    //         'issueType' => 'required|string|max:255',
    //     ];
    // }

   public function rules(): array
{


    $rules = [
        'sectorId'  => 'required|exists:sectors,id',
        'issueDate' => 'required|date',
        'issueType' => 'required|string|in:sector,department,project,flock,employee,vehicle',
        // Sector issues always restock as `used` (sector-custodied stock).
        // The UI no longer offers a `good` restock option.
        'destinationCondition' => 'nullable|string|in:used',
        'createdBy' => 'nullable|exists:users,id',
        'remarks'   => 'nullable|string',
        'requestIds' => 'nullable|array',
        'requestIds.*' => 'integer|exists:product_requests,id',
        'driverId' => 'nullable|integer',
        'mechanicId' => 'nullable|integer',
        'oddoMeter' => 'nullable|integer',
        'problemType' => 'nullable|array',
        'problemType.*' => 'string|max:255',
        'quarantineEntryIds' => 'nullable|array',
        'quarantineEntryIds.*' => 'integer|exists:quarantine_entries,id',

    ];

    $issueTypeMap = [
        'sector'     => 'sectors,id',
        'department' => 'departments,id',
        'project'    => 'projects,id',
        // 'flock'      => 'flock_info,id',
        // 'employee'   => 'employees,id',
        // 'vehicle'    => 'vehicles,id',
    ];

    if ($type = $this->input('issueType')) {
        if (isset($issueTypeMap[$type])) {
            $rules['issueTypeId'] = 'required|exists:' . $issueTypeMap[$type];
        } else {
            $rules['issueTypeId'] = 'required|integer';
        }
    } else {
        $rules['issueTypeId'] = 'required|integer';
    }

    return $rules;
}
}
