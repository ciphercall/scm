<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesProductRequestCategories;
use App\Models\ProductRequest;
use App\Models\ProductRequestItem;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class UpdateProductRequestItemRequest extends FormRequest
{
    use ValidatesProductRequestCategories;

    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        /** @var ProductRequest|null $productRequest */
        $productRequest = $this->route('productRequest');
        $item = $this->normalizeProductRequestItems([
            $this->all(),
        ], $this->filled('departmentId') ? $this->input('departmentId') : $productRequest?->departmentId)[0] ?? [];

        $this->replace($item);
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            /** @var ProductRequest|null $productRequest */
            $productRequest = $this->route('productRequest');
            /** @var ProductRequestItem|null $item */
            $item = $this->route('item');
            $existingProductIds = $productRequest?->items()
                ->when($item?->id, fn ($query) => $query->whereKeyNot($item->id))
                ->pluck('productId')
                ->all() ?? [];
            $this->validateSingleProductCategory($validator, [$this->all()], $existingProductIds);
        });
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, \Illuminate\Contracts\Validation\ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'productId' => 'required|exists:products,id',
            'departmentId' => 'required|exists:departments,id',
            'requestedQty' => 'required|numeric|min:0.0001',
            'uomId' => 'nullable|integer|exists:units,id',
            'unit' => 'nullable|string|max:100',
            'estimatedUnitPrice' => 'nullable|numeric|min:0',
            'remarks' => 'nullable|string',
            'image' => 'nullable|string|max:255',
            'multiImage'  => 'nullable|array',
            'multiImage.*'=> 'required|string',
            'status' => 'nullable|in:pending,approved,partially_issued,issued,rejected,cancelled',
            'specifications' => 'nullable|string',
        ];
    }
}
