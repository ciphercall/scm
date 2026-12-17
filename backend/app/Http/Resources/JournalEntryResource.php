<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class JournalEntryResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $company = $this->resource->relationLoaded('company') ? $this->company : null;
        $debitSubGroup = $this->resource->relationLoaded('debitSubGroup') ? $this->debitSubGroup : null;
        $debitHead = $this->resource->relationLoaded('debitHead') ? $this->debitHead : null;
        $creditSubGroup = $this->resource->relationLoaded('creditSubGroup') ? $this->creditSubGroup : null;
        $creditHead = $this->resource->relationLoaded('creditHead') ? $this->creditHead : null;
        $createdBy = $this->resource->relationLoaded('createdByUser') ? $this->createdByUser : null;
        $modifiedBy = $this->resource->relationLoaded('modifiedByUser') ? $this->modifiedByUser : null;
        $approvedBy = $this->resource->relationLoaded('appByUser') ? $this->appByUser : null;

        return [
            'id' => $this->id,
            'voucherNo' => $this->voucherNo,
            'voucherDate' => $this->voucherDate,
            'approvedDate' => $this->approvedDate ?? null,
            'company' => [
                'id' => $company->id ?? null,
                'nameEn' => $company->nameEn ?? null,
            ],
            'debitSubGroup' => [
                'id' => $debitSubGroup->id ?? null,
                'name' => $debitSubGroup->name ?? null,
            ],
            'debitHead' => [
                'id' => $debitHead->id ?? null,
                'name' => $debitHead->name ?? null,
            ],
           // 'debitSubGroup' =>$this->debitSubGroup->name ?? null,
            //'debitHead' => $this->debitHead->name ?? null,
            'debit' => $this->debit,
            //'creditSubGroup' => $this->creditSubGroup->name ?? null,
            //'creditHead' => $this->creditHead->name ?? null,
            'creditSubGroup' => [
                'id' => $creditSubGroup->id ?? null,
                'name' => $creditSubGroup->name ?? null,
            ],
            'creditHead' => [
                'id' => $creditHead->id ?? null,
                'name' => $creditHead->name ?? null,
            ],
            'credit' => $this->credit,
            'checkNo' => $this->checkNo ?? null,
            'checkDate' => $this->checkDate ?? null,
            'trxId' => $this->trxId ?? null,
            'ref' => $this->ref ?? null,
            'note' => $this->note ?? null,
            'createdBy' => $createdBy->name ?? null,
            'modifiedBy' => $modifiedBy->name ?? null,
            'appBy' => $approvedBy->name ?? null,
            'status' => $this->status
        ];
    }
}