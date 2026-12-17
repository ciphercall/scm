<?php

namespace App\Http\Requests;

use App\Models\InventorySerial;
use App\Services\InventorySerialService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreInventorySerialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // permission checks are done via route middleware
    }

    /** Serial and barcode numbers are unique per company, so the company has to be known first. */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'companyId' => app(InventorySerialService::class)->resolveCompanyId(
                $this->input('companyId'),
                $this->input('productId'),
                $this->user()
            ),
        ]);

        $this->normalizeSerialNumbers();
    }

    /**
     * Bulk payload: serial_numbers (array or a pasted block) with a parallel
     * barcodes array. Single payloads keep using serial_no / barcode_no.
     */
    protected function normalizeSerialNumbers(): void
    {
        $serials = $this->input('serial_numbers');

        if ($serials === null) {
            return;
        }

        if (is_string($serials)) {
            $serials = preg_split('/[\r\n,;]+/', $serials);
        }

        $this->merge([
            'serial_numbers' => array_values(array_unique(array_filter(array_map(
                fn ($s) => is_string($s) ? trim($s) : $s,
                (array) $serials
            ), fn ($s) => $s !== '' && $s !== null))),
        ]);
    }

    public function rules(): array
    {
        $companyId = $this->input('companyId');
        $bulk = $this->has('serial_numbers');

        return [
            'companyId'  => ['required', 'integer'],
            'productId'  => ['required', 'integer', 'exists:products,id'],
            'sectorId'   => ['nullable', 'integer', 'exists:sectors,id'],
            'stockId'    => ['nullable', 'integer'],
            'vendorId'   => ['nullable', 'integer'],
            'batchId'    => ['nullable', 'string', 'max:64'],

            // Serial numbers are unique per company, but duplicates are not rejected:
            // the controller resolves them into versioned serials (SN-1 -> SN-1_v2).
            'serial_no'  => $bulk
                ? ['nullable', 'string', 'max:128']
                : ['required', 'string', 'max:128'],
            'serial_numbers'     => $bulk ? ['required', 'array', 'min:1', 'max:500'] : ['nullable', 'array'],
            'serial_numbers.*'   => ['string', 'max:128'],
            'barcodes'           => ['nullable', 'array'],
            'barcodes.*'         => ['nullable', 'string', 'max:128', Rule::unique('inventory_serials', 'barcode_no')->where('companyId', $companyId)],
            'barcode_no'         => $bulk
                ? ['nullable', 'string', 'max:128']
                : ['nullable', 'string', 'max:128', Rule::unique('inventory_serials', 'barcode_no')->where('companyId', $companyId)],
            'isSoftGen'  => ['nullable', 'boolean'],

            'purchase_date'   => ['nullable', 'date'],
            'activation_date' => ['nullable', 'date'],
            'warranty_months' => ['nullable', 'integer', 'min:0', 'max:600'],
            'expiry_date'     => ['nullable', 'date', 'after_or_equal:activation_date'],

            'status' => ['nullable', Rule::in(InventorySerial::STATUSES)],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $barcodes = array_filter(array_map(
                fn ($b) => is_string($b) ? trim($b) : ((string) $b),
                (array) $this->input('barcodes', [])
            ), fn ($b) => $b !== '');

            // Unique-per-company is checked per row; this catches duplicates inside the request itself.
            if (count($barcodes) !== count(array_unique($barcodes))) {
                $validator->errors()->add('barcodes', 'Each barcode must be unique.');
            }
        });
    }

    public function messages(): array
    {
        return [
            'companyId.required' => 'Could not work out which company this serial number belongs to.',
            'serial_numbers.min' => 'Enter at least one serial number.',
            'barcode_no.unique'  => 'This barcode is already registered (it may belong to a deleted record).',
            'barcodes.*.unique'  => 'This barcode is already registered (it may belong to a deleted record).',
        ];
    }
}
