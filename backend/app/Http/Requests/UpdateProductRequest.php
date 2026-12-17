<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateProductRequest extends FormRequest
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
            'requestType' => 'required|in:consumption,production,repair,capex,maintenance,project,vehicle_maintenance,transport,other',
            'vehicleId' => 'nullable|integer|required_if:requestType,vehicle_maintenance,transport',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'toSectorId' => 'nullable|exists:sectors,id',
            'departmentId' => 'nullable|exists:departments,id',
            'projectId' => 'nullable|exists:projects,id',
            'priority' => 'required|in:low,medium,high,urgent',
            'requiredDate' => 'required|date|after:today',
            'reason' => 'nullable|string|max:1000',
            'justification' => 'nullable|string|max:2000',
            'budgetLimit' => 'nullable|numeric|min:0',
            'attachments' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.requestedQty' => 'required|numeric|min:0.0001',
            'items.*.estimatedUnitPrice' => 'nullable|numeric|min:0',
            'items.*.specifications' => 'nullable|string|max:500',
            'items.*.remarks' => 'nullable|string|max:500',
        ];
    }
}