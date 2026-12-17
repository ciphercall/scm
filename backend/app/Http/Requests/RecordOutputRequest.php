<?php

namespace App\Http\Requests;

use App\Models\WorkOrder;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class RecordOutputRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $workOrder = $this->route('workOrder');
        if ($workOrder instanceof WorkOrder) {
            $this->merge([
                'workOrderId' => $workOrder->id,
            ]);
        }
    }

    public function rules(): array
    {
        return [
            'workOrderId' => 'required|exists:work_orders,id',
            'productId' => 'nullable|exists:products,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'destinationSectorId' => 'nullable|exists:sectors,id',
            'outputDate' => 'required|date',
            'quantity' => 'required|numeric|min:0.0001',
            'goodQty' => 'required|numeric|min:0|lte:quantity',
            'rejectQty' => 'required|numeric|min:0',
            'reworkQty' => 'nullable|numeric|min:0',
            'uom' => 'nullable|string|max:10',
            'uomId' => 'nullable|integer|exists:units,id',
            'batchNo' => 'nullable|string|max:50',
            'lotNo' => 'nullable|string|max:50',
            'manufactureDate' => 'nullable|date',
            'expiryDate' => 'nullable|date|after_or_equal:manufactureDate',
            'remarks' => 'nullable|string|max:500',
            'isLabourBill' => 'nullable|boolean',
            'labourId' => 'nullable|integer|min:1',
            'labourCost' => 'nullable|numeric|min:0',
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $v): void {
            if ($v->errors()->isNotEmpty()) {
                return;
            }

            $good = (float) $this->input('goodQty', 0);
            $reject = (float) $this->input('rejectQty', 0);
            $rework = (float) ($this->input('reworkQty') ?? 0);
            $qty = (float) $this->input('quantity', 0);

            if ($good + $reject + $rework > $qty + 0.0001) {
                $v->errors()->add(
                    'quantity',
                    'The sum of good, reject, and rework quantities cannot exceed the total quantity.'
                );
            }

            if ($this->boolean('isLabourBill')) {
                if (!$this->filled('labourId')) {
                    $v->errors()->add('labourId', 'Labour is required when labour bill is included.');
                }

                if (!$this->has('labourCost') || (float) $this->input('labourCost') < 0) {
                    $v->errors()->add('labourCost', 'Labour cost must be zero or greater when labour bill is included.');
                }
            }
        });
    }

    public function messages(): array
    {
        return [
            'goodQty.lte' => 'The good quantity cannot be greater than the total quantity produced.',
        ];
    }
}