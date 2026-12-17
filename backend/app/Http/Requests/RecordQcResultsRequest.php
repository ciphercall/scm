<?php

namespace App\Http\Requests;

use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;

class RecordQcResultsRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Validation rules for the progressive QC results endpoint.
     *
     * Progressive contract:
     * - passedQty / failedQty are cumulative totals for the inspection run (NOT deltas).
     * - markComplete triggers the existing completeInspection() flow (warning gate still applies).
     * - result is only validated when markComplete=true, since otherwise we infer it from counters.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'parameterResults' => 'nullable|array',
            'checklistResults' => 'nullable|array',
            'summary' => 'nullable|string',
            'remarks' => 'nullable|string',
            'details' => 'nullable|array',
            'details.*.id' => 'nullable|integer',
            'details.*.parameterId' => 'required|exists:qc_parameters,id',
            'details.*.parameterName' => 'required|string',
            'details.*.unit' => 'nullable|string',
            'details.*.actualValue' => 'nullable|string',
            'details.*.isPassed' => 'nullable|boolean',
            'details.*.remarks' => 'nullable|string',
            'details.*.deductions.*.source' => 'nullable|string|in:moisture,fungus,packaging,manual',
            'details.*.deductions.*.deductionType' => 'nullable|in:flat,percentage',
            'details.*.deductions.*.deductionQtyFlat' => 'nullable|numeric|min:0',
            'details.*.deductions.*.deductionQtyPercentage' => 'nullable|numeric|min:0|max:100',

            // Progressive counters — see PR-level plan for the cumulative semantics.
            'passedQty' => 'nullable|numeric|min:0',
            'failedQty' => 'nullable|numeric|min:0',
            'markComplete' => 'nullable|boolean',
            'result' => 'required_if:markComplete,true|in:passed,failed,partial,waived',
            'overrideWarnings' => 'nullable|boolean',
            'resolutionNote' => 'nullable|string',
            // Latest delivery slip / challan reference for this chunk. When present
            // and counters move, QcService writes a qc_chunk_logs audit row.
            'challanNo' => 'nullable|string|max:100',
            'serialNo' => 'nullable|string|max:500',
            'expiryDate' => 'nullable|date',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            // Hard cap: passedQty + failedQty must not exceed the receivedQty on the inspection.
            $inspection = $this->route('qcInspection');
            if (!$inspection) {
                return;
            }

            $received = (float) ($inspection->receivedQty ?? 0);
            if ($received <= 0) {
                return;
            }

            $passed = $this->has('passedQty') ? (float) $this->input('passedQty') : (float) ($inspection->passedQty ?? 0);
            $failed = $this->has('failedQty') ? (float) $this->input('failedQty') : (float) ($inspection->failedQty ?? 0);

            if (($passed + $failed) - $received > 0.0001) {
                $v->errors()->add('passedQty', 'passedQty + failedQty cannot exceed receivedQty (' . $received . ').');
            }

            if ($inspection->expiryDate && $this->has('expiryDate')) {
                $incoming = substr((string) $this->input('expiryDate'), 0, 10);
                $existing = $inspection->expiryDate->format('Y-m-d');
                if ($incoming !== $existing) {
                    $v->errors()->add('expiryDate', 'expiryDate cannot be changed after it has been assigned.');
                }
            }
        });
    }
}
