<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Facades\DB;

class CycleCountPlan extends Model
{
    use SoftDeletes;

    protected $guarded = ['id'];
    protected $casts = ['countTeam' => 'json'];

    // Relationships
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function category() { return $this->belongsTo(Category::class, 'categoryId'); }
    public function counts() { return $this->hasMany(CycleCount::class, 'planId'); }
    public function adjustments() { return $this->hasMany(CountAdjustment::class, 'planId'); }
    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }
    public function updater() { return $this->belongsTo(User::class, 'updatedBy'); }
    public function submitter() { return $this->belongsTo(User::class, 'submittedBy'); }
    public function approvedBy() { return $this->belongsTo(User::class, 'approvedBy'); }
    public function approver() { return $this->belongsTo(User::class, 'approvedBy'); }
    public function assignee() { return $this->belongsTo(User::class, 'assignedTo'); }

    // Business Logic
    public static function generatePlanNo(Company $company)
    {
        $prefix = "CCP-" . strtoupper(substr($company->name, 0, 3)) . "-";
        $last = self::where('companyId', $company->id)->latest('id')->first();
        $number = $last ? (int)str_replace($prefix, '', $last->planNo) + 1 : 1001;
        return $prefix . $number;
    }

    public function generateCountItems()
    {
        return DB::transaction(function () {
            $query = Stock::where('sectorId', $this->sectorId);

            switch ($this->countScope) {
                case 'zone': $query->where('zoneId', $this->zoneId); break;
                case 'category': $query->whereHas('product', fn($q) => $q->where('categoryId', $this->categoryId)); break;
                case 'negative_stock': $query->where('quantity', '<', 0); break;
                case 'expiring': $query->where('expiryDate', '<=', now()->addDays($this->expiryDays)); break;
                case 'abc_class':
                    $query->whereHas('product', function($q) {
                        $q->where('abcClass', $this->abcClass);
                    });
                    break;
                case 'random_sample':
                    $totalStocks = $query->count();
                    $sampleSize = min($this->sampleSize, $totalStocks);
                    $query->inRandomOrder()->limit($sampleSize);
                    break;
            }

            $stocks = $query->get();
            
            foreach ($stocks as $stock) {
                CycleCount::create([
                    'planId' => $this->id,
                    'productId' => $stock->productId,
                    'stockId' => $stock->id,
                    'sectorId' => $this->sectorId,
                    'zoneId' => $this->zoneId,
                    'systemQty' => $stock->quantity,
                    'systemValue' => $stock->quantity * $stock->unitCost,
                    'batchNo' => $stock->batchNo,
                    'status' => 'pending'
                ]);
            }

            $this->update(['totalItems' => $stocks->count(), 'status' => 'scheduled']);
            return $stocks->count();
        });
    }

    public function start()
    {
        if ($this->status !== 'scheduled') throw new \Exception("Plan is not in scheduled state.");
        $this->update(['status' => 'in_progress', 'startDate' => now()]);
    }

    public function complete()
    {
        if ($this->status !== 'in_progress') throw new \Exception("Plan is not in progress state.");
        $this->update(['status' => 'completed', 'endDate' => now()]);
    }
    public function approve()
    {
        if ($this->status !== 'completed') throw new \Exception("Plan is not in completed state.");
        $this->update(['status' => 'approved', 'approvedAt' => now()]);
    }public function cancel()
    {
        if ($this->status !== 'in_progress') throw new \Exception("Plan is not in progress state.");
        $this->update(['status' => 'cancelled', 'endDate' => now()]);
    }

    public function calculateProgress()
    {
        $total = $this->counts()->count();
        $counted = $this->counts()->whereIn('status', ['counted', 'recounted', 'variance_approved'])->count();
        
        $this->update([
            'countedItems' => $counted,
            'varianceItems' => $this->counts()->whereRaw('countedQty != systemQty')->count()
        ]);
        
        return $total > 0 ? ($counted / $total) * 100 : 0;
    }
}