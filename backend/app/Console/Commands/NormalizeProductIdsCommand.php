<?php

namespace App\Console\Commands;

use App\Models\Product;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

class NormalizeProductIdsCommand extends Command
{
    protected $signature = 'scm:normalize-product-ids
                            {--dry-run : Show planned renames without writing}
                            {--year= : Two-digit year override (default: current year)}';

    protected $description = 'Rewrite non-P###### product business codes to P + YY + lpad(id,4)';

    public function handle(): int
    {
        $year = $this->option('year');
        $yy = $year !== null && $year !== ''
            ? str_pad((string) ((int) $year % 100), 2, '0', STR_PAD_LEFT)
            : date('y');

        $dryRun = (bool) $this->option('dry-run');

        $products = Product::query()
            ->whereNull('deleted_at')
            ->where(function ($q) {
                $q->whereNull('productId')
                    ->orWhere('productId', '')
                    ->orWhereRaw('"productId" !~ ?', ['^P[0-9]{6}$']);
            })
            ->orderBy('id')
            ->get(['id', 'productId', 'productName']);

        if ($products->isEmpty()) {
            $this->info('No products need productId normalization.');

            return self::SUCCESS;
        }

        $this->info('Found '.$products->count().' product(s) to normalize (year='.$yy.').');

        $planned = [];
        $collisions = 0;

        foreach ($products as $product) {
            if ($product->id > 9999) {
                $this->error("Product id {$product->id} exceeds 4-digit pad; cannot build P{$yy}xxxx.");

                return self::FAILURE;
            }

            $newCode = 'P'.$yy.str_pad((string) $product->id, 4, '0', STR_PAD_LEFT);

            $taken = Product::query()
                ->whereNull('deleted_at')
                ->where('productId', $newCode)
                ->where('id', '!=', $product->id)
                ->exists();

            if ($taken) {
                $collisions++;
                $this->error("Collision: id={$product->id} old={$product->productId} -> {$newCode} already in use.");
                continue;
            }

            $planned[] = [
                'id' => $product->id,
                'old' => (string) $product->productId,
                'new' => $newCode,
                'name' => (string) $product->productName,
            ];
        }

        if ($collisions > 0) {
            $this->error("Aborted: {$collisions} collision(s). No changes written.");

            return self::FAILURE;
        }

        $this->table(
            ['id', 'old productId', 'new productId', 'productName'],
            array_map(static fn (array $row) => [
                $row['id'],
                $row['old'],
                $row['new'],
                mb_strimwidth($row['name'], 0, 48, '…'),
            ], $planned)
        );

        if ($dryRun) {
            $this->info('Dry-run only. '.$products->count().' row(s) would be updated.');

            return self::SUCCESS;
        }

        try {
            DB::transaction(function () use ($planned) {
                foreach ($planned as $row) {
                    Product::query()
                        ->where('id', $row['id'])
                        ->update(['productId' => $row['new']]);
                }
            });
        } catch (Throwable $e) {
            $this->error('Normalize failed: '.$e->getMessage());

            return self::FAILURE;
        }

        $remaining = Product::query()
            ->whereNull('deleted_at')
            ->where(function ($q) {
                $q->whereNull('productId')
                    ->orWhere('productId', '')
                    ->orWhereRaw('"productId" !~ ?', ['^P[0-9]{6}$']);
            })
            ->count();

        $this->info('Updated '.count($planned).' productId(s). Remaining non-P######: '.$remaining);

        return $remaining === 0 ? self::SUCCESS : self::FAILURE;
    }
}
