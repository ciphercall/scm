<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePutawayRequest extends FormRequest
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
            'grnId' => 'required|exists:goods_receive_notes,id',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'putawayDate' => 'required|date',
            'status' => 'nullable|in:pending,in_progress,completed,cancelled',
            'createdBy' => 'nullable|exists:users,id',
            'items' => ['required', 'array', 'min:1'],
            'items.*.grnItemId' => ['required', 'exists:grn_items,id'],
            'items.*.productId' => ['required', 'exists:products,id'],
            'items.*.qcInspectionId' => ['nullable', 'exists:qc_inspections,id'],
            'items.*.quantity' => ['required', 'numeric', 'min:0.0001'],
            'items.*.uom' => ['nullable', 'string'],
            'items.*.batchNo' => ['nullable', 'string'],
            'items.*.lotNo' => ['nullable', 'string'],
            'items.*.serialNo' => ['nullable', 'string'],
            'items.*.expiryDate' => ['nullable', 'date'],
        ];
    }
}
