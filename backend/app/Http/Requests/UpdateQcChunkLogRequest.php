<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateQcChunkLogRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'challanNo' => 'nullable|string|max:100',
            'lotNo' => 'nullable|string|max:100',
            'batchNo' => 'nullable|string|max:100',
            'serialNo' => 'nullable|string|max:500',
            'expiryDate' => 'nullable|date',
            'remarks' => 'nullable|string|max:2000',
            'challanQty' => 'nullable|numeric|min:0',
            'passedQtyDelta' => 'nullable|numeric|min:0',
            'failedQtyDelta' => 'nullable|numeric|min:0',
            'parameterResults' => 'nullable|array',
            'parameterResults.*.parameterId' => 'nullable|integer',
            'parameterResults.*.parameterName' => 'nullable|string|max:255',
            'parameterResults.*.actualValue' => 'nullable',
            'parameterResults.*.minValue' => 'nullable',
            'parameterResults.*.maxValue' => 'nullable',
            'parameterResults.*.isPassed' => 'nullable|boolean',
            'parameterResults.*.remarks' => 'nullable|string|max:2000',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validatorInstance): void {
            $keys = [
                'challanNo',
                'lotNo',
                'batchNo',
                'serialNo',
                'expiryDate',
                'remarks',
                'passedQtyDelta',
                'failedQtyDelta',
                'parameterResults',
            ];

            $hasAny = false;
            foreach ($keys as $key) {
                if ($this->exists($key)) {
                    $hasAny = true;
                    break;
                }
            }

            if (! $hasAny) {
                $validatorInstance->errors()->add(
                    'chunk',
                    'Provide at least one field to correct on the chunk log.',
                );
            }
        });
    }
}
