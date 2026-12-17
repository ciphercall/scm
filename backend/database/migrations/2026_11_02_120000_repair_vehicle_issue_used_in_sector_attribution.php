<?php

use App\Models\MaterialIssue;
use App\Services\StockLedgerService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;

/**
 * One-time data correction: vehicle material issues whose `issue_used_in`
 * ledger legs -- and the used stock row / custody assignment behind them --
 * were parked in a foreign sector by the transport-id <-> vehicles.id PK
 * collision. Re-homes them to the issuing sector and replays balances.
 * Idempotent: no corrupted rows => no work.
 */
return new class extends Migration
{
    public $withinTransaction = false;

    public function up(): void
    {
        if (! Schema::hasTable('stock_ledgers') || ! Schema::hasTable('material_issues') || ! Schema::hasTable('stocks')) {
            return;
        }

        // Corruption signature: an `issue_used_in` leg belonging to a vehicle
        // issue whose sector disagrees with the issuing sector. Both chains
        // matter — the foreign sector being drained and the issuing sector
        // being re-credited — so both are replayed below.
        $corrupted = DB::table('stock_ledgers as sl')
            ->join('material_issues as mi', function ($join) {
                $join->on('mi.id', '=', 'sl.documentId')
                    ->where('mi.issueType', 'vehicle');
            })
            ->where('sl.documentType', MaterialIssue::class)
            ->where('sl.transactionType', 'issue_used_in')
            ->whereColumn('sl.sectorId', '<>', 'mi.sectorId')
            // Pre-quoted camelCase identifiers must go through DB::raw(): the
            // grammar re-wraps plain strings, which would turn `"productId"`
            // into the invalid identifier `"""productId"""` on PostgreSQL.
            ->get([
                DB::raw('sl."productId"'),
                DB::raw('sl."sectorId"'),
                DB::raw('sl."documentId"'),
                DB::raw('mi."sectorId" as "correctSectorId"'),
            ]);

        if ($corrupted->isEmpty()) {
            Log::info('[issue-used-in-sector-repair] no mis-sectored issue_used_in rows found');

            return;
        }

        $issueIds = $corrupted
            ->pluck('documentId')
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values();

        // Every touched product/sector pair: the wrong sector loses quantity and
        // the correct sector gains it, so both running balances need a replay.
        $pairs = $corrupted
            ->map(fn ($row) => ['productId' => (int) $row->productId, 'sectorId' => (int) $row->sectorId])
            ->concat($corrupted->map(fn ($row) => ['productId' => (int) $row->productId, 'sectorId' => (int) $row->correctSectorId]))
            ->unique(fn ($pair) => $pair['productId'].':'.$pair['sectorId'])
            ->map(fn ($pair) => (object) $pair)
            ->values();

        $issuesRepaired = 0;
        $issuesFailed = 0;
        $outputs = [];

        // One transaction per issue, so a single unrecoverable row logs a
        // warning instead of aborting the whole deploy.
        foreach ($issueIds as $issueId) {
            try {
                DB::transaction(function () use ($issueId) {
                    Artisan::call('scm:repair-vehicle-issue-custody-sector', [
                        '--issue' => $issueId,
                        '--apply' => true,
                    ]);
                });

                $issuesRepaired++;

                if (count($outputs) < 20) {
                    $outputs[] = trim((string) Artisan::output());
                }
            } catch (\Throwable $e) {
                $issuesFailed++;
                Log::error('[issue-used-in-sector-repair] issue repair failed', [
                    'issueId' => (int) $issueId,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        $pairsRecalculated = 0;
        $pairsFailed = 0;

        foreach ($pairs as $pair) {
            try {
                app(StockLedgerService::class)->recalculateBalances((int) $pair->productId, (int) $pair->sectorId);
                $pairsRecalculated++;
            } catch (\Throwable $e) {
                $pairsFailed++;
                Log::error('[issue-used-in-sector-repair] balance replay failed', [
                    'productId' => (int) $pair->productId,
                    'sectorId' => (int) $pair->sectorId,
                    'error' => $e->getMessage(),
                ]);
            }
        }

        Log::info('[issue-used-in-sector-repair] complete', [
            'corruptedRows' => $corrupted->count(),
            'issuesRepaired' => $issuesRepaired,
            'issuesFailed' => $issuesFailed,
            'pairsRecalculated' => $pairsRecalculated,
            'pairsFailed' => $pairsFailed,
            'outputs' => $outputs,
        ]);
    }

    public function down(): void
    {
        // One-time data repair — nothing to roll back.
    }
};
