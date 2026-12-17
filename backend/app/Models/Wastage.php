<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Wastage extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'wastageNo','companyId','sectorId','wastageDate',
        'wastageType','reason','description','sectorIds',
        'referenceType','referenceId','quarantineEntryIds',
        'totalItems','totalQty','totalValue',
        'responsibleUserId','departmentId',
        'status','photos','attachments','remarks',
        'approvedBy','approvedAt','createdBy'
    ];

    protected $casts = [
        'quarantineEntryIds' => 'array',
        'sectorIds' => 'array',
        'wastageDate' => \App\Casts\DateOnlyCast::class,
        'approvedAt' => 'datetime',
        'photos' => 'array',
        'attachments' => 'array',

    ];

    //  RELATIONSHIPS 
    protected function quarantineEntryIds(): Attribute
    {
        return Attribute::make(
            get: fn ($value) => $value ? json_decode($value, true) : [],
            set: fn ($value) => is_array($value) ? json_encode(array_map('intval', $value)) : json_encode([])
        );
    }

    public function company() { return $this->belongsTo(Company::class, 'companyId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function items() { return $this->hasMany(WastageItem::class, 'wastageId'); }
    public function returnItems() { return $this->hasMany(WastageReturnItem::class, 'wastageId'); }
    public function disposal() { return $this->hasOne(Disposal::class, 'wastageId'); }
    public function responsibleUser() { return $this->belongsTo(User::class, 'responsibleUserId'); }
    public function department() { return $this->belongsTo(Sector::class, 'departmentId'); }
    public function approvedByUser() { return $this->belongsTo(User::class, 'approvedBy'); }
    public function creator() { return $this->belongsTo(User::class, 'createdBy'); }
    public function referenceQuarantineEntry() { return $this->belongsTo(QuarantineEntry::class, 'referenceId'); }

    //  METHODS 

    public static function generateWastageNo()
    {
        return 'WST-' . now()->format('Ymd') . '-' . strtoupper(Str::random(5));
    }

    public function calculateTotals()
    {
        $this->totalItems = $this->items()->count();
        $this->totalQty = $this->items()->sum('quantity');
        $this->totalValue = $this->items()->sum('totalCost');
        $this->save();
    }

    public function submit()
    {
        $this->update(['status' => 'pending_approval']);
    }

    public function approve($userId)
    {
        $this->update([
            'status' => 'approved',
            'approvedBy' => $userId,
            'approvedAt' => now()
        ]);
    }

    public function cancel()
    {
        $this->update(['status' => 'cancelled']);
    }

    public function getReference()
    {
        if (!$this->referenceType || !$this->referenceId) return null;
        return app($this->referenceType)::find($this->referenceId);
    }
}