<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BankLedgerResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $company = $this->resource->relationLoaded('company') ? $this->company : null;
        $sector = $this->resource->relationLoaded('sector') ? $this->sector : null;
        $bank = $this->resource->relationLoaded('bank') ? $this->bank : null;
        $approvedBy = $this->resource->relationLoaded('approvedBy') ? $this->approvedBy : null;

        return [
            'id' => $this->id,
            'company' => [
                'id' => $company->id ?? null,
                'nameEn' => $company->nameEn ?? null,
            ],
            'sector' => [
                'id' => $sector->id ?? null,
                'name' => $sector->name ?? null,
            ],
            //'bankId' => $this->bankId,
            'bank' => [
                'id' => $bank->id ?? null,
                'bankName' => $bank->bankName ?? null,
                'accountNo' => $bank->accountNo ?? null,
            ],
            'trId' => $this->trId,
            'trType' => $this->trType,
            'trDate' => $this->trDate,
            'companyBalance' => $this->companyBalance,
            'sectorBalance' => $this->sectorBalance,
            'amount' => $this->amount,
            'balance' => $this->balance,
            'particular' => $this->particular,
            'note' => $this->note,
            'appBy' => $approvedBy->name ?? null,
        ];
    }
}
