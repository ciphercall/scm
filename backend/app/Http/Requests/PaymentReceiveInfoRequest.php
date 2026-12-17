<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class PaymentReceiveInfoRequest extends FormRequest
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
        'payments' => 'required|array|min:1',

        'payments.*.companyId' => 'required|integer|exists:companies,id',
        'payments.*.recType' => 'required|in:1,2,3',
        'payments.*.receiverId' => 'required|integer',
        'payments.*.amount' => 'required|numeric|min:0.01',
        'payments.*.recDate' => 'required|date',
        'payments.*.invoiceType' => 'required|in:1,2',

        'payments.*.paymentType' => 'nullable|integer',
        'payments.*.paymentMode' => 'nullable|integer',
        'payments.*.paymentFor' => 'nullable|integer',

        'payments.*.note' => 'nullable|string|max:500',
        'payments.*.checkNo' => 'nullable|string|max:50',
        'payments.*.checkDate' => 'nullable|date',
        'payments.*.trxId' => 'nullable|string|max:50',
        'payments.*.ref' => 'nullable|string|max:50',
    ];
}
    
}