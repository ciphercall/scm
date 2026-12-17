<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\DB;

class PutawayItem extends Model
{
    protected $guarded = ['id'];

    
    protected function casts(): array
    {
        return [
            'quantity' => 'float',
            'putawayQty' => 'float',
            'expiryDate' => \App\Casts\DateOnlyCast::class,
            'status' => 'string',
        ];
    }

    /* ========= RELATIONSHIPS ========= */

    public function putaway(): BelongsTo
    {
        return $this->belongsTo(Putaway::class, 'putawayId');
    }

    public function grnItem(): BelongsTo
    {
        return $this->belongsTo(GrnItem::class, 'grnItemId');
    }

    public function qcInspection(): BelongsTo
    {
        return $this->belongsTo(QcInspection::class, 'qcInspectionId');
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'productId');
    }

    public function suggestedSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'suggestedSectorId');
    }

    public function actualSector(): BelongsTo
    {
        return $this->belongsTo(Sector::class, 'actualSectorId');
    }

   
    /* ========= METHODS ========= */

  

    /**
     * Finalizes the item movement and updates status.
     */
    public function confirmPutaway(): void
    {
        $this->update(['status' => 'completed']);
        
        $this->createStockEntry();
    }

    public function skip(): void
    {
        $this->update(['status' => 'skipped']);
    }

    /**
     * Updates or creates the stock record in the destination sector-held inventory state.
     */
  



// public function createStockEntry(): void
// {
//     // 1. Find the stock record first
//     $stock = \App\Models\Stock::where([
//         'productId' => $this->productId,
//         'sectorId'  => $this->putaway->sectorId,
//         'batchNo'   => $this->batchNo,
//         'lotNo'     => $this->lotNo,
//     ])->first();

//     if ($stock) {
//         // 2. If it exists, increment the values
//         $stock->increment('quantity', $this->putawayQty);
//         $stock->increment('availableQty', $this->putawayQty);
//         $stock->update([
//             'lastMovementAt' => now(),
//             'lastMovementType' => 'PUTAWAY'
//         ]);
//     } else {
//         // 3. If it doesn't exist, Create it with the base value
//         \App\Models\Stock::create([
//             'productId' => $this->productId,
//             'sectorId'  => $this->putaway->sectorId,
//             'companyId' => $this->putaway->companyId,
//             'batchNo'   => $this->batchNo,
//             'lotNo'     => $this->lotNo,
//             'quantity'  => $this->putawayQty,
//             'availableQty' => $this->putawayQty,
//             'uom'       => $this->uom,
//             'status'    => 'available',
//             'lastMovementAt'   => now(),
//             'lastMovementType' => 'PUTAWAY'
//         ]);
//     }
// }
}

