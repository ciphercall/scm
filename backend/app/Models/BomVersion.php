<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class BomVersion extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'bomId', 'version', 'effectiveFrom', 'effectiveTo', 'isCurrentVersion',
        'createdBy','changeReason', 'snapshot',
    ];

    protected $casts = [
        'snapshot'=>'array',
        'effectiveFrom' => \App\Casts\DateOnlyCast::class,
        'effectiveTo' => \App\Casts\DateOnlyCast::class,
        'isCurrentVersion' => 'boolean',
    ];

    // Relationships
   

    public function bom()
    {
        return $this->belongsTo(Bom::class, 'bomId');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'createdBy');
    }

    public function restore()
    {
        $this->bom->update($this->snapshot);
    }


}
