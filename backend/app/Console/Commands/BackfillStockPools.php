<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class BackfillStockPools extends Command
{
    protected $signature = 'stock:backfill-pools';

    protected $description = 'Backfill stockCondition, stockPool, and valuation fields on existing stock rows';

    public function handle(): int
    {
        DB::table('stocks')->whereNull('stockCondition')->update(['stockCondition' => 'good']);
        DB::table('stocks')->whereNull('stockPool')->update(['stockPool' => 'available']);
        DB::table('stocks')->where('status', 'quarantine')->update(['stockPool' => 'quarantine']);

        $updated = DB::table('stocks')
            ->whereNull('originalUnitCost')
            ->update([
                'originalUnitCost' => DB::raw('"unitCost"'),
                'bookValue' => DB::raw('"totalValue"'),
                'acquiredAt' => DB::raw('COALESCE("acquiredAt", created_at::date)'),
            ]);

        $this->info("Backfilled {$updated} stock row(s).");

        return self::SUCCESS;
    }
}
