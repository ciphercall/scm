<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class UpdatePurchaseRequisitionRequest extends FormRequest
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
    protected function prepareForValidation(): void
    {
        $items = collect($this->input('items', []))
            ->map(function ($item) {
                $item['orderedQty'] = array_key_exists('orderedQty', $item) ? $item['orderedQty'] : 0;
                return $item;
            })
            ->all();

        $this->merge([
            'departmentId' => $this->filled('departmentId') ? $this->input('departmentId') : null,
            'projectId' => $this->filled('projectId') ? $this->input('projectId') : null,
            'validUntil' => $this->filled('validUntil') ? $this->input('validUntil') : null,
            'items' => $items,
        ]);
    }

    public function rules(): array
    {
        return [
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'departmentId' => 'nullable|exists:departments,id',
            'projectId' => 'nullable|exists:projects,id',
            'prType' => 'required|in:standard,urgent,blanket,contract',
            'priority' => 'required|in:low,medium,high,urgent',
            'prDate' => 'required|date',
            'requiredDate' => 'required|date|after_or_equal:prDate',
            'validUntil' => 'nullable|date|after:requiredDate',
            'title' => 'nullable|string|max:255',
            'justification' => 'nullable|string|max:2000',
            'termsConditions' => 'nullable|string',
            'note' => 'nullable|string|max:1000',
            'attachments' => 'nullable|array',
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.quantity' => 'required|numeric|min:0.0001',
            'items.*.orderedQty' => 'nullable|numeric|min:0',
            'items.*.preferredVendorId' => 'nullable|exists:vendors,id',
            'items.*.estimatedPrice' => 'nullable|numeric|min:0',
            'items.*.taxRate' => 'nullable|numeric|min:0|max:100',
            'items.*.uomId' => 'nullable|integer|exists:units,id',
            'items.*.uom' => 'nullable|string|max:100',
            'items.*.conversionFactor' => 'nullable|numeric|min:0',
            'items.*.baseQuantity' => 'nullable|numeric|min:0',
            'items.*.specifications' => 'nullable|string|max:1000',
            'items.*.remarks' => 'nullable|string|max:500',
            'items.*.status' => 'nullable|string|max:50',
            'items.*.requestItemId' => 'nullable|exists:product_request_items,id',
        ];
    }
}
