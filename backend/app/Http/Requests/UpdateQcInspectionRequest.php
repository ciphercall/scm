<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateQcInspectionRequest extends FormRequest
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
            'remarks' => 'nullable|string',
            'assignedTo' => 'nullable|exists:users,id',
            'photos'   => 'nullable|array', 
            'photos.*' => 'image|mimes:jpeg,png,jpg,gif|max:10240',
            'documents'   => 'nullable|array',
            'documents.*' => 'file|mimes:pdf,doc,docx,zip|max:10240',
            'details'                         => 'nullable|array',
            'details.*.id'                    => 'nullable|exists:qc_inspection_details,id',
            'details.*.moisture'              => 'nullable|numeric|min:0',
            'details.*.image'                 => 'nullable|image|mimes:jpeg,png,jpg,gif|max:10240',
            'details.*.deductionType'         => 'nullable|in:flat,percentage',
            'details.*.deductionQtyFlat'      => 'nullable|numeric|min:0',
            'details.*.deductionQtyPercentage'=> 'nullable|numeric|min:0|max:100',
        ];
    }
}