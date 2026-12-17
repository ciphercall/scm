<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateGrnFromPoRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {

    return [
        'poId'        => 'required|exists:purchase_orders,id',
        'grnDate'     => 'required|date',
        'receivedBy'  => 'nullable|exists:users,id',
        'requiresQc'  => 'boolean',
        'directPutaway' => 'boolean',
        'attachments' => 'nullable|array',
        'note'        => 'nullable|string',
        'sectorId'    => 'nullable|exists:sectors,id',   
        'unloadBy' => ['nullable', 'string', 'in:employee,labour,vendor,dealer'],
        'unloadById'  => 'nullable|integer',
        'unloadBill'  => 'nullable|numeric|min:0',
        'items'       => 'nullable|array',
        'items.*.poItemId'    => 'required|exists:purchase_order_items,id',
        'items.*.acceptedQty' => 'required|numeric|min:0',
        'items.*.expiryDate'  => 'nullable|date',
    ];
}
    }

