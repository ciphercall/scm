<?php

namespace App\Console\Commands;

use App\Models\Product;
use App\Models\Stock;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class ApplyMonthlyStockDepreciation extends Command
{
    protected $signature = 'stock:apply-monthly-depreciation {--month= : YYYY-MM to apply}';

    protected $description = 'Apply monthly depreciation to asset stock rows';

    public function handle(): int
    {
        $targetMonth = $this->option('month')
            ? Carbon::parse($this->option('month') . '-01')->endOfMonth()
            : now()->endOfMonth();

        $updated = 0;

        Stock::query()
            ->where('stockPool', Stock::POOL_AVAILABLE)
            ->where('quantity', '>', 0)
            ->whereNotNull('acquiredAt')
            ->whereHas('product', fn ($q) => $q->where('isAsset', true)->where('monthlyDepreciationPercent', '>', 0))
            ->with('product:id,isAsset,monthlyDepreciationPercent')
            ->chunkById(100, function ($stocks) use ($targetMonth, &$updated) {
                foreach ($stocks as $stock) {
                    $percent = (float) ($stock->product->monthlyDepreciationPercent ?? 0);
                    if ($percent <= 0) {
                        continue;
                    }

                    $lastApplied = $stock->lastDepreciationAppliedAt
                        ? Carbon::parse($stock->lastDepreciationAppliedAt)
                        : null;

                    if ($lastApplied && $lastApplied->format('Y-m') >= $targetMonth->format('Y-m')) {
                        continue;
                    }

                    $months = max(0, Carbon::parse($stock->acquiredAt)->diffInMonths($targetMonth));
                    $original = (float) ($stock->originalUnitCost ?? $stock->unitCost ?? 0);
                    $factor = pow(1 - ($percent / 100), $months);
                    $bookPerUnit = $original * $factor;

                    DB::table('stocks')->where('id', $stock->id)->update([
                        'bookValue' => $bookPerUnit * (float) $stock->quantity,
                        'lastDepreciationAppliedAt' => $targetMonth,
                        'updated_at' => now(),
                    ]);

                    $updated++;
                }
            });

        $this->info("Updated book value on {$updated} stock row(s).");

        return self::SUCCESS;
    }
}
