<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreCreditNoteRequest extends FormRequest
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
            'vendorId' => 'required|exists:vendors,id',
            'invoiceId' => 'nullable|exists:supplier_invoices,id',
            'companyId' => 'required|exists:companies,id',
            'creditNoteDate' => 'required|date',
            'reason' => 'required|string|in:goods_returned,price_adjustment,quality_issue,quantity_discrepancy, damaged_goods,other',
            'totalAmount' => 'required|numeric|min:0',
            'description' => 'nullable|string',
                        'status' => ['nullable', 'string', Rule::in(['draft', 'confirmed','applied','cancelled'])],
             'attachments' => 'nullable|array',
            'attachments.*' =>  'file|mimes:pdf,doc,docx,zip,jpg,png|max:10240',
        ];
    }
}
