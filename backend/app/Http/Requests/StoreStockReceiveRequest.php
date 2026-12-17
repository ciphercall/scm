<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreStockReceiveRequest extends FormRequest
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
     */
    public function rules(): array
    {
        return [
            'transferId' => 'required|exists:stock_transfers,id',
            'receiveHead' => 'nullable|exists:users,id',
            'receiveStore' => 'nullable|exists:sectors,id',
            'invoiceDate' => 'nullable|date',
            'unloadBy' => 'nullable|integer',
            'labourId' => 'nullable|integer',
            'labourBill' => 'numeric|min:0',
            'isLabourBill' => 'boolean',
            // 'billingHead' => 'nullable|exists:account_ledger_names,id',
            'billingHead' => 'nullable|integer',
            'remark' => 'nullable|string',
            'details' => 'required|array|min:1',
            'details.*.productId' => 'required|exists:products,id',
            'details.*.transferItemId' => 'required|integer|exists:stock_transfer_items,id',
            'details.*.receiveQty' => 'required|numeric|min:0',
            'details.*.conversionFactor' => 'nullable|numeric|gt:0',
            'details.*.unitCost' => 'nullable|numeric|min:0',
            'details.*.uomId' => 'nullable|exists:units,id',
            'details.*.batchNo' => 'nullable|string|max:255',
            'details.*.lotNo' => 'nullable|string|max:255',
            'details.*.expiredDate' => 'nullable|date',
            'details.*.note' => 'nullable|string',
        ];
    }
}