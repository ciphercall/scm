<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreMaterialReturnItemRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'returnId' => 'required|integer|exists:material_returns,id',
            'productId' => 'required|integer|exists:products,id',
            'issueItemId' => 'nullable|integer|exists:material_issue_items,id',
            'stockId' => 'nullable|integer|exists:stocks,id',

            // Custody scope for direct stock lines — names which custody
            // bucket on the in-custody row this line draws from, so accept-
            // time assignment draining is deterministic on mixed-custody rows.
            'custodyType' => 'nullable|string|max:30',
            'custodyHolderId' => 'nullable|integer',

            // Quantities
            'returnedQty' => 'required|numeric|min:0.0001',
            'acceptedQty' => 'nullable|numeric|min:0',
            'rejectedQty' => 'nullable|numeric|min:0',
            'uomId' => 'nullable|integer|exists:units,id',
            'uom' => 'nullable|string|max:50',

            // Cost
            'unitCost' => 'nullable|numeric|min:0',
            'totalCost' => 'nullable|numeric|min:0',

            // Condition
            'condition' => 'nullable|in:good,damaged,expired,needs_repair',

            // Batch / Lot
            'batchNo' => 'nullable|string|max:100',
            'lotNo' => 'nullable|string|max:100',

            // Status
            'status' => 'nullable|in:pending,inspected,accepted,rejected,restocked',

            'inspectionRemarks' => 'nullable|string|max:500',
            'remarks' => 'nullable|string|max:500',
        ];
    }
}
