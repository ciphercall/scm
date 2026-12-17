<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CompanyRequest extends FormRequest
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
        $createRules = [
            'nameEn' => 'required|string|max:255',
            'nameBn' => 'nullable|string|max:255',
            'sloganEn' => 'required|string|max:255',
            'sloganBn' => 'nullable|string|max:255',
            'mobile' => 'required|string|max:14',
            'phone' => 'required|string|max:14',
            'email' => 'required|email',
            'website' => 'required|string|max:55',
            'image' => 'nullable|image',
            'tin' => 'required|string|max:55',
            'bin' => 'required|string|max:55',
            'addressEn' => 'required|string|max:255',
            'addressBn' => 'nullable|string|max:255',
            'comEx' => 'nullable|string|max:255',
            'status' => 'nullable|string|max:55',
        ];

        if ($this->isMethod('post')) {
            return $createRules;
        }

        return [
            'nameEn' => 'sometimes|nullable|string|max:255',
            'nameBn' => 'sometimes|nullable|string|max:255',
            'sloganEn' => 'sometimes|nullable|string|max:255',
            'sloganBn' => 'sometimes|nullable|string|max:255',
            'mobile' => 'sometimes|nullable|string|max:14',
            'phone' => 'sometimes|nullable|string|max:14',
            'email' => 'sometimes|nullable|email',
            'website' => 'sometimes|nullable|string|max:55',
            'image' => 'sometimes|nullable|image',
            'tin' => 'sometimes|nullable|string|max:55',
            'bin' => 'sometimes|nullable|string|max:55',
            'addressEn' => 'sometimes|nullable|string|max:255',
            'addressBn' => 'sometimes|nullable|string|max:255',
            'comEx' => 'sometimes|nullable|string|max:255',
            'status' => 'sometimes|nullable|string|max:55',
        ];
    }
}
