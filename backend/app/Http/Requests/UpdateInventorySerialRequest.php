<?php

namespace App\Http\Requests;

use App\Models\InventorySerial;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateInventorySerialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /** A serial never changes company, so the uniqueness checks use the stored one. */
    protected function prepareForValidation(): void
    {
        $existing = InventorySerial::withTrashed()->find($this->route('id'));

        if ($existing) {
            $this->merge(['companyId' => $existing->companyId]);
        }
    }

    public function rules(): array
    {
        $id = $this->route('id');
        $companyId = $this->input('companyId');
        $existing = InventorySerial::withTrashed()->find($id);
        $holderType = $this->input('holderType') ?: ($existing?->holderType ?? 'sector');

        return [
            'companyId'  => ['nullable', 'integer'],
            'productId'  => ['sometimes', 'required', 'integer', 'exists:products,id'],
            'sectorId'   => ['nullable', 'integer', 'exists:sectors,id'],
            'stockId'    => ['nullable', 'integer'],
            'vendorId'   => ['nullable', 'integer'],
            'batchId'    => ['nullable', 'string', 'max:64'],

            'serial_no'  => ['sometimes', 'required', 'string', 'max:128', Rule::unique('inventory_serials', 'serial_no')->where('companyId', $companyId)->ignore($id)],
            'barcode_no' => ['nullable', 'string', 'max:128', Rule::unique('inventory_serials', 'barcode_no')->where('companyId', $companyId)->ignore($id)],
            'isSoftGen'  => ['sometimes', 'boolean'],

            'holderType' => ['nullable', Rule::in(InventorySerial::HOLDER_TYPES)],
            'holderId'   => ['nullable', 'integer'],

            'purchase_date'   => ['nullable', 'date'],
            'activation_date' => ['nullable', 'date'],
            'warranty_months' => ['nullable', 'integer', 'min:0', 'max:600'],
            'expiry_date'     => ['nullable', 'date', 'after_or_equal:activation_date'],

            'status' => ['sometimes', Rule::in(InventorySerial::ALL_STATUSES)], // manual + system statuses
        ];
    }

    public function messages(): array
    {
        return [
            'serial_no.unique'  => 'This serial number is already registered (it may belong to a deleted record).',
            'barcode_no.unique' => 'This barcode is already registered (it may belong to a deleted record).',
        ];
    }
}