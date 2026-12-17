<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseOrderRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
 

    public function rules(): array
    {
        return [
            'purchaseType' => 'required|in:local,international,fixed_dealer,project',
            //  'quotationId' => 'nullable|exists:vendor_quotations,id',
            'prId' => 'nullable|exists:purchase_requisitions,id',
            'vendorId' => 'required|exists:vendors,id',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'projectId' => 'nullable|exists:projects,id',
            // 'poNo' => 'required|string|unique:purchase_orders,poNo',
            'poDate' => 'required|date',
            'expectedDeliveryDate' => 'required|date|after_or_equal:poDate',
            'validUntil' => 'nullable|date',
            'poConcernPerson' => 'nullable|integer|exists:employees,id',

            'currency' => 'required|string|max:5',
            'exchangeRate' => 'nullable|numeric|min:0',
            'freightCharges' => 'nullable|numeric|min:0',
            'otherCharges' => 'nullable|numeric|min:0',
            'additionalExpense' => 'nullable|numeric|min:0',
            'additionalExpenseReason' => 'nullable|string',
            'discountAmount' => 'nullable|numeric|min:0',
            'discountPercent'          => 'nullable|numeric|min:0|max:100',
            'partialDeliveryAllowed'   => 'nullable|boolean',
            'paymentTerms' => 'nullable|string',
            'paymentTermDays' => 'nullable|integer|min:0',
            'deliveryTerms' => 'nullable|string',
            'deliveryExpense' => 'nullable|numeric|min:0',
            'deliveryMethod' => 'nullable|in:courier,transport,pickup',
            'slipNumber' => 'nullable|string',
            'deliveryAddress' => 'nullable|string',
            'billingAddress' => 'nullable|string',
            'isMultiDelivery' => ['nullable', 'boolean'],
            'deliverySchedules' => ['nullable', 'array'],

            'deliverySchedules.*.poItemId' => ['nullable', 'integer'],
            'deliverySchedules.*.productId' => ['nullable', 'integer', 'exists:products,id'],
            'deliverySchedules.*.itemIndex' => ['nullable', 'integer', 'min:0'],
            'deliverySchedules.*.sectorId' => ['nullable', 'integer', 'exists:sectors,id'],
            'deliverySchedules.*.scheduleNo' => ['nullable'],
            'deliverySchedules.*.scheduledQty' => ['nullable', 'numeric'],
            'deliverySchedules.*.scheduledDate' => ['nullable', 'date'],

            'deliverySchedules.*.deliveryNoteNo' => ['nullable', 'string'],
            'deliverySchedules.*.vehicleNo' => ['nullable', 'string'],
            'deliverySchedules.*.driverName' => ['nullable', 'string'],
            'deliverySchedules.*.driverPhone' => ['nullable', 'string'],
            'deliverySchedules.*.remarks' => ['nullable', 'string'],
            'note' => 'nullable|string',
            'internalNote' => 'nullable|string',
            // 'createdBy' => 'required|exists:users,id',
            'isFoc' => ['sometimes', 'boolean'],

            'items.*.focType' => [
                'nullable',
                'required_if:isFoc,true,1',
                'string',
                'max:50',
                Rule::in(['Gift', 'Sample', 'Bonus', 'Trial']),
            ],

            'items.*.unitPrice' => [
                'required',
                'numeric',
                $this->boolean('isFoc')
                    ? 'in:0'
                    : 'gt:0',
            ],
            'items.*.unitPrice.in' =>
            'FOC item unit price must be exactly zero.',
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.prItemId' => 'nullable|exists:purchase_requisition_items,id',
            'items.*.quotationItemId' => 'nullable|exists:vendor_quotation_items,id',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.uomId' => 'nullable|exists:units,id',
            'items.*.unitPrice' => 'required|numeric|min:0',
            'items.*.taxRate' => 'nullable|numeric|min:0',
            'items.*.discount' => 'nullable|numeric|min:0',
            'items.*.discountPercent' => 'nullable|numeric|min:0',
            'items.*.vatRate' => 'nullable|numeric|min:0|max:100',
            'items.*.warrantyDays' => 'nullable|integer|min:0',
            'items.*.warrantyTerms' => 'nullable|string',
            'items.*.packagingType' => 'nullable|string|in:sack,bottle,drum,container,carton,bundle',
            'items.*.withPackaging' => 'nullable|boolean',
            'items.*.transportInclude' => 'nullable|boolean',
            'items.*.remarks' => 'nullable|string',
        ];
    }

    public function withValidator($validator)
    {
        $validator->after(function ($validator) {
            $items = $this->input('items', []);
            foreach ($items as $index => $item) {
                if (filter_var($item['withPackaging'] ?? false, FILTER_VALIDATE_BOOLEAN) && empty($item['packagingType'])) {
                    $validator->errors()->add("items.{$index}.packagingType", 'Packaging type is required when with packaging is checked.');
                }
            }
        });
    }
}

