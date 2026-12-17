<?php

namespace App\Services;

use App\Models\VendorContractItems;
use Illuminate\Support\Facades\DB;

class VendorContractItemService
{
    public function getAllItems(array $filters = [])
    {
        $query = VendorContractItems::with(['product', 'contract']);

        if (isset($filters['contract_id'])) {
            $query->where('contract_id', $filters['contract_id']);
        }

        return $query->paginate(15);
    }

    public function createItem(array $data)
    {
        $item = new VendorContractItems();
        $item->fill($data);
        $item->save();

        return $item->fresh(['product', 'contract']);
    }

     
        /**
        * Calculate rebate for a given contract item and quantity
        *
        * @param int $contractItemId
        * @param float $quantity
        * @return float
        */
        public function calculateRebate(int $contractItemId, float $quantity): float
        {
            $contractItem = VendorContractItems::find($contractItemId);
    
            if (!$contractItem || !$contractItem->rebate) {
                return 0;
            }
    
            $tiers = collect($contractItem->rebate['tiers'])->sortByDesc('min_qty');
    
            $applicableTier = null;
            foreach ($tiers as $tier) {
                if ($quantity >= $tier['min_qty']) {
                    $applicableTier = $tier;
                    break;
                }
            }
    
            if (!$applicableTier) {
                return 0;
            }
    
            $baseAmount = $quantity * $contractItem->contract_price;
    
            if ($contractItem->rebate['type'] === 'volume') {
                return $baseAmount * ($applicableTier['rebate_percent'] / 100);
            }
    
            return 0;
        }
    
        /**
        * Bulk create or update contract items for a given contract
        *
        * @param int $contractId
        * @param array $items
        * @return array
        */

    public function bulkCreate(int $contractId, array $items)
    {
        return DB::transaction(function () use ($contractId, $items) {
            $results = [];
            foreach ($items as $item) {
                $results[] = VendorContractItems::updateOrCreate(
                    ['contract_id' => $contractId, 'product_id' => $item['product_id']],
                    [
                        'contract_price' => $item['contract_price'],
                        'rebate' => $item['rebate'] ?? null
                    ]
                );
            }
            return $results;
        });
    }

    public function updateItem(int $id, array $data)
    {
        $item = VendorContractItems::findOrFail($id);
        $item->update($data);
        return $item;
    }

    public function deleteItem(int $id)
    {
        $item = VendorContractItems::findOrFail($id);
        return $item->delete();
    }
}