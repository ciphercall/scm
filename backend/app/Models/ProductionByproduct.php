<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class ProductionByproduct extends Model
{
    protected $fillable = [
        'workOrderId',
        'companyId',
        'productId',
        'sectorId',
        'outputDate',
        'quantity',
        'uom',
        'uomId',
        'batchNo',
        'lotNo',
        'estimatedValue',
        'disposition',
        'status',
        'remarks',
        'receivedBy'
    ];

    protected $casts = [
        'outputDate' => \App\Casts\DateOnlyCast::class,
        'quantity' => 'decimal:4',
        'estimatedValue' => 'decimal:2'
    ];

    //  relationships
     

    public function workOrder()
    {
        return $this->belongsTo(WorkOrder::class, 'workOrderId');
    }

    public function product()
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function sector()
    {
        return $this->belongsTo(Sector::class, 'sectorId');
    }
    public function receivedBy()
    {
        return $this->belongsTo(User::class, 'receivedBy');
    }

    //  create stock entry for byproduct
     

    public function createStock()
    {
        if ($this->disposition !== 'stock') {
            throw new \Exception('Byproduct disposition is not set to stock.');
        }

        DB::transaction(function () {

            InventoryTransaction::create([
                'companyId'     => $this->workOrder->companyId,
                'sectorId'      => $this->sectorId,
                'productId'     => $this->productId,
                'referenceType' => 'production_byproduct',
                'referenceId'   => $this->id,
                'type'          => 'in',
                'quantity'      => $this->quantity,
                'unitCost'      => $this->getUnitValue(),
                'totalCost'     => $this->getStockValue(),
                'batchNo'       => $this->batchNo,
            ]);
        });

        return $this;
    }

    // mark disposed
     

    public function markDisposed()
    {
        if ($this->status !== 'received') {
            throw new \Exception('Only received byproducts can be disposed.');
        }

        $this->disposition = 'waste';
        $this->status = 'disposed';
        $this->save();

        return $this;
    }

    //  mark sold
     

    public function markSold()
    {
        if ($this->status !== 'received') {
            throw new \Exception('Only received byproducts can be sold.');
        }

        $this->disposition = 'sale';
        $this->status = 'sold';
        $this->save();

        return $this;
    }

    //  mark recycled
     

    public function markRecycled()
    {
        if ($this->status !== 'received') {
            throw new \Exception('Only received byproducts can be recycled.');
        }

        $this->disposition = 'recycle';
        $this->status = 'recycled';
        $this->save();

        return $this;
    }

    //  get stock value 
     

    public function getStockValue()
    {
        return round($this->quantity * $this->getUnitValue(), 2);
    }

    public function getUnitValue()
    {
        if ($this->quantity == 0) {
            return 0;
        }

        return round($this->estimatedValue / $this->quantity, 4);
    }
}
