<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdateRfqRequest extends FormRequest
{
        protected function prepareForValidation(): void
        {
            $this->merge([
                'targetVendorCategory' => $this->filled('targetVendorCategory') ? strtolower((string) $this->input('targetVendorCategory')) : $this->input('targetVendorCategory'),
                'targetVendorType' => $this->filled('targetVendorType') ? strtolower((string) $this->input('targetVendorType')) : $this->input('targetVendorType'),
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
            'companyId' => 'sometimes|exists:companies,id',
            'sectorId' => 'sometimes|exists:sectors,id',
            'title' => 'sometimes|string|max:255',
            'description' => 'nullable|string',
            'issueDate' => 'sometimes|date',
            'dueDate' => 'sometimes|date',
            'validityDate' => 'nullable|date',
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

