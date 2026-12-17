<?php

namespace App\Http\Requests;

use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use Illuminate\Contracts\Validation\Validator;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Validates the multi-line QC bulk-create payload posted to
 * `POST /api/v2/qc-inspections/po/{purchaseOrder}/bulk`.
 *
 * Each entry in `lines[]` describes one PO item the user wants to record
 * (or update) a chunk against. The orchestrator reuses any existing
 * pending/in_progress inspection for that poItemId before falling back to
 * creating a new one (see QcService::bulkCreateFromPo).
 */
class BulkCreateQcInspectionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'challanNo'        => ['nullable', 'string', 'max:100'],
            'remarks'          => ['nullable', 'string'],
            // Added: Validate global layout switch parameter
            'newBatchPerChunk' => ['nullable', 'boolean'],
            'sectorId'         => ['nullable', 'integer', 'exists:sectors,id'],

            'lines'                       => ['required', 'array', 'min:1'],
            'lines.*.poItemId'            => ['required', 'integer', 'exists:purchase_order_items,id'],
            'lines.*.challanQty' => ['nullable', 'numeric', 'min:0'],
            'lines.*.passedQty'           => ['nullable', 'numeric', 'min:0'],
            'lines.*.sampleQty'           => ['nullable', 'numeric', 'min:0'],
            'lines.*.failedQty'           => ['nullable', 'numeric', 'min:0'],
            'lines.*.markComplete'        => ['nullable', 'boolean'],
            'lines.*.result'              => ['nullable', Rule::in(['passed', 'failed', 'partial', 'waived'])],
            'lines.*.remarks'             => ['nullable', 'string'],
            'lines.*.overrideWarnings'    => ['nullable', 'boolean'],
            'lines.*.resolutionNote'      => ['nullable', 'string'],
            'lines.*.serialNo'            => ['nullable', 'string', 'max:500'],
            'lines.*.expiryDate'          => ['nullable', 'date'],
            'lines.*.batchNo'             => ['nullable', 'string', 'max:100'],
            // Added: Validate individual line-level check overrides
            'lines.*.newBatchPerChunk'    => ['nullable', 'boolean'],
            'lines.*.sectorId'            => ['nullable', 'integer', 'exists:sectors,id'],

            'lines.*.details'                    => ['nullable', 'array'],
            'lines.*.details.*.parameterId'      => ['required_with:lines.*.details', 'integer', 'exists:qc_parameters,id'],
            'lines.*.details.*.parameterName'    => ['nullable', 'string'],
            'lines.*.details.*.unit'             => ['nullable', 'string'],
            'lines.*.details.*.actualValue'      => ['nullable', 'string'],
            'lines.*.details.*.remarks'          => ['nullable', 'string'],
            'lines.*.details.*.moisture'              => 'nullable|numeric|min:0',
           'lines.*.details.*.fungus'                => 'nullable|numeric|min:0',
            'lines.*.details.*.packagesQty'           => 'nullable|integer|min:0',
            'lines.*.details.*.packagesWeight'        => 'nullable|numeric|min:0',
            'lines.*.details.*.image'                 => 'nullable|image|mimes:jpeg,png,jpg,gif|max:10240',
        //    'lines.*.details.*.deductionType'         => 'nullable|in:flat,percentage',
        //    'lines.*.details.*.deductionQtyFlat'      => 'nullable|numeric|min:0|required_if:details.*.deductionType,flat',
        //    'lines.*.details.*.deductionQtyPercentage'=> 'nullable|numeric|min:0|max:100|required_if:details.*.deductionType,percentage',
            'lines.*.details.*.deductions'                             => 'nullable|array',
            'lines.*.details.*.deductions.*.deductionType'              => 'required_with:lines.*.details.*.deductions.*|in:flat,percentage',
            'lines.*.details.*.deductions.*.deductionQtyFlat'           => 'nullable|numeric|min:0|required_if:lines.*.details.*.deductions.*.deductionType,flat',
            'lines.*.details.*.deductions.*.deductionQtyPercentage'     => 'nullable|numeric|min:0|max:100|required_if:lines.*.details.*.deductions.*.deductionType,percentage',
            'lines.*.details.*.deductions.*.source'                     => 'nullable|string|in:moisture,fungus,packaging,manual',
        
           ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v) {
            $lines = (array) $this->input('lines', []);

            // 1) poItemIds unique within the request — duplicate lines for the
            //    same PO item collapse the orchestrator into ambiguous state.
            $seen = [];
            foreach ($lines as $i => $line) {
                $poItemId = $line['poItemId'] ?? null;
                if ($poItemId === null) {
                    continue;
                }
                if (isset($seen[$poItemId])) {
                    $v->errors()->add("lines.$i.poItemId", "poItemId {$poItemId} is duplicated in lines[]; submit one entry per PO item.");
                }
                $seen[$poItemId] = true;
            }

            // 2) Every poItemId must belong to the route's PurchaseOrder.
            /** @var PurchaseOrder|null $po */
            $po = $this->route('purchaseOrder');
            if (!$po instanceof PurchaseOrder) {
                return;
            }

            $poItemIds = collect($lines)->pluck('poItemId')->filter()->unique()->values();
            if ($poItemIds->isEmpty()) {
                return;
            }

            $owned = PurchaseOrderItem::query()
                ->whereIn('id', $poItemIds)
                ->where('poId', $po->id)
                ->pluck('id')
                ->all();
            $ownedSet = array_flip($owned);

            foreach ($lines as $i => $line) {
                $poItemId = $line['poItemId'] ?? null;
                if ($poItemId !== null && !isset($ownedSet[$poItemId])) {
                    $v->errors()->add(
                        "lines.$i.poItemId",
                        "poItemId {$poItemId} does not belong to PO #{$po->id}."
                    );
                }
            }
        });
    }
}