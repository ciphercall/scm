<?php

namespace App\Services;

use App\Models\VendorContracts;
use App\Models\VendorContractItems;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class VendorContractService
{
    /**
     * Create contract with items
     */
    public function createContract(array $data)
    {
        return DB::transaction(function () use ($data) {
            // Create the contract
            $contract = new VendorContracts();
            $contract->company_id = $data['company_id'];
            $contract->vendor_id = $data['vendor_id'];
            $contract->contract_no = $data['contract_no'];
            $contract->start_date = $data['start_date'];
            $contract->end_date = $data['end_date'] ?? null;
            $contract->status = $data['status'] ?? 'active';
            $contract->terms = $data['terms'] ?? null;
            $contract->sla = $data['sla'] ?? null;

            $contract->save();

            // Create contract items if provided
            if (isset($data['items']) && is_array($data['items'])) {
                // Phase H1 perf: bulk insert contract items in one query.
                $rows = [];
                foreach ($data['items'] as $item) {
                    $rows[] = [
                        'product_id' => $item['product_id'],
                        'contract_price' => $item['contract_price'],
                        'rebate' => $item['rebate'] ?? null,
                    ];
                }
                if (!empty($rows)) {
                    $contract->contractItems()->createMany($rows);
                }
            }

            Log::info("Vendor contract created", [
                'contract_id' => $contract->id,
                'contract_no' => $contract->contract_no,
                'vendor_id' => $contract->vendor_id,
            ]);

            return $contract->fresh(['vendor', 'company', 'contractItems']);
        });
    }

    /**
     * Renew existing contract
     */
    public function renewContract(int $contractId, array $newData)
    {
        $oldContract = VendorContracts::with('contractItems')->find($contractId);

        if (!$oldContract) {
            return null;
        }

        return DB::transaction(function () use ($oldContract, $newData) {
            // Close old contract
            $oldContract->status = 'closed';
            $oldContract->save();

            // Create new contract
            $newContract = new VendorContracts();
            $newContract->company_id = $oldContract->company_id;
            $newContract->vendor_id = $oldContract->vendor_id;
            $newContract->contract_no = $this->generateContractNo();
            $newContract->start_date = $newData['start_date'];
            $newContract->end_date = $newData['end_date'] ?? null;
            $newContract->status = 'active';
            $newContract->terms = $newData['terms'] ?? $oldContract->terms;
            $newContract->sla = $newData['sla'] ?? $oldContract->sla;

            $newContract->save();

            // Copy items from old contract if new items not provided
            if (isset($newData['items']) && is_array($newData['items'])) {
                // Phase H1 perf: bulk insert renewed contract items.
                $rows = [];
                foreach ($newData['items'] as $item) {
                    $rows[] = [
                        'product_id' => $item['product_id'],
                        'contract_price' => $item['contract_price'],
                        'rebate' => $item['rebate'] ?? null,
                    ];
                }
                if (!empty($rows)) {
                    $newContract->contractItems()->createMany($rows);
                }
            } else {
                // Phase H1 perf: bulk-copy items from old contract.
                $rows = [];
                foreach ($oldContract->contractItems as $oldItem) {
                    $rows[] = [
                        'product_id' => $oldItem->product_id,
                        'contract_price' => $oldItem->contract_price,
                        'rebate' => $oldItem->rebate,
                    ];
                }
                if (!empty($rows)) {
                    $newContract->contractItems()->createMany($rows);
                }
            }

            Log::info("Contract renewed", [
                'old_contract_id' => $oldContract->id,
                'new_contract_id' => $newContract->id,
                'vendor_id' => $newContract->vendor_id,
            ]);

            return $newContract->fresh(['vendor', 'company', 'contractItems']);
        });
    }

    /**
     * Get active contracts
     */
    public function getActiveContracts(?int $vendorId = null)
    {
        $query = VendorContracts::where('status', 'active')
            ->with(['vendor', 'company', 'contractItems']);

        if ($vendorId) {
            $query->where('vendor_id', $vendorId);
        }

        return $query->get();
    }

    /**
     * Get contracts expiring soon
     */
    public function getExpiringContracts(int $days = 30)
    {
        $targetDate = now()->addDays($days)->format('Y-m-d');
        $today = now()->format('Y-m-d');

        return VendorContracts::where('status', 'active')
            ->whereNotNull('end_date')
            ->whereBetween('end_date', [$today, $targetDate])
            ->with(['vendor', 'company', 'contractItems'])
            ->get();
    }

    /**
     * Validate contract overlap
     */
    public function validateContractOverlap(int $vendorId, int $productId, array $dates): bool
    {
        $startDate = $dates['start_date'];
        $endDate = $dates['end_date'] ?? '9999-12-31';

        $overlapping = VendorContracts::where('vendor_id', $vendorId)
            ->where('status', 'active')
            ->whereHas('contractItems', function ($query) use ($productId) {
                $query->where('product_id', $productId);
            })
            ->where(function ($query) use ($startDate, $endDate) {
                $query->whereBetween('start_date', [$startDate, $endDate])
                    ->orWhereBetween('end_date', [$startDate, $endDate])
                    ->orWhere(function ($q) use ($startDate, $endDate) {
                        $q->where('start_date', '<=', $startDate)
                            ->where(function ($subQ) use ($endDate) {
                                $subQ->where('end_date', '>=', $endDate)
                                    ->orWhereNull('end_date');
                            });
                    });
            })
            ->exists();

        return !$overlapping;
    }

    /**
     * Get contract price for product
     */
    public function getContractPrice(int $vendorId, int $productId, ?string $date = null)
    {
        $date = $date ?? now()->format('Y-m-d');

        $contract = VendorContracts::where('vendor_id', $vendorId)
            ->where('status', 'active')
            ->where('start_date', '<=', $date)
            ->where(function ($query) use ($date) {
                $query->where('end_date', '>=', $date)
                    ->orWhereNull('end_date');
            })
            ->with(['contractItems' => function ($query) use ($productId) {
                $query->where('product_id', $productId);
            }])
            ->first();

        if (!$contract || $contract->contractItems->isEmpty()) {
            return null;
        }

        return $contract->contractItems->first();
    }

    /**
     * Calculate rebate for quantity
     */
    public function calculateRebate(int $contractItemId, float $quantity): float
    {
        $contractItem = VendorContractItems::find($contractItemId);

        if (!$contractItem || !$contractItem->rebate) {
            return 0;
        }

        $rebateData = $contractItem->rebate;

        if (!isset($rebateData['type']) || !isset($rebateData['tiers'])) {
            return 0;
        }

        // Sort tiers by min_qty descending
        $tiers = collect($rebateData['tiers'])->sortByDesc('min_qty');

        // Find applicable tier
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

        if ($rebateData['type'] === 'volume') {
            return $baseAmount * ($applicableTier['rebate_percent'] / 100);
        }

        return 0;
    }

    /**
     * Generate contract number
     */
    private function generateContractNo(): string
    {
        $year = now()->format('y');   
    $month = now()->format('m');  

    $prefix = "VCONT-{$year}{$month}";

    $last = VendorContracts::withTrashed()
        ->where('contractNo', 'like', "{$prefix}%")
        ->lockForUpdate()
        ->orderByDesc('id')
        ->first();

    $number = $last
        ? intval(substr($last->contractNo, strlen($prefix))) + 1
        : 1;

    return $prefix . $number;
    }

    /**
     * Get contract summary
     */
    public function getContractSummary(int $contractId)
    {
        $contract = VendorContracts::with(['vendor', 'company', 'contractItems.product'])->find($contractId);

        if (!$contract) {
            return null;
        }

        $itemCount = $contract->contractItems->count();
        $totalValue = $contract->contractItems->sum(function ($item) {
            return $item->contract_price; // This is per unit, you may want to multiply by expected quantity
        });

        $daysRemaining = null;
        if ($contract->end_date) {
            $daysRemaining = now()->diffInDays($contract->end_date, false);
        }

        return [
            'contract_id' => $contract->id,
            'contract_no' => $contract->contract_no,
            'vendor' => [
                'id' => $contract->vendor->id,
                'code' => $contract->vendor->vendor_code,
                'name' => $contract->vendor->display_name,
            ],
            'period' => [
                'start_date' => $contract->start_date,
                'end_date' => $contract->end_date,
                'days_remaining' => $daysRemaining,
            ],
            'status' => $contract->status,
            'items_count' => $itemCount,
            'total_base_value' => $totalValue,
            'terms' => $contract->terms,
            'sla' => $contract->sla,
        ];
    }
}