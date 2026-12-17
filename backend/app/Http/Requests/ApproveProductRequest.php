<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class ApproveProductRequest extends FormRequest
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
        'comments' => 'nullable|string|max:1000',
        'itemApprovals' => 'nullable|array',
        'itemApprovals.*.itemId' => 'required|exists:product_request_items,id',
        'itemApprovals.*.approvedQty' => 'required|numeric|min:0',
    ];
}
}
