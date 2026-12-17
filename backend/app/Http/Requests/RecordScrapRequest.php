<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class RecordScrapRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; 
    }

    public function rules(): array
    {
        return [
            'productId' => 'required|exists:products,id',
            'scrapQty'  => 'required|numeric|min:0.0001',
            'uom'       => 'required|string|max:10',
            'reason'    => 'nullable|string|max:255',
            'batchNo'   => 'nullable|string|max:50',
            'remarks'   => 'nullable|string|max:500',
        ];
    }
}