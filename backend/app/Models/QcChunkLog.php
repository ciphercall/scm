<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Append-only audit row for a single chunk of QC progress.
 *
 * One row is written per QcService::recordResults() call where either
 * passedQty or failedQty actually moved. Captures the delta against the
 * inspection's previous totals plus the cumulative position post-chunk.
 *
 * @property int $id
 * @property int $inspectionId
 * @property string|null $challanNo
 * @property float $passedQtyDelta
 * @property float $failedQtyDelta
 * @property float $passedQtyTotal
 * @property float $failedQtyTotal
 * @property int|null $recordedBy
 * @property \Carbon\Carbon $recordedAt
 * @property string|null $remarks
 */
class QcChunkLog extends Model
{
    use HasFactory;

    protected $table = 'qc_chunk_logs';

    protected $fillable = [
        'inspectionId',
        'challanNo',
        'lotNo',
        'challanQty',
        'passedQtyDelta',
        'failedQtyDelta',
        'passedQtyTotal',
        'failedQtyTotal',
        'batchNo',
        'serialNo',
        'expiryDate',
        'parameterResults',
        'recordedBy',
        'recordedAt',
        'remarks',
    ];

    protected function casts(): array
    {
        return [
            'challanQty'    => 'float',
            'passedQtyDelta'  => 'float',
            'failedQtyDelta'  => 'float',
            'passedQtyTotal'  => 'float',
            'failedQtyTotal'  => 'float',
            'parameterResults' => 'array',
            'expiryDate'      => \App\Casts\DateOnlyCast::class,
            'recordedAt'      => 'datetime',
        ];
    }

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(QcInspection::class, 'inspectionId');
    }

    public function recordedByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recordedBy');
    }

    /**
     * The chunk GRN auto-created by GrnService::createOrAppendChunkFromQcChunk
     * for this chunk log row. Null until the hook has run.
     */
    public function failedItem(): HasOne
    {
        return $this->hasOne(QcFailedItem::class, 'qcChunkLogId');
    }

    public function grn(): HasOne
    {
        return $this->hasOne(GoodsReceiveNote::class, 'qcChunkLogId');
    }
}
