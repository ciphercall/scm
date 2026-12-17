<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;


class Disposal extends Model
{
    use SoftDeletes;
    protected $guarded = [];

    use SoftDeletes;

    protected $fillable = [
        'disposalNo','companyId','sectorId','wastageId','sectorIds',
        'disposalDate','disposalMethod','description',
        'totalItems','totalQty','originalValue',
        'recoveryValue','lossValue',
        'disposedTo','disposedToContact','invoiceNo',
        'status','attachments','remarks',
        'approvedBy','approvedAt',
        'completedBy','completedAt','createdBy'
    ];

    protected $casts = [
        'disposalDate' => \App\Casts\DateOnlyCast::class,
        'approvedAt' => 'datetime',
        'completedAt' => 'datetime',
        'attachments' => 'array',
        'sectorIds' => 'array'
    ];

    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function wastage() { return $this->belongsTo(Wastage::class, 'wastageId'); }
    public function items() { return $this->hasMany(DisposalItem::class, 'disposalId'); }
    public function approvedBy() { return $this->belongsTo(User::class, 'approvedBy'); }
    public function completedBy() { return $this->belongsTo(User::class, 'completedBy'); }
    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }

      public static function generateDisposalNo()
    {
        return 'DSP-' . now()->format('Ymd') . '-' . strtoupper(Str::random(5));
    }

    public function calculateTotals() {
        $this->totalItems = $this->items()->count();
        $this->totalQty = $this->items()->sum('quantity');
        $this->originalValue = $this->items()->sum('bookValue');
        $this->recoveryValue = $this->items()->sum('recoveryValue');
        $this->lossValue = $this->originalValue - $this->recoveryValue;
        $this->save();
    }

    public function approve($userId) {
         return $this->update(['status' => 'approved', 'approvedBy' => $userId, 'approvedAt' => now()]);
    }
    public function complete($userId) { 
        return $this->update(['status' => 'completed', 'completedBy' => $userId, 'completedAt' => now()]);
    }
    public function cancel() {
         return $this->update(['status' => 'cancelled']);
    }
}



    