<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DecidePhoneQuotationApprovalRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'comments' => 'nullable|string',
            'reason' => 'nullable|string',
            'awardedItemIds' => 'sometimes|array',
            'awardedItemIds.*' => 'integer|distinct',
        ];
    }
}
