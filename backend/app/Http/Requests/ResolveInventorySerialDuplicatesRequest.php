<?php

namespace App\Http\Requests;

use App\Services\InventorySerialService;
use Illuminate\Foundation\Http\FormRequest;

class ResolveInventorySerialDuplicatesRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // permission checks are done via route middleware
    }

    /** Serial numbers are unique per company, so the company has to be known first. */
    protected function prepareForValidation(): void
    {
        $this->merge([
            'companyId' => app(InventorySerialService::class)->resolveCompanyId(
                $this->input('companyId'),
                $this->input('productId'),
                $this->user()
            ),
        ]);

        $this->normalizeSerials();
    }

    /** Trim and re-index the submitted and the reserved serial lists. */
    protected function normalizeSerials(): void
    {
        $this->merge([
            'serials'  => $this->normalizedList('serials'),
            'reserved' => $this->normalizedList('reserved'),
        ]);
    }

    /** @return array<int,string> */
    private function normalizedList(string $key): array
    {
        return array_values(array_filter(array_map(
            fn ($value) => is_string($value) ? trim($value) : ((string) $value),
            (array) $this->input($key, [])
        ), fn ($value) => $value !== ''));
    }

    public function rules(): array
    {
        return [
            'companyId'  => ['required', 'integer'],
            'productId'  => ['required', 'integer', 'exists:products,id'],

            'serials'    => ['required', 'array', 'max:500'],
            'serials.*'  => ['string', 'max:128'],
            'reserved'   => ['nullable', 'array'],
            'reserved.*' => ['string', 'max:128'],
        ];
    }
}
