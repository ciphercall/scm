<?php

namespace App\Services;

use App\Models\Product;
use App\Models\QcInspection;
use App\Models\Stock;
use Illuminate\Support\Facades\DB;

class BatchNumberService
{
    private function prefixFor(Product $product): string
    {
        return 'B' . now()->format('y') . $product->id . '-';
    }

    /**
     * Highest numeric suffix used for this prefix across EVERY place a batch
     * can live (QC inspections + stocks). Non-numeric/manual values are ignored.
     */
    private function maxSuffix(string $prefix): ?int
    {
        // Inlined int literal on purpose (see note in QcService::maxBatchSuffix):
        // a bound parameter turns substring(x from ?) into the regex form.
        $start   = strlen($prefix) + 1;
        $regex   = '^' . preg_quote($prefix, '/') . '[0-9]+$';
        $expr    = "MAX(CAST(substring(\"batchNo\" from {$start}) AS bigint)) AS max_suffix";

        $qcMax = QcInspection::withTrashed()
            ->where('batchNo', 'like', "{$prefix}%")
            ->whereRaw('"batchNo" ~ ?', [$regex])
            ->selectRaw($expr)
            ->value('max_suffix');

        $stockMax = Stock::query()   // use ->withTrashed() if Stock uses SoftDeletes
            ->where('batchNo', 'like', "{$prefix}%")
            ->whereRaw('"batchNo" ~ ?', [$regex])
            ->selectRaw($expr)
            ->value('max_suffix');

        $max = max((int) $qcMax, (int) $stockMax);

        return ($qcMax === null && $stockMax === null) ? null : $max;
    }

    /** Mint the next batch number. Must run inside a DB transaction. */
    public function generate(Product $product): string
    {
        $prefix = $this->prefixFor($product);

        // Same advisory lock key QcService already used, so QC and stock
        // minting are serialized against each other per product/year.
        DB::statement('SELECT pg_advisory_xact_lock(hashtext(?))', [$prefix]);

        $max = $this->maxSuffix($prefix);
        return $prefix . str_pad((string) (($max ?? 0) + 1), 5, '0', STR_PAD_LEFT);
    }

    /** Preview only (no lock, nothing reserved). */
    public function peek(Product $product): string
    {
        $prefix = $this->prefixFor($product);
        $max    = $this->maxSuffix($prefix);
        return $prefix . str_pad((string) (($max ?? 0) + 1), 5, '0', STR_PAD_LEFT);
    }
}