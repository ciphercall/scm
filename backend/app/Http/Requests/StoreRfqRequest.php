<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreRfqRequest extends FormRequest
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
            // 'rfqNo' => 'nullable|string|max:50|unique:rfqs,rfqNo',
            'prId' => 'nullable|exists:purchase_requisitions,id',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',

            'title' => 'required|string|max:255',
            'description' => 'nullable|string',

            'issueDate' => 'required|date',
            'dueDate' => 'required|date|after_or_equal:issueDate',
            'validityDate' => 'nullable|date|after_or_equal:dueDate',

            'currency' => 'required|string|max:10',

            'termsConditions' => 'nullable|array',
            'deliveryTerms' => 'nullable|array',
            'paymentTerms' => 'nullable|array',
            'attachments' => 'nullable|array',
            'instructions' => 'nullable|string',
            'targetVendorCategory' => 'nullable|in:all,local,fixed',
            'targetVendorType' => 'nullable|in:all,manufacturer,reseller',
            'vendorIds' => 'nullable|array',
            'vendorIds.*' => 'exists:vendors,id',
            'items' => 'nullable|array|min:1',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.prItemId' => 'nullable|exists:purchase_requisition_items,id',
            'items.*.quantity' => 'required|numeric|gt:0',
            'items.*.uom' => 'nullable|string|max:50',
            'items.*.estimatedPrice' => 'nullable|numeric|min:0',
            'items.*.specifications' => 'nullable|string',
            'items.*.remarks' => 'nullable|string',
        ];
    }
}

