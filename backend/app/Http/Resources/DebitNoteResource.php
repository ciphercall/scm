<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DebitNoteResource extends JsonResource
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
            'debitNoteNo' => $this->debitNoteNo,

            'vendorId' => $this->vendorId,
            'vendor' => $this->whenLoaded('vendor'),

            'invoiceId' => $this->invoiceId,
            'invoice' => $this->whenLoaded('invoice'),

            'companyId' => $this->companyId,
            'company' => $this->whenLoaded('company'),

            'debitNoteDate' => $this->debitNoteDate,
            'reason' => $this->reason,

            'amount' => $this->amount,
            'taxAmount' => $this->taxAmount,
            'totalAmount' => $this->totalAmount,
            'paidAmount' => $this->paidAmount,
            'balanceAmount' => $this->balanceAmount,

            'description' => $this->description,
            'attachments' => $this->attachments,

            'status' => $this->status,

            'createdBy' => $this->whenLoaded('creator'),

            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];

    }
}
