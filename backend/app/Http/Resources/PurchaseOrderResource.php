<?php

namespace App\Http\Resources;

use Illuminate\Http\Resources\Json\JsonResource;

class PurchaseOrderResource extends JsonResource
{

        // helper inside PurchaseOrderResource
       
private function userWithSignature($user): ?array
{
    if (!$user) {
        return null;
    }

    $filename = $user->signature
        ? basename(trim($user->signature))
        : null;

    $directory = trim(
        config('imagepath.signature'),
        '/'
    );

    return [
        'id' => $user->id,
        'name' => $user->name,
        'username' => $user->username,

        'signature' => $filename
            ? '/' . $directory
                . '/' . rawurlencode($filename)
            : null,

        'signaturePng' => $filename
            ? '/api/v2/signature-image/'
                . rawurlencode($filename)
            : null,
    ];
}

    public function toArray($request)
    {
        $vendor = $this->relationLoaded('vendor') ? $this->vendor : null;
        $employee = $this->relationLoaded('concernPerson')
            ? $this->concernPerson
            : null;
        $company = $this->relationLoaded('company') ? $this->company : null;
        $quotation = $this->relationLoaded('quotation') ? $this->quotation : null;
        $purchaseRequisition = $this->relationLoaded('purchaseRequisition') ? $this->purchaseRequisition : null;
        $itemsCount = $this->items_count ?? ($this->relationLoaded('items') ? $this->items->count() : 0);

        return [
            'id' => $this->id,
            'poNo' => $this->poNo,
            'quotationId' => $this->quotationId,
            'prId' => $this->prId,
            'rfqId' => $this->rfqId,
            'vendorId' => $this->vendorId,
            'poConcernPerson' => $this->poConcernPerson,
            'concernPerson' => $employee ? [
                'id' => $employee->id,
                'name' => trim(($employee->first_name ?? '') . ' ' . ($employee->last_name ?? '')),
                'empId' => $employee->emp_id ?? null,
            ] : null,
            'companyId' => $this->companyId,
            'sectorId' => $this->sectorId,
            'projectId' => $this->projectId,
            'departmentId' => $this->departmentId,
            'purchaseType' => $this->purchaseType,
            'poDate' => $this->poDate,
            'expectedDeliveryDate' => $this->expectedDeliveryDate,
            'validUntil' => $this->validUntil,
            'status' => $this->status,
            'currency' => $this->currency,
            'exchangeRate' => $this->exchangeRate,
            'paymentTerms' => $this->paymentTerms,
            'paymentTermDays' => $this->paymentTermDays,
            'deliveryTerms' => $this->deliveryTerms,
            'deliveryMethod' => $this->deliveryMethod,
            'slipNumber' => $this->slipNumber,
            'deliveryAddress' => $this->deliveryAddress,
            'billingAddress' => $this->billingAddress,
            'note' => $this->note,
            'internalNote' => $this->internalNote,
            'subtotal' => $this->subtotal,
            'taxAmount' => $this->taxAmount,
            'discountAmount' => $this->discountAmount,
            'discountPercent' => $this->discountPercent,
            'freightCharges' => $this->freightCharges,
            'deliveryExpense' => $this->deliveryExpense,
            'otherCharges' => $this->otherCharges,
            'additionalExpense' => $this->additionalExpense,
            'additionalExpenseReason' => $this->additionalExpenseReason,
            'partialDeliveryAllowed' => $this->partialDeliveryAllowed,
            'isMultiDelivery' => $this->isMultiDelivery,
            'isFoc' => $this->isFoc,
            'grandTotal' => $this->grandTotal,
            'vendor' => $vendor ? [
                'id' => $vendor->id,
                'display_name' => $vendor->display_name,
                'legal_name' => $vendor->legal_name,
                'vendor_code' => $vendor->vendor_code,
                'phone' => $vendor->phone,
                'email' => $vendor->email,
            ] : null,

            'company' => $company ? [
                'id' => $company->id,
                'nameEn' => $company->nameEn,
                'nameBn' => $company->nameBn,
            ] : null,
            'sector' => $this->whenLoaded('sector', fn () => $this->sector ? [
                'id' => $this->sector->id,
                'name' => $this->sector->name,
                'salesPointName' => $this->sector->salesPointName,
                'inchargeAddress' => $this->sector->inchargeAddress ?? null,
            ] : null),
            'project' => $this->whenLoaded('project', fn () => $this->project ? [
                'id' => $this->project->id,
                'projectName' => $this->project->projectName,
                'projectCode' => $this->project->projectCode,
            ] : null),
            'quotation' => $quotation ? [
                'id' => $quotation->id,
                'quotationNo' => $quotation->quotationNo,
                'vendorQuotationNo' => $quotation->vendorQuotationNo,
                'rfqId' => $quotation->rfqId,
                'vendorId' => $quotation->vendorId,
                'status' => $quotation->status,
                'grandTotal' => $quotation->grandTotal,
            ] : null,
            'purchaseRequisition' => $purchaseRequisition ? [
                'id' => $purchaseRequisition->id,
                'prNo' => $purchaseRequisition->prNo,
                'title' => $purchaseRequisition->title,
                'status' => $purchaseRequisition->status,
                'companyId' => $purchaseRequisition->companyId,
                'sectorId' => $purchaseRequisition->sectorId,
            ] : null,
            'totals' => [
                'subtotal' => $this->subtotal,
                'tax' => $this->taxAmount,
                'grandTotal' => $this->grandTotal,
            ],
            'receivedPercentage' => $this->receivedPercentage,
            'itemsCount' => $itemsCount,
            'relatedCounts' => [
                'items' => $itemsCount,
                'deliverySchedules' => $this->delivery_schedules_count ?? ($this->relationLoaded('deliverySchedules') ? $this->deliverySchedules->count() : 0),
                'approvals' => $this->approvals_count ?? ($this->relationLoaded('approvals') ? $this->approvals->count() : 0),
                'grns' => $this->grns_count ?? null,
                'invoices' => $this->supplier_invoices_count ?? null,
            ],
            'items' => $this->when($this->relationLoaded('items'), fn () => PurchaseOrderItemResource::collection($this->items)),
            'deliverySchedules' => $this->when($this->relationLoaded('deliverySchedules'), fn () => PoDeliveryScheduleResource::collection($this->deliverySchedules)),
            'approvals' => $this->when($this->relationLoaded('approvals'), fn () => PoApprovalResource::collection($this->approvals)),
            'canEdit' => $this->canEdit(),
            'canSubmit' => $this->canSubmit(),
            'canApprove' => $this->canApprove(),
            'submittedAt' => $this->submittedAt,
            'approvedAt' => $this->approvedAt,
            'sentAt' => $this->sentAt,
            'acknowledgedAt' => $this->acknowledgedAt,
            'createdAt' => $this->created_at,
            'updatedAt' => $this->updated_at,
            'creator'   => $this->whenLoaded('creator',   fn () => $this->userWithSignature($this->creator)),
            'submitter' => $this->whenLoaded('submitter', fn () => $this->userWithSignature($this->submitter)),
            'approver'  => $this->whenLoaded('approver',  fn () => $this->userWithSignature($this->approver)),

            'sender' => $this->whenLoaded('sender', function () {
                return [
                    'id' => $this->sender?->id,
                    'name' => $this->sender?->name,
                    'username' => $this->sender?->username,
                ];
            }),
           

           

        ];
    }
}
