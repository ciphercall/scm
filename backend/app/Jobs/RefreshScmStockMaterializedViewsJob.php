<?php

namespace App\Jobs;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Phase C: refresh the SCM stock dashboard materialized views.
 *
 * Uses CONCURRENTLY so dashboard reads are never blocked. Falls back to a
 * non-concurrent REFRESH if the unique index is missing on a fresh database
 * (e.g., before the Phase C migration has run on a new environment).
 */
class RefreshScmStockMaterializedViewsJob implements ShouldQueue
{
    use Dispatchable;
    use InteractsWithQueue;
    use Queueable;
    use SerializesModels;

    /** @var array<int, string> */
    private const VIEWS = [
        'view_scm_stock_sector_summary',
        'view_scm_stock_pressure_points',
    ];

    public function handle(): void
    {
        foreach (self::VIEWS as $view) {
            try {
                DB::statement(sprintf('REFRESH MATERIALIZED VIEW CONCURRENTLY %s', $view));
            } catch (Throwable $concurrentError) {
                try {
                    DB::statement(sprintf('REFRESH MATERIALIZED VIEW %s', $view));
                } catch (Throwable $fallbackError) {
                    Log::warning('SCM materialized view refresh failed', [
                        'view' => $view,
                        'concurrent_error' => $concurrentError->getMessage(),
                        'fallback_error' => $fallbackError->getMessage(),
                    ]);
                }
            }
        }
    }
}
