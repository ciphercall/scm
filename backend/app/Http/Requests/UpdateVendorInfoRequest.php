<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateVendorInfoRequest extends FormRequest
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
        'contact_name' => 'required|string',
        'role' => 'required|in:sales,accounts,manager,support',
        'is_default' => 'boolean',
        'bank_name' => 'required|string',
        'branch_name' => 'nullable|string',
        'account_name' => 'required|string',
        'account_no' => 'required|string',
        'routing_no' => 'nullable|string',
        'swift_code' => 'nullable|string',
        'address_line1' => 'nullable|string',
        'city' => 'nullable|string',
        'district' => 'nullable|string',
        'postal_code' => 'nullable|string',
        'country_code' => 'nullable|string|size:2',
        'status' => 'required|in:active,inactive',
    ];
}
}