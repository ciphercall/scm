<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PutawayItemResource extends JsonResource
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
            'putawayId' => $this->putawayId,
            'grnItemId' => $this->grnItemId,
            'grnItem' => $this->relationLoaded('grnItem') && $this->grnItem ? [
                'id' => $this->grnItem->id,
                'grnId' => $this->grnItem->grnId,
                'productId' => $this->grnItem->productId,
                'receivedQty' => $this->grnItem->receivedQty,
                'acceptedQty' => $this->grnItem->acceptedQty,
                'rejectedQty' => $this->grnItem->rejectedQty,
                'uomId' => $this->grnItem->uomId,
                'uomName' => $this->grnItem->relationLoaded('unit') && $this->grnItem->unit
                    ? $this->grnItem->unit->name
                    : null,
                'uom' => $this->grnItem->relationLoaded('unit') && $this->grnItem->unit
                    ? $this->grnItem->unit->name
                    : null,
                'unitPrice' => $this->grnItem->unitPrice,
                'totalAmount' => $this->grnItem->totalAmount,
                'batchNo' => $this->grnItem->batchNo,
                'lotNo' => $this->grnItem->lotNo,
                'serialNo' => $this->grnItem->serialNo,
                'expiryDate' => $this->formatDate($this->grnItem->expiryDate ?? null),
                'status' => $this->grnItem->status,
            ] : null,
            'qcInspectionId' => $this->qcInspectionId,
            'qcInspection' => $this->relationLoaded('qcInspection') && $this->qcInspection ? [
                'id' => $this->qcInspection->id,
                'inspectionNo' => $this->qcInspection->inspectionNo,
                'code' => $this->qcInspection->inspectionNo,
                'result' => $this->qcInspection->result,
                'status' => $this->qcInspection->status,
            ] : null,
            'productId' => $this->productId,
            'productName' => $this->relationLoaded('product') && $this->product ? ($this->product->productName ?? $this->product->productId ?? null) : null,
            'product' => $this->relationLoaded('product') && $this->product ? [
                'id' => $this->product->id,
                'productId' => $this->product->productId,
                'productName' => $this->product->productName,
                'unitId' => $this->product->unitId,
                'categoryId' => $this->product->categoryId,
                'subCategoryId' => $this->product->subCategoryId,
                'childCategoryId' => $this->product->childCategoryId,
            ] : null,
            'suggestedSectorId' => $this->suggestedSectorId,
            'suggestedSector' => $this->relationLoaded('suggestedSector') && $this->suggestedSector ? [
                'id' => $this->suggestedSector->id,
                'name' => $this->suggestedSector->name,
            ] : null,
            'actualSectorId' => $this->actualSectorId,
            'actualSector' => $this->relationLoaded('actualSector') && $this->actualSector ? [
                'id' => $this->actualSector->id,
                'name' => $this->actualSector->name,
            ] : null,
            'quantity' => $this->quantity,
            'putawayQty' => $this->putawayQty,
            'uom' => $this->uom,
            'batchNo' => $this->batchNo,
            'lotNo' => $this->lotNo,
            'serialNo' => $this->serialNo,
            'expiryDate' => $this->formatDate($this->expiryDate),
            'status' => $this->status,
            'remarks' => $this->remarks,
            'skipReason' => $this->skipReason ?? null,
            'created_at' => $this->formatDateTime($this->created_at),
            'updated_at' => $this->formatDateTime($this->updated_at),
        ];
    }

    private function formatDate(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return \Carbon\Carbon::parse($value)->format('Y-m-d');
    }

    private function formatDateTime(mixed $value): ?string
    {
        if (!$value) {
            return null;
        }

        return \Carbon\Carbon::parse($value)->toISOString();
    }
}