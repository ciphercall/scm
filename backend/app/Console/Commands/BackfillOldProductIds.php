<?php

namespace App\Console\Commands;

use App\Models\Product;
use App\Support\ProductLegacyIdParser;
use Illuminate\Console\Command;

class BackfillOldProductIds extends Command
{
    protected $signature = 'scm:backfill-old-product-ids
                            {--dry-run : Report without writing}
                            {--company-id= : Limit to one company id}';

    protected $description = 'Copy Old Product ID from description into products.oldProductId (description unchanged)';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $companyId = $this->option('company-id');

        $query = Product::query()->whereNull('deleted_at');
        if ($companyId !== null && $companyId !== '') {
            $query->where('companyId', (int) $companyId);
        }

        $scanned = 0;
        $wouldSet = 0;
        $alreadySet = 0;
        $noMatch = 0;

        $query->orderBy('id')->chunkById(200, function ($products) use ($dryRun, &$scanned, &$wouldSet, &$alreadySet, &$noMatch) {
            foreach ($products as $product) {
                $scanned++;
                $current = trim((string) ($product->oldProductId ?? ''));
                if ($current !== '') {
                    $alreadySet++;

                    continue;
                }

                $extracted = ProductLegacyIdParser::extractOldProductIdFromDescription($product->description);
                if ($extracted === '') {
                    $noMatch++;

                    continue;
                }

                $wouldSet++;
                if ($dryRun) {
                    $this->line("WOULD set id={$product->id} oldProductId={$extracted}");

                    continue;
                }

                $product->oldProductId = $extracted;
                $product->save();
            }
        });

        $this->table(
            ['metric', 'count'],
            [
                ['scanned', $scanned],
                ['would_set_or_set', $wouldSet],
                ['already_set', $alreadySet],
                ['no_match', $noMatch],
            ]
        );

        return self::SUCCESS;
    }
}
