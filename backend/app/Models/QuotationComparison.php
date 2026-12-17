<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class QuotationComparison extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'comparisonNo','rfqId','comparisonDate',
        'comparisonData','evaluationCriteria',
        'recommendedQuotationId','recommendationReason',
        'status','preparedBy','approvedBy','approvedAt'
    ];

    protected $casts = [
        'comparisonData' => 'array',
        'evaluationCriteria' => 'array',
    ];

    public function rfq() { return $this->belongsTo(Rfq::class, 'rfqId'); }
    public function recommendedQuotation()
    {
        return $this->belongsTo(VendorQuotation::class, 'recommendedQuotationId');
    }
    public function preparedByUser() { return $this->belongsTo(User::class, 'preparedBy'); }
    public function approvedByUser() { return $this->belongsTo(User::class, 'approvedBy'); }

    public function generateComparisonNo(): string
    {
        return 'CMP-' . now()->format('YmdHis');
    }

    public function generateComparison(): void
    {
        $this->update(['status' => 'completed']);
    }

    public function recommend(VendorQuotation $quotation): void
    {
        $this->update([
            'recommendedQuotationId' => $quotation->id,
            'status' => 'approved',
            'approvedBy' => auth()->id(),
            'approvedAt' => now(),
        ]);
    }
}
