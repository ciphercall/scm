<?php

namespace App\Http\Requests\Integration;

use Illuminate\Foundation\Http\FormRequest;

/**
 * Public integration payload for a Vehicle-Wise stock issue.
 * See docs/INTEGRATION_TRANSPORT_STOCK_ISSUE.md.
 */
class StoreVehicleStockIssueRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'vehicleName' => 'required|string|max:150',
            'quantity' => 'required|numeric|gt:0',
            // Optional issuing-sector override. Type-loose: callers may send a
            // name, a numeric id, or an object carrying
            // name/sectorName/id/sectorId/sectorCode.
            'sector' => 'nullable',
            'sectorName' => 'nullable',
            'sectorId' => 'nullable',
            // Synced HRM/Transport sector code — the authoritative identifier
            // when supplied (sector ids differ across the two systems).
            'sectorCode' => 'nullable|integer',
            // Optional product override. Type-loose: name, numeric id, or object.
            'product' => 'nullable',
            'productName' => 'nullable',
            'productId' => 'nullable',
            'driverName' => 'nullable|string|max:150',
            'mechanicName' => 'nullable|string|max:150',
            'odometer' => 'nullable|integer|min:0',
            'issueDate' => 'nullable|string|max:40',
            'remarks' => 'nullable|string|max:2000',
            'externalReference' => 'nullable|string|max:150',
        ];
    }
}
