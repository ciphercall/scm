<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ComplianceReport extends Model
{
    protected $guarded = ['id'];
    protected $casts = ['reportData' => 'json', 'summary' => 'json', 'parameters' => 'json'];

    // Relationships
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function generator() { return $this->belongsTo(User::class, 'generatedBy'); }

    // Methods
    public function generate()
    {
        
        if ($this->reportType === 'inventory_accuracy') {
            $data = CycleCount::whereBetween('created_at', [$this->periodStart, $this->periodEnd])
                ->when($this->sectorId, fn($q) => $q->where('sectorId', $this->sectorId))
                ->get();

            $totalValue = $data->sum('systemValue');
            $varianceValue = abs($data->sum('varianceValue'));
            
            $accuracyRate = $totalValue > 0 ? (1 - ($varianceValue / $totalValue)) * 100 : 100;

            $this->reportData = $data;
            $this->summary = [
                'accuracy_rate' => round($accuracyRate, 2),
                'total_variance_value' => $varianceValue,
                'total_items_checked' => $data->count()
            ];
            
            $this->status = 'generated';
            $this->generatedAt = now();
            $this->save();
        }
    }

    public function finalize($userId)
    {
        $this->update([
            'status' => 'finalized',
            'finalizedBy' => $userId,
            'finalizedAt' => now()
        ]);
    }
}