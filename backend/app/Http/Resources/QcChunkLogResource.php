<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Resource shape for a single qc_chunk_logs row. Returned only on detail/show
 * payloads of the inspection — never in compact/index responses.
 */
class QcChunkLogResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $recorded = $this->relationLoaded('recordedByUser') ? $this->recordedByUser : null;

        return [
            'id'               => $this->id,
            'inspectionId'     => $this->inspectionId,
            'qcInspectionNo'   => $this->when(
                $this->relationLoaded('inspection') && $this->inspection,
                fn () => $this->inspection->inspectionNo
            ),
            // Derived from the reverse relation (the FK lives on the GRN
            // row as goods_receive_notes.qcChunkLogId, not on this table) —
            // consumers like GrnForm.jsx's pending-chunk filter
            // (`!log?.grnId && !log?.grn`) need this to tell whether the
            // chunk is already linked to a GRN.
            'grnId'            => $this->when(
                $this->relationLoaded('grn') && $this->grn,
                fn () => $this->grn->id
            ),
            'grn'              => $this->when(
                $this->relationLoaded('grn') && $this->grn,
                fn () => [
                    'id'     => $this->grn->id,
                    'grnNo'  => $this->grn->grnNo,
                    'status' => $this->grn->status,
                ]
            ),
            'challanNo'        => $this->challanNo,
            'lotNo'            => $this->lotNo,
            'batchNo'          => $this->batchNo,
            'serialNo'         => $this->serialNo,
            'expiryDate'       => $this->expiryDate ? \Carbon\Carbon::parse($this->expiryDate)->toDateString() : null,
            'challanQty'       => (float) ($this->challanQty ?? 0),
            'passedQtyDelta'   => (float) ($this->passedQtyDelta ?? 0),
            'failedQtyDelta'   => (float) ($this->failedQtyDelta ?? 0),
            'passedQtyTotal'   => (float) ($this->passedQtyTotal ?? 0),
            'failedQtyTotal'   => (float) ($this->failedQtyTotal ?? 0),
            'parameterResults' => $this->parameterResults,
            'remarks'          => $this->remarks,
            'recordedBy'     => $this->recordedBy,
            'recordedByName' => $recorded?->name ?? $recorded?->username ?? null,
            'recordedByUser' => $recorded ? [
                'id'       => $recorded->id,
                'name'     => $recorded->name,
                'username' => $recorded->username,
                'email'    => $recorded->email,
            ] : null,
            'recordedAt'     => $this->recordedAt ? \Carbon\Carbon::parse($this->recordedAt)->toISOString() : null,
            'created_at'     => $this->created_at ? \Carbon\Carbon::parse($this->created_at)->toISOString() : null,
            'updated_at'     => $this->updated_at ? \Carbon\Carbon::parse($this->updated_at)->toISOString() : null,
        ];
    }
}
