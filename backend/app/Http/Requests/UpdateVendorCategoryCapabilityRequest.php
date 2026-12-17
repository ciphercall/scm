<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateVendorCategoryCapabilityRequest extends FormRequest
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
            'category_id' => 'required|exists:products,categoryId',
            'capability_level' => 'required|in:standard,premium,strategic',
            'default_lead_days' => 'required|integer|min:0',
            'moq' => 'required|numeric|min:0',
        ];
    }
}
