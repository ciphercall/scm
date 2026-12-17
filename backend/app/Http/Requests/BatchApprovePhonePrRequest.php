<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class BatchApprovePhonePrRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'prId' => 'required|integer|exists:purchase_requisitions,id',
            'lines' => 'required|array|min:1',
            'lines.*.quotationItemId' => 'required|integer|distinct',
            'lines.*.awardedQty' => 'required|numeric|gt:0',
            'comments' => 'nullable|string',
        ];
    }
}
