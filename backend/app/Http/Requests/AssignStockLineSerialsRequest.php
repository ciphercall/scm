<?php

namespace App\Http\Requests;

use App\Services\InventorySerialAssignmentService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignStockLineSerialsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // permission checks are done via route middleware
    }

    /**
     * Serials arrive as an index-aligned array (with a parallel barcodes array)
     * or as a pasted block separated by new lines / commas / semicolons.
     * Empty rows are dropped and repeated serials are collapsed to the first.
     */
    protected function prepareForValidation(): void
    {
        $serials = $this->input('serial_numbers');
        $barcodes = $this->input('barcodes');

        if (is_string($serials)) {
            [$serials, $barcodes] = [
                preg_split('/[\r\n,;]+/', $serials) ?: [],
                [],
            ];
        }

        $serials = (array) $serials;
        $barcodes = (array) $barcodes;

        $cleanSerials = [];
        $cleanBarcodes = [];
        $seen = [];

        foreach ($serials as $index => $serial) {
            $serial = is_string($serial) ? trim($serial) : $serial;

            if ($serial === null || $serial === '') {
                continue;
            }

            $lower = mb_strtolower((string) $serial);
            if (isset($seen[$lower])) {
                continue;
            }
            $seen[$lower] = true;

            $barcode = $barcodes[$index] ?? null;

            $cleanSerials[] = $serial;
            $cleanBarcodes[] = is_string($barcode) ? trim($barcode) : '';
        }

        $this->merge([
            'serial_numbers' => array_values($cleanSerials),
            'barcodes' => array_values($cleanBarcodes),
        ]);
    }

    public function rules(): array
    {
        return [
            'lineType' => ['required', Rule::in(InventorySerialAssignmentService::LINE_TYPES)],
            'serial_numbers' => ['required', 'array', 'min:1', 'max:500'],
            'serial_numbers.*' => ['string', 'max:128'],
            'barcodes' => ['nullable', 'array'],
            'barcodes.*' => ['nullable', 'string', 'max:128'],
        ];
    }

    public function withValidator($validator): void
    {
        $validator->after(function ($validator) {
            $barcodes = array_filter(array_map(
                fn ($b) => is_string($b) ? trim($b) : '',
                (array) $this->input('barcodes', [])
            ), fn ($b) => $b !== '');

            if (count($barcodes) !== count(array_unique($barcodes))) {
                $validator->errors()->add('barcodes', 'Each barcode must be unique.');
            }
        });
    }

    public function messages(): array
    {
        return [
            'serial_numbers.required' => 'Enter at least one serial number.',
            'serial_numbers.min' => 'Enter at least one serial number.',
            'lineType.in' => 'Unknown stock line type.',
        ];
    }
}
