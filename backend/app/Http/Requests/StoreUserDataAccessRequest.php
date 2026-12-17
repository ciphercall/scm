<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUserDataAccessRequest extends FormRequest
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
            'userId' => ['required', 'integer', 'exists:users,id'],
            'accessType' => ['required', 'string', Rule::in(['sector', 'zone', 'company', 'project'])],
            'accessId' => [
                'required',
                'integer',
                Rule::unique('user_data_access', 'accessId')
                    ->where('userId', $this->input('userId'))
                    ->where('accessType', $this->input('accessType'))
                    ->ignore($this->route('user_data_access')),
            ],
            'canView' => ['nullable', 'boolean'],
            'canCreate' => ['nullable', 'boolean'],
            'canEdit' => ['nullable', 'boolean'],
            'canDelete' => ['nullable', 'boolean'],
            'canApprove' => ['nullable', 'boolean'],
            'createdBy' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'userId.required' => 'User is required.',
            'accessType.required' => 'Access type is required.',
            'accessId.required' => 'Access ID is required.',
        ];
    }
}
