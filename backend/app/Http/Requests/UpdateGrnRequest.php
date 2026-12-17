<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateGrnRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'poId' => 'required|exists:purchase_orders,id',
            'vendorId' => 'required|exists:vendors,id',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'grnDate' => 'required|date',
            'requiresQc' => 'boolean',
            'directPutaway' => 'boolean',
            'attachments' => 'nullable|array',
            'note' => 'nullable|string',
            'unloadBy' => 'nullable|string|max:255', 
            'unloadById' => 'nullable|integer',      
            'unloadBill' => 'nullable|numeric|min:0', 
        ];
    }
}