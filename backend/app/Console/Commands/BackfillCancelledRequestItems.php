<?php

namespace App\Console\Commands;

use App\Models\ProductRequest;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class BackfillCancelledRequestItems extends Command
{
    protected $signature = 'requests:backfill-cancelled-items';
    protected $description = 'Sync item status to cancelled for already-cancelled product requests';

    public function handle(): int
    {
        DB::transaction(function () {
            ProductRequest::where('status', 'cancelled')
                ->whereHas('items', function ($q) {
                    $q->whereNotIn('status', ['cancelled', 'issued', 'received']);
                })
                ->each(function (ProductRequest $request) {
                    $request->items()
                        ->whereNotIn('status', ['cancelled', 'issued', 'received'])
                        ->update(['status' => 'cancelled']);
                });
        });

        $this->info('Done.');
        return self::SUCCESS;
    }
}