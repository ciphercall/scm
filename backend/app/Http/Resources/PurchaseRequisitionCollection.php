<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\ResourceCollection;

class PurchaseRequisitionCollection extends ResourceCollection
{
    public function toArray(Request $request): array
    {
        return [
            'data' => $this->collection->map(fn ($pr) => [
                'id' => $pr->id,
                'prNo' => $pr->prNo,
                'status' => $pr->status,
                'priority' => $pr->priority,
                'prDate' => $pr->prDate,
                'requiredDate' => $pr->requiredDate,
                'grandTotal' => $pr->grandTotal,
                'currency' => $pr->currency,
                'orderedPercentage' => $pr->orderedPercentage,
                'procurementProgressPercentage' => $pr->procurementProgressPercentage ?? 0,
                'company' => $pr->company?->name,
                'createdAt' => $pr->created_at,
            ]),
        ];
    }
}
