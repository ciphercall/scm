<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreTransferRequest extends FormRequest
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
            'requestedBy' => 'required|exists:users,id',
            'createdBy' => 'required|exists:users,id',
            'fromSectorId' => 'required|exists:sectors,id',
            'toSectorId' => 'required|exists:sectors,id|different:fromSectorId',
            'transferDate' => 'required|date',
            'transferType' => 'required|in:sector_to_sector,branch_transfer',
            // 'loadBy' => 'nullable|integer|exists:users,id',
            'loadBy' => 'nullable',
            'labourBill' => 'nullable|numeric|min:0',
            // 'labourGroupId' => 'nullable|integer|exists:labour_groups,id',
            'labourGroupId' => 'nullable',
            'transportType' => 'nullable|string|max:100',
            'vehicleNo' => 'nullable|string|max:100',
            'driverName' => 'nullable|string|max:150',
            'accountHeadId' => 'nullable|integer|exists:account_ledger_name,id',
            'requestId' => 'nullable|integer|exists:product_requests,id',
            'quarantineId' => 'nullable|integer|exists:quarantine_entries,id', // Adjust table name if different            
            'remarks' => 'nullable|string',
        ];
    }
}
