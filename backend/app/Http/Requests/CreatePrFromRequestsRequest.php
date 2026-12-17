<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreatePrFromRequestsRequest extends FormRequest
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
            'requestIds' => 'required|array|min:1',
            'requestIds.*' => 'required|exists:product_requests,id',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'prType' => 'required|in:standard,urgent,blanket,contract',
            'priority' => 'required|in:low,medium,high,urgent',
            'requiredDate' => 'required|date|after:today',
            'justification' => 'nullable|string',
        ];
    }

}
