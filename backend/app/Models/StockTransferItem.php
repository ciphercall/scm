<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;
use App\Models\ProductRequestItem;

class StockTransferItem extends Model
{
    protected $guarded = [];

    protected $casts = [
        'sourceBreakdown' => 'array',
    ];

    public function transfer() { return $this->belongsTo(StockTransfer::class, 'transferId'); }
    public function product() { return $this->belongsTo(Product::class, 'productId'); }
    public function stock() { return $this->belongsTo(Stock::class, 'stockId'); }
    public function requestItem() { return $this->belongsTo(ProductRequestItem::class, 'requestItemId'); }
    public function quarantineItem() { return $this->belongsTo(QuarantineItem::class, 'quarantineItemId'); }
    public function unit() { return $this->belongsTo(Unit::class, 'uomId'); }
        public function dispatch($userId, array $details)
    {
        return DB::transaction(function () use ($userId, $details) {
            $this->update(array_merge($details, [
                'status' => 'in_transit',
                'dispatchedBy' => $userId,
                'dispatchedAt' => now()
            ]));

            foreach ($this->items as $item) {
                $item->update(['status' => 'in_transit']);
            }
            return true;
        });
    }

    public function receive($userId)
    {
        return DB::transaction(function () use ($userId) {
            $allReceived = true;
            foreach ($this->items as $item) {
                if ($item->receivedQty < $item->dispatchedQty) $allReceived = false;
                
            }

            $this->update([
                'status' => $allReceived ? 'received' : 'partially_received',
                'receivedBy' => $userId,
                'receivedAt' => now(),
                'actualArrivalDate' => now()
            ]);
            return true;
        });
    }


    public function calculateVariance()
    {
        return $this->dispatchedQty - $this->receivedQty;
    }
}