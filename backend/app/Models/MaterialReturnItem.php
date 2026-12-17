<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MaterialReturnItem extends Model
{
    protected $guarded = [];

    protected $casts = [
        'stockId' => 'integer',
        'custodyHolderId' => 'integer',
    ];

    public function return() { return $this->belongsTo(MaterialReturn::class, 'returnId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function issueItem() { return $this->belongsTo(MaterialIssueItem::class, 'issueItemId'); }
    public function stock() { return $this->belongsTo(Stock::class, 'stockId'); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }

    public function inspect($accepted, $rejected, $condition) {
        return $this->update([
            'acceptedQty' => $accepted,
            'rejectedQty' => $rejected,
            'condition' => $condition,
            'status' => 'inspected'
        ]);
    }

    public function accept() {
        return $this->update(['status' => 'accepted']);
    }

    public function reject() {
        return $this->update(['status' => 'rejected']);
    }

    public function restock() {
        // Business logic: Update IssueItem's return total and sector stock
        if ($this->issueItem) {
            $this->issueItem->increment('returnedQty', $this->acceptedQty);
        }
        return $this->update(['status' => 'restocked']);
    }
}
