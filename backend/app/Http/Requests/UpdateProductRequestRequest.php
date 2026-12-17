<?php

namespace App\Http\Requests;

use App\Http\Requests\Concerns\ValidatesProductRequestCategories;
use App\Models\Sector;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateProductRequestRequest extends FormRequest
{
    use ValidatesProductRequestCategories;

   public function authorize(): bool
    {
        return true;
    }

    protected function prepareForValidation(): void
    {
        $sectorId = $this->input('sectorId');
        $derivedCompanyId = $sectorId ? Sector::query()->whereKey($sectorId)->value('companyId') : null;

        $requestedDepartmentId = $this->filled('departmentId') ? $this->input('departmentId') : null;
        $items = $this->normalizeProductRequestItems($this->input('items', []), $requestedDepartmentId);
        $derivedDepartmentId = $requestedDepartmentId ?: collect($items)->pluck('departmentId')->filter()->first();

        $this->merge([
            'companyId' => $derivedCompanyId ?: ($this->filled('companyId') ? $this->input('companyId') : null),
            'departmentId' => $derivedDepartmentId ?: null,
            'projectId' => $this->filled('projectId') ? $this->input('projectId') : null,
                'toSectorId' => $this->filled('toSectorId') ? $this->input('toSectorId') : null,
            'vehicleId' => $this->filled('vehicleId') ? $this->input('vehicleId') : null,
            'items' => $items,
        ]);
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator) {
            $this->validateSingleProductCategory($validator, $this->input('items', []));
        });
    }

    public function rules(): array
    {
        $productRequest = $this->route('productRequest');

        return [
            'requestNo' => [
                'nullable',
                'string',
                'max:50',
                Rule::unique('product_requests', 'requestNo')->ignore($productRequest?->id),
            ],
            'requestType' => 'required|in:consumption,production,repair,capex,maintenance,project,vehicle_maintenance,transport,other',
            'vehicleId' => 'nullable|integer|required_if:requestType,vehicle_maintenance,transport',
            'priority' => 'required|in:low,medium,high,urgent',
            'requiredDate' => 'required|date|after_or_equal:today',
            'reason' => 'nullable|string',
            'justification' => 'nullable|string',
            'companyId' => 'required|exists:companies,id',
            'sectorId' => 'required|exists:sectors,id',
            'toSectorId' => 'nullable|exists:sectors,id',
            'departmentId' => 'required|exists:departments,id',
            'projectId' => 'nullable|exists:projects,id',
            'totalAmount' => 'nullable|numeric|min:0',
            'budgetLimit' => 'nullable|numeric|min:0',
            'budgetExceeded' => 'nullable|boolean',
            'attachments' => 'nullable|array',
            'attachments.*' => 'nullable|string|max:255',
            'items' => 'required|array|min:1',
            'items.*.productId' => 'required|exists:products,id',
            'items.*.departmentId' => 'required|exists:departments,id',
            'items.*.requestedQty' => 'required|numeric|min:0.0001',
            'items.*.uomId' => 'nullable|integer|exists:units,id',
            'items.*.conversionFactor' => 'nullable|numeric|min:0',
            'items.*.baseQuantity' => 'nullable|numeric|min:0',
            'items.*.unit' => 'nullable|string|max:100',
            'items.*.estimatedUnitPrice' => 'nullable|numeric|min:0',
            'items.*.remarks' => 'nullable|string',
            'items.*.withSample' => 'nullable|boolean',
            'items.*.image' => 'nullable|string|max:255',
            'items.*.multiImage'  => 'nullable|array',
            'items.*.multiImage.*'=> 'required|string',
            'items.*.status' => 'nullable|string|max:50',
            'items.*.specifications' => 'nullable|string',
        ];
    }
}