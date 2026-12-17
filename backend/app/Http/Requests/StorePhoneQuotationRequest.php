<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StorePhoneQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'prId' => 'nullable|exists:purchase_requisitions,id',
            'vendorId' => 'required|exists:vendors,id',
            'companyId' => 'nullable|exists:companies,id',
            'sectorId' => 'nullable|exists:sectors,id',
            'quotationDate' => 'required|date',
            'validUntil' => 'required|date|after_or_equal:quotationDate',
            'deliveryDays' => 'nullable|integer|min:0',
            'currency' => 'nullable|string|max:5',
            'paymentTerms' => 'nullable|string',
            'paymentTermDays' => 'nullable|integer|min:0',
            'deliveryTerms' => 'nullable|string',
            'remarks' => 'nullable|string',
            'quotationGroupId' => 'nullable|uuid',
            'items' => 'required|array|min:1',
            'items.*.prItemId' => 'required|exists:purchase_requisition_items,id',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.uom' => 'nullable|string|max:50',
            'items.*.unitPrice' => 'required|numeric|min:0',
            'items.*.discount' => 'nullable|numeric|min:0',
            'items.*.discountPercent' => 'nullable|numeric|min:0|max:100',
            'items.*.taxRate' => 'nullable|numeric|min:0',
            'items.*.leadTimeDays' => 'nullable|integer|min:0',
            'items.*.warrantyDays' => 'nullable|integer|min:0',
            'items.*.warrantyTerms' => 'nullable|string',
            'items.*.brand' => 'nullable|string|max:255',
            'items.*.origin' => 'nullable|string|max:255',
            'items.*.specifications' => 'nullable|string',
            'items.*.remarks' => 'nullable|string',
        ];
    }
}
