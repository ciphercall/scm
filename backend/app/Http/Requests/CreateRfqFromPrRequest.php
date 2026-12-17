<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateRfqFromPrRequest extends FormRequest
{
        protected function prepareForValidation(): void
        {
            $this->merge([
                'targetVendorCategory' => $this->filled('targetVendorCategory') ? strtolower((string) $this->input('targetVendorCategory')) : 'all',
                'targetVendorType' => $this->filled('targetVendorType') ? strtolower((string) $this->input('targetVendorType')) : 'all',
            ]);
        }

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
        'prId' => 'required|exists:purchase_requisitions,id',
        'rfqNo' => 'nullable|string|unique:rfqs,rfqNo',
        'title' => 'required|string',
        'companyId' => 'nullable|exists:companies,id',
        'sectorId' => 'nullable|exists:sectors,id',
        'description' => 'nullable|string',
        'issueDate' => 'required|date',
        'dueDate' => 'required|date|after_or_equal:issueDate',
        'validityDate' => 'nullable|date',
        'currency' => 'required|string',
        'termsConditions' => 'nullable|array',
        'deliveryTerms' => 'nullable|array',
        'paymentTerms' => 'nullable|array',
        'instructions' => 'nullable|string',
        'targetVendorCategory' => 'nullable|in:all,local,fixed',
        'targetVendorType' => 'nullable|in:all,manufacturer,reseller',
        'vendorIds' => 'nullable|array',
        'vendorIds.*' => 'exists:vendors,id',
    ];
}
}
