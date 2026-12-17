<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SavePhoneQuotationAwardLinesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'awardedItemIds' => 'required|array|min:1',
            'awardedItemIds.*' => 'integer|distinct',
        ];
    }
}
