<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PoDeliverySchedule extends Model
{
   protected $fillable = [
    'poId',
    'poItemId',
    'sectorId',
    'scheduleNo',
    'scheduledDate',
    'scheduledQty',
    'deliveredQty',
    'status',
    'deliveryNoteNo',
    'vehicleNo',
    'driverName',
    'driverPhone',
    'remarks',
];

     protected $casts = [
        'scheduledDate' => \App\Casts\DateOnlyCast::class,
        'scheduledQty' => 'decimal:4',
        'deliveredQty' => 'decimal:4',
    ];

    public function purchaseOrder() { return $this->belongsTo(PurchaseOrder::class, 'poId'); }
    public function sector() { return $this->belongsTo(Sector::class, 'sectorId'); }
    public function poItem() { return $this->belongsTo(PurchaseOrderItem::class, 'poItemId'); }

    public function isOverdue(): bool
    {
        return $this->scheduledDate < now() && $this->status !== 'delivered';
    }
}
