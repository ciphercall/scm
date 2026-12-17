<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreVendorKpiRequest extends FormRequest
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
            'vendor_id' => 'required|exists:vendors,id',
            'company_id' => 'required|exists:companies,id',
            'year' => 'required|integer|min:2000|max:2100',
            'month' => 'required|integer|min:1|max:12',
           "po_count" => 'required|integer|min:0',
           'grn_count' => 'required|integer|min:0',
           'total_spend' => 'required|numeric|min:0',
           'ontime_delivery_rate' => 'required|numeric|min:0|max:100',
           'avg_lead_days' => 'required|numeric|min:0',
             'qc_pass_rate' => 'required|numeric|min:0|max:100',
           'defect_rate' => 'required|numeric|min:0|max:100',

        ];
    }
}
