<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ConsumeMaterialsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1'],
            'items.*.itemId' => ['required', 'integer', 'exists:work_order_items,id'],
            'items.*.qty' => ['required', 'numeric', 'gt:0'],
        ];
    }
}