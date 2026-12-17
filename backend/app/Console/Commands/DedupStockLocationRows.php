<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class DedupStockLocationRows extends Command
{
    protected $signature = 'stock:dedup-location-rows {--dry-run : Report only}';

    protected $description = 'Merge duplicate stock rows sharing productId, sectorId, batchNo, lotNo before pool unique index';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');

        $groups = DB::table('stocks')
            ->select('productId', 'sectorId', 'batchNo', 'lotNo', 'stockCondition', 'stockPool', DB::raw('COUNT(*) as cnt'))
            ->whereNull('deleted_at')
            ->groupBy('productId', 'sectorId', 'batchNo', 'lotNo', 'stockCondition', 'stockPool')
            ->havingRaw('COUNT(*) > 1')
            ->get();

        if ($groups->isEmpty()) {
            $this->info('No duplicate stock location rows found.');

            return self::SUCCESS;
        }

        $merged = 0;

        foreach ($groups as $group) {
            $rows = DB::table('stocks')
                ->where('productId', $group->productId)
                ->where('sectorId', $group->sectorId)
                ->where(function ($q) use ($group) {
                    $group->batchNo === null
                        ? $q->whereNull('batchNo')
                        : $q->where('batchNo', $group->batchNo);
                })
                ->where(function ($q) use ($group) {
                    $group->lotNo === null
                        ? $q->whereNull('lotNo')
                        : $q->where('lotNo', $group->lotNo);
                })
                ->where('stockCondition', $group->stockCondition)
                ->where('stockPool', $group->stockPool)
                ->whereNull('deleted_at')
                ->orderBy('id')
                ->get();

            if ($rows->count() < 2) {
                continue;
            }

            $keeper = $rows->first();
            $mergeQty = 0.0;
            $mergeValue = 0.0;
            $mergeReserved = 0.0;
            $mergeBook = 0.0;
            $mergeIds = [];

            foreach ($rows->skip(1) as $row) {
                $mergeQty += (float) $row->quantity;
                $mergeValue += (float) $row->totalValue;
                $mergeReserved += (float) ($row->reservedQty ?? 0);
                $mergeBook += (float) ($row->bookValue ?? 0);
                $mergeIds[] = $row->id;
            }

            $this->line("Merge {$rows->count()} rows for product {$group->productId} sector {$group->sectorId} into #{$keeper->id}");

            if (!$dryRun) {
                $newQuantity = (float) $keeper->quantity + $mergeQty;
                $newReserved = (float) ($keeper->reservedQty ?? 0) + $mergeReserved;

                DB::table('stocks')->where('id', $keeper->id)->update([
                    'quantity' => $newQuantity,
                    'reservedQty' => $newReserved,
                    // Recompute rather than add: availableQty must always be
                    // quantity - reservedQty.
                    'availableQty' => max(0, $newQuantity - $newReserved),
                    'totalValue' => (float) $keeper->totalValue + $mergeValue,
                    'bookValue' => (float) ($keeper->bookValue ?? 0) + $mergeBook,
                    'updated_at' => now(),
                ]);

                DB::table('stock_ledgers')->whereIn('stockId', $mergeIds)->update(['stockId' => $keeper->id]);
                DB::table('stock_custody_assignments')->whereIn('stockId', $mergeIds)->update(['stockId' => $keeper->id]);
                DB::table('stocks')->whereIn('id', $mergeIds)->update([
                    'deleted_at' => now(),
                    'quantity' => 0,
                    'reservedQty' => 0,
                    'availableQty' => 0,
                ]);
            }

            $merged++;
        }

        $this->info(($dryRun ? 'Would merge' : 'Merged') . " {$merged} duplicate group(s).");

        return self::SUCCESS;
    }
}
