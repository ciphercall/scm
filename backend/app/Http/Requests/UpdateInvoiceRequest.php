<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateInvoiceRequest extends FormRequest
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
            // Core Relationships
            'vendorId' => 'nullable|exists:vendors,id', 
            'companyId' => 'nullable|exists:companies,id',
            'poId' => 'nullable|exists:purchase_orders,id',
            'grnId' => 'nullable|exists:goods_receive_notes,id',
            
            // Chunk Fields sent by React frontend
            'parentGrnId' => 'nullable|exists:goods_receive_notes,id',
            'chunkGrnIds' => 'nullable|array',
            'chunkGrnIds.*' => 'integer|exists:goods_receive_notes,id',

            // Metadata Fields
            'invoiceNo' => 'nullable|string|max:100', 
            'vendorInvoiceNo' => 'nullable|string|max:100',
            'invoiceDate' => 'required|date',
            'dueDate' => 'required|date|after_or_equal:invoiceDate',
            'currency' => 'required|string|max:5',
            'exchangeRate' => 'required|numeric|min:0',
            'taxRate' => 'nullable|numeric|min:0',
            'roundAmount' => 'nullable|numeric',
            'freightCharges' => 'nullable|numeric|min:0',
            'otherCharges' => 'nullable|numeric|min:0',
            'deliveryExpense' => 'nullable|numeric|min:0',
            'additionalExpense' => 'nullable|numeric|min:0',
            'additionalExpenseReason' => 'nullable|string|max:255',
            'poDiscountPercent' => 'nullable|numeric|min:0|max:100',
            'poDiscountAmount' => 'nullable|numeric|min:0',
            'unloadBill' => 'nullable|numeric|min:0',
            'note' => 'nullable|string',
            'paymentType' => 'nullable|string|in:challan_wise,scale_wise,manual',
            'paymentStatus' => 'nullable|string|in:due,partial,paid',
            'accountHead' => 'nullable|string|max:255',
            'paymentHead' => 'nullable|string|max:255',

            // Items Array Validations
            'items' => 'required|array|min:1',
            
            // ADDED: Accept the row item primary key for existing database line updates
            'items.*.id' => 'nullable|integer',
            
            'items.*.productId' => 'required|exists:products,id',
            'items.*.poItemId' => 'nullable|integer',
            'items.*.grnItemId' => 'nullable|integer',
            
            // CHANGED: Use numeric validations matching potential float scales (quantities/prices)
            'items.*.quantity' => 'required|numeric|min:0.01',
            'items.*.unitPrice' => 'required|numeric|min:0',
            'items.*.discount' => 'nullable|numeric|min:0',
            'items.*.discountPercent' => 'nullable|numeric|min:0|max:100',
            'items.*.taxRate' => 'nullable|numeric|min:0',
            'items.*.roundAmount' => 'nullable|numeric',
            'items.*.remarks' => 'nullable|string',
            'items.*.addQty' => 'nullable|numeric|min:0',
            'items.*.deductQty' => 'nullable|numeric|min:0',
            'items.*.deductionType' => 'nullable|string|in:flat,percentage',
            'items.*.deductionQtyFlat' => 'nullable|numeric|min:0',
            'items.*.deductionQtyPercentage' => 'nullable|numeric|min:0|max:100',
            'items.*.isRawMaterial' => 'nullable|boolean',
        ];
    }
}