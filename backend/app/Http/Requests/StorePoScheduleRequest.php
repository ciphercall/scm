<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePoScheduleRequest extends FormRequest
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
            'poItemId' => 'nullable|exists:purchase_order_items,id',
            'sectorId' => 'nullable|integer|exists:sectors,id',
            'scheduleNo' => 'required|integer|min:1',
            'scheduledDate' => 'required|date',
            'scheduledQty' => 'required|numeric|min:0.0001',
            'remarks' => 'nullable|string',
        ];
    }
}

