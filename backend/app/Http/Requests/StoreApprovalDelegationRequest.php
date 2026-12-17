<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreApprovalDelegationRequest extends FormRequest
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
            'fromUserId' => ['required', 'integer', 'exists:users,id'],
            'toUserId' => ['required', 'integer', 'exists:users,id', 'different:fromUserId'],
            'startDate' => ['required', 'date'],
            'endDate' => ['required', 'date', 'after_or_equal:startDate'],
            'reason' => ['nullable', 'string'],
            'documentTypes' => ['nullable', 'array'],
            'documentTypes.*' => ['string'],
            'isActive' => ['nullable', 'boolean'],
            'createdBy' => ['nullable', 'integer', 'exists:users,id'],
        ];
    }

    public function messages(): array
    {
        return [
            'fromUserId.required' => 'From user is required.',
            'toUserId.required' => 'To user is required.',
            'endDate.after_or_equal' => 'End date must be after or equal to start date.',
        ];
    }
}
