<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SubmitPhoneQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'assignedToUserId' => 'required|exists:users,id',
            'comments' => 'nullable|string',
        ];
    }
}
