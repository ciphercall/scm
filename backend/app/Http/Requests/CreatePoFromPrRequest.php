<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreatePoFromPrRequest extends FormRequest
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
            'prId' => 'required|exists:purchase_requisitions,id',
            'vendorId' => 'required|exists:vendors,id',
            'poConcernPerson' => 'nullable|integer|exists:employees,id',
            'poDate' => 'required|date',
            'expectedDeliveryDate' => 'required|date|after_or_equal:poDate',

            'deliveryAddress' => 'nullable|string',
            'isMultiDelivery' => ['nullable', 'boolean'],
            'deliverySchedules' => ['nullable', 'array'],
            'deliverySchedules.*.poItemId' => ['nullable', 'integer'],
            'deliverySchedules.*.productId' => ['nullable', 'integer', 'exists:products,id'],
            'deliverySchedules.*.itemIndex' => ['nullable', 'integer', 'min:0'],
            'deliverySchedules.*.sectorId' => ['nullable', 'integer', 'exists:sectors,id'],
            'deliverySchedules.*.scheduleNo' => ['nullable'],
            'deliverySchedules.*.scheduledQty' => ['nullable', 'numeric'],
            'deliverySchedules.*.scheduledDate' => ['nullable', 'date'],
            'deliverySchedules.*.deliveryNoteNo' => ['nullable', 'string'],
            'deliverySchedules.*.vehicleNo' => ['nullable', 'string'],
            'deliverySchedules.*.driverName' => ['nullable', 'string'],
            'deliverySchedules.*.driverPhone' => ['nullable', 'string'],
            'deliverySchedules.*.remarks' => ['nullable', 'string'],
            'note' => 'nullable|string',
        ];
    }
}