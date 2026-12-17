<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MaterialIssueItem extends Model
{
   protected $guarded = ['id'];

    protected $casts = [
        'requestedQty' => 'float',
        'approvedQty' => 'float',
        'issuedQty' => 'float',
        'returnedQty' => 'float',
        'reversedQty' => 'float',
        'unitCost' => 'float',
        'totalCost' => 'float',
        'reversedAt' => 'datetime',
        'stockCondition' => 'string',
    ];
//     protected $fillable = [
//     'issueId', 'productId', 'requestedQty', 'approvedQty', 
//     'issuedQty', 'returnedQty', 'uom', 'status', 'remarks',
//     'unitCost', 'totalCost' 
// ];

    public function issue() { return $this->belongsTo(MaterialIssue::class, 'issueId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function stock() { return $this->belongsTo(Stock::class, 'stockId'); }
    public function reservation() { return $this->belongsTo(StockReservation::class, 'reservationId'); }
    public function returnItems() { return $this->hasMany(MaterialReturnItem::class, 'issueItemId'); }
    public function quarantineItems() { return $this->hasMany(QuarantineItem::class, 'quarantineItemId'); }
    public function usedStock() { return $this->belongsTo(Stock::class, 'usedStockId'); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }

    public function approve($qty) {
        return $this->update(['approvedQty' => $qty, 'status' => 'approved']);
    }

    public function issued($qty) {
        $this->issuedQty += $qty;
        $this->status = ($this->issuedQty >= $this->approvedQty) ? 'issued' : 'partially_issued';
        return $this->save();
    }

    public function getReturnableQty() {
        return $this->issuedQty - $this->returnedQty;
    }
}