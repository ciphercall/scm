<?php

namespace App\Console\Commands;

use App\Models\ProductSerial;
use App\Models\Stock;
use App\Services\ProductSerialService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * One-time backfill: explode every legacy comma-separated serialNo blob into
 * per-serial `product_serials` rows.
 *
 * Pass order is deliberate — later passes are stronger evidence and overwrite
 * earlier ones (upsert on UNIQUE(productId, serialNo)):
 *   1. discovery — every document table that carries a serialNo blob
 *      (grn_items, qc_chunk_logs, putaway_items, warranties, claim items,
 *      stock_ledgers, issue/return items, repair/quarantine items) registers
 *      serials with status 'unknown' plus whatever location hints exist.
 *   2. stocks — the batch-level blob: serials get the row's current
 *      location and a pool-derived status. A stock blob is never cleared on
 *      outbound moves, so this proves "passed through", not "still here" —
 *      passes 3–4 correct it.
 *   3. active custody assignments — serials still held move to 'in_custody'
 *      pointed at the assignment's stock row.
 *   4. terminal documents — vendor returns (deducted), live QC-failed
 *      items, and open quarantine entries mark their serials
 *      vendor_returned / qc_failed / quarantine.
 *
 * Idempotent (upsert-only) and chunked; --dry-run (default) reports counts
 * and conflicts without writing. Dispatched on deploy by
 * 2026_09_29_100100_dispatch_product_serial_backfill via BackfillProductSerialsJob.
 */
class BackfillProductSerials extends Command
{
    protected $signature = 'scm:backfill-product-serials
                            {--apply : Persist the backfill instead of reporting it}
                            {--chunk=1000 : Source rows per chunk}
                            {--source=* : Limit to specific passes (discovery, stocks, custody, terminal)}';

    protected $description = 'Explode comma-separated serialNo columns into product_serials rows';

    private ProductSerialService $serials;

    private bool $apply = false;

    private int $chunk = 1000;

    /** @var array<string, int> */
    private array $stats = [];

    /** @var array<int, string> */
    private array $warnings = [];

    /** serial key "productId|serial" -> "stockId" seen during the stocks pass */
    private array $seenOnStock = [];

    public function handle(ProductSerialService $serials): int
    {
        $this->serials = $serials;
        $this->apply = (bool) $this->option('apply');
        $this->chunk = max(100, (int) $this->option('chunk'));

        $only = array_filter((array) $this->option('source'));
        $run = fn (string $pass): bool => $only === [] || in_array($pass, $only, true);

        $this->info($this->apply ? '[apply] Writing product_serials rows.' : '[dry-run] Counting only — pass --apply to persist.');

        if ($run('discovery')) {
            $this->passDiscovery();
        }
        if ($run('stocks')) {
            $this->passStocks();
        }
        if ($run('custody')) {
            $this->passCustody();
        }
        if ($run('terminal')) {
            $this->passTerminal();
        }

        foreach ($this->stats as $label => $count) {
            $this->line(sprintf('  %-58s %8d', $label, $count));
        }

        foreach ($this->warnings as $warning) {
            $this->warn($warning);
        }

        if (!$this->apply) {
            $this->info('Dry-run complete. Re-run with --apply to persist.');
        }

        return self::SUCCESS;
    }

    private function bump(string $label, int $by = 1): void
    {
        $this->stats[$label] = ($this->stats[$label] ?? 0) + $by;
    }

    private function addWarning(string $message): void
    {
        if (count($this->warnings) < 50) {
            $this->warnings[] = $message;
        }
    }

    /**
     * Chunk a table's serial-bearing rows and hand each row to $rowHandler.
     * $idColumn must be unambiguous (e.g. 'gi.id' on joined queries).
     */
    private function eachRow(\Illuminate\Database\Query\Builder $query, string $idColumn, callable $rowHandler): void
    {
        $query->chunkById($this->chunk, function ($rows) use ($rowHandler) {
            foreach ($rows as $row) {
                $rowHandler($row);
            }
        }, $idColumn, 'id');
    }

    // ---------------------------------------------------------------------
    // Pass 1 — discovery: every document-level serial blob registers rows.
    // ---------------------------------------------------------------------

    private function passDiscovery(): void
    {
        // grn_items + grn header (company/sector)
        $this->eachRow(
            DB::table('grn_items as gi')
                ->join('goods_receive_notes as g', 'g.id', '=', 'gi.grnId')
                ->whereNotNull('gi.serialNo')->where('gi.serialNo', '!=', '')
                ->select(['gi.id', 'gi.productId', 'gi.serialNo', 'gi.batchNo', 'gi.lotNo', 'g.companyId', 'g.sectorId']),
            'gi.id',
            function ($row) {
                $this->bump('discovery:grn_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                ]));
            }
        );

        // qc_chunk_logs via their inspection
        $this->eachRow(
            DB::table('qc_chunk_logs as cl')
                ->join('qc_inspections as qi', 'qi.id', '=', 'cl.inspectionId')
                ->whereNotNull('cl.serialNo')->where('cl.serialNo', '!=', '')
                ->select(['cl.id', 'qi.productId', 'cl.serialNo', 'cl.batchNo', 'cl.lotNo', 'qi.companyId', 'qi.sectorId']),
            'cl.id',
            function ($row) {
                $this->bump('discovery:qc_chunk_logs:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                ]));
            }
        );

        // putaway_items via putaway header
        if (DB::getSchemaBuilder()->hasTable('putaway_items')) {
            $this->eachRow(
                DB::table('putaway_items as pi')
                    ->leftJoin('putaways as p', 'p.id', '=', 'pi.putawayId')
                    ->whereNotNull('pi.serialNo')->where('pi.serialNo', '!=', '')
                    ->select(['pi.id', 'pi.productId', 'pi.serialNo', 'pi.batchNo', 'pi.lotNo', 'p.companyId', 'p.sectorId']),
                'pi.id',
                function ($row) {
                    $this->bump('discovery:putaway_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                        'companyId' => $row->companyId,
                        'sectorId' => $row->sectorId,
                        'batchNo' => $row->batchNo,
                        'lotNo' => $row->lotNo,
                    ]));
                }
            );
        }

        // warranties
        $this->eachRow(
            DB::table('warranties')
                ->whereNotNull('serialNo')->where('serialNo', '!=', '')
                ->select(['id', 'productId', 'serialNo', 'batchNo', 'companyId']),
            'id',
            function ($row) {
                $this->bump('discovery:warranties:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'companyId' => $row->companyId,
                    'batchNo' => $row->batchNo,
                ]));
            }
        );

        // warranty_claim_items
        $this->eachRow(
            DB::table('warranty_claim_items')
                ->whereNotNull('serialNo')->where('serialNo', '!=', '')
                ->select(['id', 'productId', 'serialNo', 'batchNo', 'lotNo', 'stockId']),
            'id',
            function ($row) {
                $this->bump('discovery:warranty_claim_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'stockId' => $row->stockId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                ]));
            }
        );

        // stock_ledgers (partitioned — chunkById on id is fine)
        $this->eachRow(
            DB::table('stock_ledgers')
                ->whereNotNull('serialNo')->where('serialNo', '!=', '')
                ->select(['id', 'productId', 'serialNo', 'batchNo', 'lotNo', 'sectorId', 'companyId', 'stockId']),
            'id',
            function ($row) {
                $this->bump('discovery:stock_ledgers:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'stockId' => $row->stockId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                ]));
            }
        );

        // material_issue_items via parent issue
        $this->eachRow(
            DB::table('material_issue_items as mii')
                ->join('material_issues as mi', 'mi.id', '=', 'mii.issueId')
                ->whereNotNull('mii.serialNo')->where('mii.serialNo', '!=', '')
                ->select(['mii.id', 'mii.productId', 'mii.serialNo', 'mii.batchNo', 'mii.lotNo', 'mii.stockId', 'mii.usedStockId', 'mi.companyId', 'mi.sectorId']),
            'mii.id',
            function ($row) {
                $this->bump('discovery:material_issue_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'stockId' => $row->usedStockId ?? $row->stockId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                ]));
            }
        );

        // material_return_items via parent return
        $this->eachRow(
            DB::table('material_return_items as mri')
                ->join('material_returns as mr', 'mr.id', '=', 'mri.returnId')
                ->whereNotNull('mri.serialNo')->where('mri.serialNo', '!=', '')
                ->select(['mri.id', 'mri.productId', 'mri.serialNo', 'mri.batchNo', 'mri.lotNo', 'mri.stockId', 'mr.companyId', 'mr.sectorId']),
            'mri.id',
            function ($row) {
                $this->bump('discovery:material_return_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'stockId' => $row->stockId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                ]));
            }
        );

        // repair_order_items via parent order
        if (DB::getSchemaBuilder()->hasTable('repair_order_items')) {
            $this->eachRow(
                DB::table('repair_order_items as roi')
                    ->join('repair_orders as ro', 'ro.id', '=', 'roi.repairOrderId')
                    ->whereNotNull('roi.serialNo')->where('roi.serialNo', '!=', '')
                    ->select(['roi.id', 'roi.productId', 'roi.serialNo', 'roi.batchNo', 'ro.companyId', 'ro.returnSectorId']),
                'roi.id',
                function ($row) {
                    $this->bump('discovery:repair_order_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                        'companyId' => $row->companyId,
                        'sectorId' => $row->returnSectorId,
                        'batchNo' => $row->batchNo,
                    ]));
                }
            );
        }

        // quarantine_items via parent entry (status set in the terminal pass)
        if (DB::getSchemaBuilder()->hasTable('quarantine_items')) {
            $this->eachRow(
                DB::table('quarantine_items as qi')
                    ->join('quarantine_entries as qe', 'qe.id', '=', 'qi.quarantineEntryId')
                    ->whereNotNull('qi.serialNo')->where('qi.serialNo', '!=', '')
                    ->select(['qi.id', 'qi.productId', 'qi.serialNo', 'qi.batchNo', 'qi.lotNo', 'qi.stockId', 'qe.companyId', 'qe.sectorId']),
                'qi.id',
                function ($row) {
                    $this->bump('discovery:quarantine_items:serials', $this->registerRow($row->productId, $row->serialNo, [
                        'companyId' => $row->companyId,
                        'sectorId' => $row->sectorId,
                        'stockId' => $row->stockId,
                        'batchNo' => $row->batchNo,
                        'lotNo' => $row->lotNo,
                    ]));
                }
            );
        }
    }

    // ---------------------------------------------------------------------
    // Pass 2 — stocks: serials get the row's location + pool-derived status.
    // ---------------------------------------------------------------------

    private function passStocks(): void
    {
        $this->eachRow(
            DB::table('stocks')
                ->whereNotNull('serialNo')->where('serialNo', '!=', '')
                ->whereNull('deleted_at')
                ->select(['id', 'productId', 'companyId', 'sectorId', 'serialNo', 'batchNo', 'lotNo', 'stockCondition', 'stockPool']),
            'id',
            function ($row) {
                $serials = $this->serials->parseSerials($row->serialNo);
                if ($serials === []) {
                    return;
                }

                foreach ($serials as $serial) {
                    $key = $row->productId . '|' . $serial;
                    if (isset($this->seenOnStock[$key]) && $this->seenOnStock[$key] !== (string) $row->id) {
                        $this->addWarning(sprintf(
                            'serial "%s" (product %d) seen on stock rows %s and %d — last wins',
                            $serial, $row->productId, $this->seenOnStock[$key], $row->id
                        ));
                    }
                    $this->seenOnStock[$key] = (string) $row->id;
                }

                $this->bump('stocks:rows');
                $this->bump('stocks:serials', count($serials));

                if (!$this->apply) {
                    return;
                }

                $stock = new Stock();
                $stock->setRawAttributes((array) $row, true);
                $this->serials->syncListToStock($stock, $row->serialNo);
            }
        );
    }

    // ---------------------------------------------------------------------
    // Pass 3 — active custody: serials still held are in_custody.
    // ---------------------------------------------------------------------

    private function passCustody(): void
    {
        $this->eachRow(
            DB::table('stock_custody_assignments')
                ->whereNotNull('serialNo')->where('serialNo', '!=', '')
                ->where(function ($q) {
                    $q->where('status', 'active')
                        ->orWhereRaw('"assignedQty" > "returnedQty"');
                })
                ->select(['id', 'productId', 'serialNo', 'batchNo', 'lotNo', 'stockId', 'sectorId', 'companyId', 'stockCondition']),
            'id',
            function ($row) {
                $this->bump('custody:rows');
                $this->bump('custody:serials', count($this->serials->parseSerials($row->serialNo)));

                if (!$this->apply) {
                    return;
                }

                $this->serials->upsertSerials((int) $row->productId, (string) $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'stockId' => $row->stockId,
                    'stockCondition' => $row->stockCondition,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                    'status' => ProductSerial::STATUS_IN_CUSTODY,
                ]);
            }
        );
    }

    // ---------------------------------------------------------------------
    // Pass 4 — terminal documents: strongest evidence wins.
    // ---------------------------------------------------------------------

    private function passTerminal(): void
    {
        // Vendor returns whose stock was already deducted (approved+).
        $this->eachRow(
            DB::table('vendor_return_items as vri')
                ->join('vendor_returns as vr', 'vr.id', '=', 'vri.returnId')
                ->whereNotNull('vri.serialNo')->where('vri.serialNo', '!=', '')
                ->whereIn('vr.status', ['approved', 'pending_pickup', 'shipped', 'received_by_vendor', 'credit_received', 'closed'])
                ->select(['vri.id', 'vri.productId', 'vri.serialNo', 'vri.batchNo', 'vr.companyId', 'vr.sectorId']),
            'vri.id',
            function ($row) {
                $this->bump('terminal:vendor_return_items:rows');
                $this->bump('terminal:vendor_return_items:serials', count($this->serials->parseSerials($row->serialNo)));

                if (!$this->apply) {
                    return;
                }

                $this->serials->upsertSerials((int) $row->productId, (string) $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'batchNo' => $row->batchNo,
                    'status' => ProductSerial::STATUS_VENDOR_RETURNED,
                ]);
            }
        );

        // QC-failed items that have not been returned/resolved → qc_failed;
        // returned ones → vendor_returned.
        $this->eachRow(
            DB::table('qc_failed_items')
                ->whereNotNull('serialNo')->where('serialNo', '!=', '')
                ->select(['id', 'productId', 'serialNo', 'batchNo', 'lotNo', 'sectorId', 'companyId', 'stockId', 'status']),
            'id',
            function ($row) {
                $terminal = in_array($row->status, ['returned', 'resolved'], true)
                    ? ProductSerial::STATUS_VENDOR_RETURNED
                    : ProductSerial::STATUS_QC_FAILED;

                $this->bump('terminal:qc_failed_items:rows');
                $this->bump('terminal:qc_failed_items:serials', count($this->serials->parseSerials($row->serialNo)));

                if (!$this->apply) {
                    return;
                }

                $this->serials->upsertSerials((int) $row->productId, (string) $row->serialNo, [
                    'companyId' => $row->companyId,
                    'sectorId' => $row->sectorId,
                    'stockId' => $row->stockId,
                    'batchNo' => $row->batchNo,
                    'lotNo' => $row->lotNo,
                    'status' => $terminal,
                ]);
            }
        );

        // Open quarantine entries (not yet decided/closed/cancelled) → quarantine.
        if (DB::getSchemaBuilder()->hasTable('quarantine_items')) {
            $this->eachRow(
                DB::table('quarantine_items as qi')
                    ->join('quarantine_entries as qe', 'qe.id', '=', 'qi.quarantineEntryId')
                    ->whereNotNull('qi.serialNo')->where('qi.serialNo', '!=', '')
                    ->whereIn('qe.status', ['pending_review', 'under_review'])
                    ->select(['qi.id', 'qi.productId', 'qi.serialNo', 'qi.batchNo', 'qi.lotNo', 'qi.stockId', 'qe.companyId', 'qe.sectorId']),
                'qi.id',
                function ($row) {
                    $this->bump('terminal:quarantine_items:rows');
                    $this->bump('terminal:quarantine_items:serials', count($this->serials->parseSerials($row->serialNo)));

                    if (!$this->apply) {
                        return;
                    }

                    $this->serials->upsertSerials((int) $row->productId, (string) $row->serialNo, [
                        'companyId' => $row->companyId,
                        'sectorId' => $row->sectorId,
                        'stockId' => $row->stockId,
                        'batchNo' => $row->batchNo,
                        'lotNo' => $row->lotNo,
                        'status' => ProductSerial::STATUS_QUARANTINE,
                    ]);
                }
            );
        }
    }

    /**
     * register() wrapper returning the number of serials parsed (for stats).
     */
    private function registerRow(?int $productId, ?string $serialNo, array $attrs): int
    {
        if (!$productId || !$serialNo) {
            return 0;
        }

        if (!$this->apply) {
            return count($this->serials->parseSerials((string) $serialNo));
        }

        return $this->serials->register((int) $productId, (string) $serialNo, $attrs);
    }
}
