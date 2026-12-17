<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class ProcessRecheckPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'referenceMainSectorId'          => 'required|integer|exists:sectors,id',
            'prType'                         => 'required|in:standard,urgent,blanket,contract',
            'priority'                       => 'required|in:low,medium,high,urgent',
            'prDate'                         => 'required|date',
            'requiredDate'                   => 'required|date',
            'validUntil'                     => 'nullable|date',
            'justification'                  => 'nullable|string',
            'termsConditions'                => 'nullable|string',
            'note'                           => 'nullable|string',

            'recheckPlans'                   => 'required|array|min:1',
            'recheckPlans.*.quarantineItemId' => 'required|integer|exists:quarantine_items,id',
            'recheckPlans.*.selected'        => 'nullable|boolean',
            'recheckPlans.*.purchaseQty'     => 'nullable|numeric|min:0',
            'recheckPlans.*.remarks'         => 'nullable|string|max:1000',
        ];
    }
}
