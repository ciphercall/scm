<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class SelectQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Optional list of vendor_quotation_items ids to mark as awarded.
     * When omitted or empty, all lines on the quotation are awarded (backward compatible).
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'awardedItemIds' => 'sometimes|array',
            'awardedItemIds.*' => 'integer|distinct',
        ];
    }
}
