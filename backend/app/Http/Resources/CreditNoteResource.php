<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CreditNoteResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'creditNoteNo' => $this->creditNoteNo,

            'vendorId' => $this->vendorId,
            'vendor' => $this->whenLoaded('vendor'),

            'invoiceId' => $this->invoiceId,
            'invoice' => $this->whenLoaded('invoice'),

            'grnId' => $this->grnId,
            'grn' => $this->whenLoaded('grn'),

            'companyId' => $this->companyId,
            'company' => $this->whenLoaded('company'),

            'creditNoteDate' => $this->creditNoteDate,
            'reason' => $this->reason,

            'amount' => $this->amount,
            'taxAmount' => $this->taxAmount,
            'totalAmount' => $this->totalAmount,
            'usedAmount' => $this->usedAmount,
            'balanceAmount' => $this->balanceAmount,

            'description' => $this->description,
            'items' => $this->items,
            'attachments' => $this->attachments,

            'status' => $this->status,

            'createdBy' => $this->whenLoaded('creator'),
            'approvedBy' => $this->whenLoaded('approver'),

            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}

