<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreatePoFromQuotationRequest extends FormRequest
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
        'quotationId'              => 'required|exists:vendor_quotations,id',
        'poDate'                   => 'required|date',
        'expectedDeliveryDate'     => 'required|date|after_or_equal:poDate',
        'validUntil'               => 'nullable|date',
         'poConcernPerson' => 'nullable|integer|exists:employees,id',
        // ✅ ADD THESE — were missing entirely
        'vendorId'                 => 'nullable|exists:vendors,id',
        'companyId'                => 'nullable|exists:companies,id',
        'sectorId'                 => 'nullable|exists:sectors,id',
        'projectId'                => 'nullable|exists:projects,id',
        'purchaseType'             => 'nullable|in:local,international,fixed-dealer,project',
        'currency'                 => 'nullable|string|max:5',
        'exchangeRate'             => 'nullable|numeric|min:0',
        'paymentTerms'             => 'nullable|string',
        'paymentTermDays'          => 'nullable|integer|min:0',
        'deliveryTerms'            => 'nullable|string',
        'deliveryMethod'           => 'nullable|in:courier,transport,pickup',
        'slipNumber'               => 'nullable|string',
        'billingAddress'           => 'nullable|string',
        'deliveryAddress'          => 'nullable|string',
        'freightCharges'           => 'nullable|numeric|min:0',
        'deliveryExpense'          => 'nullable|numeric|min:0',
        'otherCharges'             => 'nullable|numeric|min:0',
        'additionalExpense'        => 'nullable|numeric|min:0',
        'additionalExpenseReason'  => 'nullable|string',
        'discountAmount'           => 'nullable|numeric|min:0',
        'discountPercent'          => 'nullable|numeric|min:0|max:100',
        'partialDeliveryAllowed'   => 'nullable|boolean',
        'internalNote'             => 'nullable|string',
        // ✅ END ADD

        'isMultiDelivery'                      => ['nullable', 'boolean'],
        'deliverySchedules'                    => ['nullable', 'array'],
        'deliverySchedules.*.poItemId'         => ['nullable', 'integer'],
        'deliverySchedules.*.productId'        => ['nullable', 'integer', 'exists:products,id'],
        'deliverySchedules.*.itemIndex'        => ['nullable', 'integer', 'min:0'],
        'deliverySchedules.*.sectorId'         => ['nullable', 'integer', 'exists:sectors,id'],
        'deliverySchedules.*.scheduleNo'       => ['nullable'],
        'deliverySchedules.*.scheduledQty'     => ['nullable', 'numeric'],
        'deliverySchedules.*.scheduledDate'    => ['nullable', 'date'],
        'deliverySchedules.*.deliveryNoteNo'   => ['nullable', 'string'],
        'deliverySchedules.*.vehicleNo'        => ['nullable', 'string'],
        'deliverySchedules.*.driverName'       => ['nullable', 'string'],
        'deliverySchedules.*.driverPhone'      => ['nullable', 'string'],
        'deliverySchedules.*.remarks'          => ['nullable', 'string'],
        'note'                                 => 'nullable|string',
        'items'                                => 'nullable|array',
        'items.*.quotationItemId'              => 'nullable|exists:vendor_quotation_items,id',
        'items.*.productId'                    => 'required_with:items|exists:products,id',
        'items.*.quantity'                     => 'required_with:items|numeric|gt:0',
        'items.*.uom'                          => 'nullable|string|max:50',
        'items.*.unitPrice'                    => 'required_with:items|numeric|min:0',
        'items.*.discount'                     => 'nullable|numeric|min:0',
        'items.*.discountPercent'              => 'nullable|numeric|min:0|max:100',
        'items.*.taxRate'                      => 'nullable|numeric|min:0',
        'items.*.vatRate'                      => 'nullable|numeric|min:0|max:100',
        'items.*.warrantyDays'                 => 'nullable|integer|min:0',
        'items.*.warrantyTerms'                => 'nullable|string',
        'items.*.packagingType'                => 'nullable|string|in:sack,bottle,drum,container,carton,bundle',
        'items.*.withPackaging'                => 'nullable|boolean',
        'items.*.remarks'                      => 'nullable|string',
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