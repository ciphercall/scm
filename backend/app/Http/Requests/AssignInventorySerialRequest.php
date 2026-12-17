<?php

namespace App\Http\Requests;

use App\Services\InventorySerialSourceService;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignInventorySerialRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // permission checks are done via route middleware
    }

    /** Accepts an array, or a pasted block separated by new lines / commas / semicolons. */
    protected function prepareForValidation(): void
    {
        $serials = $this->input('serial_numbers');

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
        return [
            'source'           => ['required', Rule::in(array_keys(InventorySerialSourceService::SOURCES))],
            'documentId'       => ['required', 'integer'],
            'itemId'           => ['required', 'integer'],
            'batchId'          => ['nullable', 'string', 'max:64'],
            'serial_numbers'   => ['required', 'array', 'min:1', 'max:500'],
            'serial_numbers.*' => ['string', 'max:128'],
        ];
    }

    public function messages(): array
    {
        return [
            'serial_numbers.required' => 'Enter at least one serial number.',
            'serial_numbers.min'      => 'Enter at least one serial number.',
        ];
    }
}
