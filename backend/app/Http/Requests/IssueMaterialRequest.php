<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class IssueMaterialRequest extends FormRequest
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
            'issuedItems' => 'required|array',
            'issuedItems.*.id' => 'required|exists:material_issue_items,id',
            'issuedItems.*.qty' => 'required|numeric|min:0',
        ];
    }
}
