<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * One-time repair for "Recheck Source" stock transfers created with the
 * quarantine sector mapping inverted by the pre-2026-10-08 transfer form:
 * the transfer sourced from the entry's Recheck sector (`quarantineSectorId`)
 * and targeted the Origin sector (`sectorId`), instead of the other way round.
 *
 * Physical quarantine stock always sits in the Origin sector (`submit()`
 * moves it there) and the Recheck sector is reference-only, so an inverted
 * transfer can never dispatch — it fails with "Insufficient available stock
 * ... in quarantined stock in the source sector (available: 0, ...)".
 *
 * This command swaps `fromSectorId`/`toSectorId` on the affected,
 * not-yet-dispatched records (draft / pending_approval / approved). Guards:
 * - the transfer must have at least one quarantine-linked line;
 * - every quarantine-linked line must reference a quarantine item of the
 *   transfer's own linked entry (lines pointing elsewhere are never touched);
 * - dispatched, received, completed and cancelled records are never touched.
 *
 * Idempotent: after the swap the inverted pattern no longer matches, so
 * re-runs are safe.
 */
class RepairInvertedRecheckTransfers extends Command
{
    protected $signature = 'scm:repair-inverted-recheck-transfers
                            {--transfer= : Repair a single stock_transfers.id}
                            {--apply : Persist the repairs instead of reporting them}';

    protected $description = 'Swap fromSectorId/toSectorId on inverted Recheck Source transfers (source = quarantine origin sector, destination = recheck sector)';

    public function handle(): int
    {
        $apply = (bool) $this->option('apply');
        $onlyTransfer = $this->option('transfer');

        $candidates = $this->invertedTransfers($onlyTransfer);

        if ($candidates->isEmpty()) {
            $this->info('No inverted Recheck Source transfers found.');
            return self::SUCCESS;
        }

        $this->warn(sprintf('Found %d inverted Recheck Source transfer(s).', $candidates->count()));

        foreach ($candidates as $row) {
            $this->line(sprintf(
                'transfer #%d %s [%s] sector %d:%d => %d:%d%s',
                $row->id,
                $row->transferNo,
                $row->status,
                (int) $row->fromSectorId,
                (int) $row->toSectorId,
                (int) $row->originSectorId,
                (int) $row->recheckSectorId,
                $apply ? ' repaired' : ' would repair'
            ));
        }

        if (!$apply) {
            $this->info('Dry-run complete. Re-run with --apply to persist.');
            return self::SUCCESS;
        }

        DB::transaction(function () use ($candidates) {
            foreach ($candidates as $row) {
                DB::table('stock_transfers')
                    ->where('id', $row->id)
                    ->update([
                        'fromSectorId' => $row->originSectorId,
                        'toSectorId' => $row->recheckSectorId,
                    ]);
            }
        });

        $this->info(sprintf('[applied] repaired %d transfer(s).', $candidates->count()));

        return self::SUCCESS;
    }

    private function invertedTransfers(?string $onlyTransfer): Collection
    {
        return DB::table('stock_transfers as st')
            ->join('quarantine_entries as qe', 'qe.id', '=', 'st.quarantineId')
            ->whereNull('qe.deleted_at')
            ->whereIn('st.status', ['draft', 'pending_approval', 'approved'])
            ->whereNotNull('qe.quarantineSectorId')
            ->whereNotNull('qe.sectorId')
            ->whereColumn('qe.quarantineSectorId', '<>', 'qe.sectorId')
            ->whereColumn('st.fromSectorId', '=', 'qe.quarantineSectorId')
            ->whereColumn('st.toSectorId', '=', 'qe.sectorId')
            ->when($onlyTransfer, fn ($query) => $query->where('st.id', (int) $onlyTransfer))
            ->whereExists(function ($query) {
                $query->select(DB::raw(1))
                    ->from('stock_transfer_items as sti')
                    ->join('quarantine_items as qi', 'qi.id', '=', 'sti.quarantineItemId')
                    ->whereColumn('sti.transferId', 'st.id')
                    ->whereColumn('qi.quarantineEntryId', 'st.quarantineId');
            })
            ->whereNotExists(function ($query) {
                $query->select(DB::raw(1))
                    ->from('stock_transfer_items as sti')
                    ->whereColumn('sti.transferId', 'st.id')
                    ->whereNotNull('sti.quarantineItemId')
                    ->whereNotExists(function ($inner) {
                        $inner->select(DB::raw(1))
                            ->from('quarantine_items as qi')
                            ->whereColumn('qi.id', 'sti.quarantineItemId')
                            ->whereColumn('qi.quarantineEntryId', 'st.quarantineId');
                    });
            })
            ->orderBy('st.id')
            ->get([
                'st.id',
                'st.transferNo',
                'st.status',
                'st.fromSectorId',
                'st.toSectorId',
                'st.quarantineId',
                'qe.sectorId as originSectorId',
                'qe.quarantineSectorId as recheckSectorId',
            ]);
    }
}
