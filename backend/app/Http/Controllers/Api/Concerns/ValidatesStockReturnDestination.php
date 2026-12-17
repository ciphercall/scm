<?php

namespace App\Http\Controllers\Api\Concerns;

use Illuminate\Http\Request;

trait ValidatesStockReturnDestination
{
    /**
     * @return array<string, mixed>
     */
    protected function validatedStockReturnPayload(Request $request): array
    {
        return $request->validate([
            'returnDestination' => 'nullable|in:source_sector,main_inventory',
            'mainSectorId' => 'nullable|exists:sectors,id',
            'items' => 'nullable|array',
            'items.*.id' => 'required_with:items|integer',
            'items.*.returnQty' => 'nullable|numeric|min:0.0001',
            'items.*.returnDestination' => 'nullable|in:source_sector,main_inventory',
            'items.*.mainSectorId' => 'nullable|exists:sectors,id',
            'items.*.remarks' => 'nullable|string',
        ]);
    }
}
