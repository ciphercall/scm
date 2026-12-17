<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReserveStockRequest extends FormRequest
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
     */
    public function rules(): array
    {
        return [
            'reservedQty' => 'required|numeric|min:0.0001',
            'documentType' => 'required|string|in:SalesOrder,WorkOrder,MaterialIssue,Transfer',
            'documentId' => 'required|integer',
            'documentNo' => 'required|string|max:50',
            'reservationDate' => 'nullable|date',
            'requiredDate' => 'nullable|date|after_or_equal:reservationDate',
            'expiryDate' => 'nullable|date|after:reservationDate',
            'remarks' => 'nullable|string|max:500',
        ];
    }

    /**
     * Get custom messages for validator errors.
     */
    public function messages(): array
    {
        return [
            'quantity.required' => 'Reservation quantity is required',
            'quantity.min' => 'Reservation quantity must be greater than zero',
            'documentType.required' => 'Document type is required',
            'documentType.in' => 'Invalid document type',
            'documentId.required' => 'Document ID is required',
            'documentNo.required' => 'Document number is required',
            'requiredDate.after_or_equal' => 'Required date must be on or after reservation date',
            'expiryDate.after' => 'Expiry date must be after reservation date',
        ];
    }
}