<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ReceiveTransferRequest extends FormRequest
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
            'itemsReceived' => 'required|array|min:1',
            'itemsReceived.*.id' => 'required|exists:stock_transfer_items,id',
            'itemsReceived.*.qty' => 'required|numeric|min:0',
        ];
    }
}
