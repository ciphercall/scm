<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

/**
 * Correction-only request for an existing GRN line. Deliberately does NOT
 * accept poItemId/productId/orderedQty/receivedQty/unitPrice/uomId —
 * those are structural fields set when the line was received and must
 * never be blanked out by a partial edit (see GrnService::updateItem()).
 * Mirrors UpdateQcChunkLogRequest's whitelist-only pattern.
 */
class UpdateGrnItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'acceptedQty' => 'nullable|numeric|min:0',
            'rejectedQty' => 'nullable|numeric|min:0',
            'batchNo' => 'nullable|string|max:100',
            'expiryDate' => 'nullable|date',
            'remarks' => 'nullable|string|max:2000',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validatorInstance): void {
            $keys = ['acceptedQty', 'rejectedQty', 'batchNo', 'expiryDate', 'remarks'];

            $hasAny = false;
            foreach ($keys as $key) {
                if ($this->exists($key)) {
                    $hasAny = true;
                    break;
                }
            }

            if (! $hasAny) {
                $validatorInstance->errors()->add(
                    'item',
                    'Provide at least one field to correct on the GRN line.',
                );
            }
        });
    }
}
