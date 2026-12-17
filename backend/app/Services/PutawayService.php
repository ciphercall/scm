<?php

namespace App\Services;

use App\Models\Putaway;
use App\Models\PutawayItem;
use App\Models\GoodsReceiveNote;
use App\Models\QcInspection;
use App\Models\Product;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Collection;

class PutawayService
{
   protected $sectorSuggestionService;


protected $stockService;

public function __construct(
    SectorSuggestionService $sectorSuggestionService,
    StockService $stockService // Add this
) {
    $this->sectorSuggestionService = $sectorSuggestionService;
    $this->stockService = $stockService;
}

    public function createPutaway(GoodsReceiveNote $grn): Putaway
    {
        return DB::transaction(function () use ($grn) {
            $putaway = Putaway::create([
                'companyId'   => $grn->companyId,
                // 'putawayNo'   => $this->generatePutawayNo,
                'grnId'       => $grn->id,
                'sectorId' => $grn->sectorId,
                'putawayDate' => now(),
                'status'      => 'pending',
                'createdBy'   => auth()->id()
            ]);

            $putaway->putawayNo = $this->generatePutawayNo($putaway);
$putaway->save();

            foreach ($grn->items as $item) {
                $qc = QcInspection::where('grnItemId', $item->id)->first();
                if ($qc && $qc->result !== 'passed' && $qc->result !== 'waived') continue;

                $quantity = (float) ($item->acceptedQty > 0
                    ? $item->acceptedQty
                    : ($item->receivedQty > 0
                        ? $item->receivedQty
                        : ($item->quantity ?? 0)));
                if ($quantity <= 0) continue;

                $this->addItem($putaway, [
                    'grnItemId'      => $item->id,
                    'qcInspectionId' => $qc?->id,
                    'productId'      => $item->productId,
                    'quantity'       => $quantity,
                    'uom'            => $item->uom,
                    'batchNo'        => $item->batchNo,
                    'lotNo'          => $item->lotNo,
                    'serialNo'       => $item->serialNo,
                    'expiryDate'     => $item->expiryDate,
                ]);
            }

            $this->markGrnItemsPendingPutaway($putaway);
            $this->syncGrnStatus($putaway);

            return $putaway;
        });
    }

   public function addItem(Putaway $putaway, array $data): PutawayItem
{
    $product = Product::findOrFail($data['productId']);

    $suggestedSector = $this->sectorSuggestionService->suggest(
        $product,
        $putaway->companyId
    );

    $item = PutawayItem::create([
        'putawayId'        => $putaway->id,
        'grnItemId'        => $data['grnItemId'],
        'qcInspectionId'   => $data['qcInspectionId'] ?? null,
        'productId'        => $data['productId'],
        'quantity'         => $data['quantity'],
        'uom'              => $data['uom'] ?? null,
        'batchNo'          => $data['batchNo'] ?? null,
        'lotNo'            => $data['lotNo'] ?? null,
        'serialNo'         => $data['serialNo'] ?? null,
        'expiryDate'       => $data['expiryDate'] ?? null,
        'suggestedSectorId'=> $suggestedSector?->id,
        'status'           => 'pending'
    ]);

    // Per-serial registry: keep putaway-line serials discoverable.
    if (!empty($data['serialNo'])) {
        app(ProductSerialService::class)->register((int) $data['productId'], (string) $data['serialNo'], [
            'companyId' => $putaway->companyId,
            'sectorId' => $putaway->sectorId,
            'batchNo' => $data['batchNo'] ?? null,
            'lotNo' => $data['lotNo'] ?? null,
        ]);
    }

    return $item;
}

public function createWithItems(array $data): Putaway
{
    return DB::transaction(function () use ($data) {

        $putaway = Putaway::create([
            'grnId'       => $data['grnId'],
            'companyId'   => $data['companyId'],
            'sectorId'    => $data['sectorId'],
            'putawayDate' => $data['putawayDate'],
            'status'      => 'pending',
            'createdBy'   => auth()->id()
        ]);
        $putaway->putawayNo = $this->generatePutawayNo($putaway);
$putaway->save();

        foreach ($data['items'] as $item) {
            $this->addItem($putaway, $item);
        }

        $this->markGrnItemsPendingPutaway($putaway);
        $this->syncGrnStatus($putaway);

        return $putaway;
    });
}

public function confirmItemPutaway(PutawayItem $item, float $qty): PutawayItem
{
    return DB::transaction(function () use ($item, $qty) {
        if ($item->status === 'completed') {
            throw new \Exception("Item already put away.");
        }

        if ($qty <= 0) {
            throw new \Exception("Putaway quantity must be greater than zero.");
        }
        // 1. Update the Putaway Item record
        $item->update([
            'putawayQty' => $qty,
            'actualSectorId' => $item->putaway->sectorId,
            'status' => 'completed'
        ]);

        $item->grnItem?->update([
            'status' => 'putaway_complete'
        ]);

        // 2. Trigger Stock Creation
        $this->createStockFromPutaway($item); 

        return $item;
    });
}

public function createStockFromPutaway(PutawayItem $item): void
{

    if ($item->status !== 'completed') {
        throw new \Exception("Putaway item not completed.");
    }

    $sectorId = $item->actualSectorId ?? $item->putaway->sectorId;

    if (!$sectorId) {
        throw new \Exception("Cannot create stock: Sector ID is missing.");
    }

    $item->loadMissing(['grnItem', 'putaway.grn']);

    $this->stockService->addStock([
        'productId'       => $item->productId,
        'sectorId'        => $sectorId, 
        'companyId'       => $item->putaway->companyId,
        'quantity'        => $item->putawayQty,
        'uomId'           => $item->grnItem?->uomId,
        'usage'           => 'purchase',
        'vendorId'        => $item->putaway->grn?->vendorId,
        'referenceNo'     => $item->putaway->putawayNo,
        'transactionType' => 'receive', 
        'batchNo'         => $item->batchNo,
        'lotNo'           => $item->lotNo,
        'serialNo'        => $item->serialNo,
        'expiryDate'      => $item->expiryDate,
        'unitCost'        => (float) ($item->grnItem->unitPrice ?? 0),
        'transactionDate' => now(), 
    ]);
}

    // public function confirmItemPutaway(PutawayItem $item, float $qty): PutawayItem
    // {
    //     return DB::transaction(function () use ($item, $qty) {
    //         if ($item->status === 'completed') {
    //             throw new \Exception("Item already put away.");
    //         }

    //         $item->update([
    //             'putawayQty' => $qty,
    //             'actualSectorId' => $item->putaway->sectorId,
    //             'status' => 'completed'
    //         ]);

            
    //         $this->createStockFromPutaway($item); 

    //         return $item;
    //     });
    // }

    public function skipItem(PutawayItem $item, string $reason): PutawayItem
    {
        return DB::transaction(function () use ($item, $reason) {
            $item->update([
                'status' => 'skipped',
                'skipReason' => $reason
            ]);
            return $item;
        });
    }

    public function startPutaway(Putaway $putaway, int $userId): Putaway
{
    $putaway->update([
        'status' => 'in_progress',
        'assignedTo' => $userId,
    ]);

        $this->syncGrnStatus($putaway);

    return $putaway;
}

public function completePutaway(Putaway $putaway, int $userId): Putaway
{
    if ($putaway->items()->where('status', '!=', 'completed')->exists()) {
        throw new \Exception("All items must be completed first.");
    }

        return DB::transaction(function () use ($putaway, $userId) {
            $putaway->update([
                'status' => 'completed',
                'completedBy' => $userId,
                'completedAt' => now(),
            ]);

            $this->updateGrnAfterPutaway($putaway);

            return $putaway->fresh();
        });
}

public function cancelPutaway(Putaway $putaway): Putaway
{
    $putaway->update([
        'status' => 'cancelled'
    ]);

        $this->syncGrnStatus($putaway);

    return $putaway;
}




// public function createStockFromPutaway(PutawayItem $item): void
// {
//     if ($item->status !== 'completed') {
//         throw new \Exception("Putaway item not completed.");
//     }

//     // item check

//     $sectorId = $item->actualSectorId ?? $item->putaway->sectorId;

//     if (!$sectorId) {
//         throw new \Exception("Cannot create stock: Sector ID is missing.");
//     }

//     $this->stockService->addStock([
//         'productId'       => $item->productId,
//         'sectorId'        => $sectorId, 
//         'companyId'       => $item->putaway->companyId,
//         'quantity'        => $item->putawayQty,
//         'referenceNo'     => $item->putaway->putawayNo,
//         'transactionType' => 'receive', 
//         'batchNo'         => $item->batchNo,
//         'lotNo'           => $item->lotNo,
//         'expiryDate'      => $item->expiryDate,
//         'unitCost'        => 0,
//         'transactionDate' => now(), 
//     ]);
// }

// public function UpdateStockFromPutaway(){

// }
    public function updateGrnAfterPutaway(Putaway $putaway): void
    {
        $this->syncGrnStatus($putaway);
    }

    protected function markGrnItemsPendingPutaway(Putaway $putaway): void
    {
        $putaway->loadMissing('items.grnItem');

        foreach ($putaway->items as $item) {
            if (!$item->grnItem || $item->grnItem->status === 'putaway_complete') {
                continue;
            }

            $item->grnItem->update([
                'status' => 'putaway_pending'
            ]);
        }
    }

    protected function syncGrnStatus(Putaway $putaway): void
    {
        $grn = GoodsReceiveNote::findOrFail($putaway->grnId);
        $putawayStatuses = Putaway::where('grnId', $grn->id)->pluck('status');

        if ($putawayStatuses->contains('in_progress')) {
            $status = 'putaway_in_progress';
        } elseif ($putawayStatuses->contains('pending')) {
            $status = 'putaway_pending';
        } elseif ($putawayStatuses->isNotEmpty() && $putawayStatuses->every(function (string $status): bool {
            return in_array($status, ['completed', 'cancelled'], true);
        })) {
            $status = 'completed';
        } else {
            return;
        }

        if ($grn->status !== $status) {
            $grn->update(['status' => $status]);
        }
    }
    
    // Reports
    public function getPendingPutaways(): Collection
    {
        return Putaway::with('items')->where('status', 'pending')->get();
    }


    public function getPutawayProductivity(int $userId): array
    {
        $completed = Putaway::where('completedBy', $userId)
            ->where('status', 'completed')
            ->count();

        $pending = Putaway::where('assignedTo', $userId)
            ->where('status', 'in_progress')
            ->count();

        return [
            'completed' => $completed,
            'pending' => $pending,
        ];
    }
    
    public function generatePutawayNo(Putaway $putaway): string
{
    $year = now()->format('y');
    $month = now()->format('m');

    return "PA-{$year}{$month}{$putaway->id}";
}
    
}