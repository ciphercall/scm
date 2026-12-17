<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class VendorSearchRequest extends FormRequest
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
            'company_id' => 'required|exists:companies,id',
            'name' => 'nullable|string|max:255',
            'display_name' => 'nullable|string|max:255',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:20',
            'vat_no' => 'nullable|string|max:50',
            'trade_license_no' => 'nullable|string|max:50',
            'status' => 'nullable|string|in:active,inactive',
             'vendor_code' => 'nullable|string|max:100|unique:vendors,vendor_code,' . $this->route('vendor'),
             'legal_name' => 'nullable|string|max:255',
             'vendor_category' => 'nullable|string|max:100',
             'vendor_type' => 'nullable|string|max:100',
        ];
    }
}
