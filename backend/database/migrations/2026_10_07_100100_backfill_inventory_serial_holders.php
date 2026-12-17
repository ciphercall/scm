<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const HELD_STATUSES = ['issued', 'in_use'];

    /** material_issues column per issueType that identifies the receiving holder. */
    private const ISSUE_HOLDER_COLUMNS = [
        'employee' => 'employeeId',
        'user' => 'employeeId', // legacy alias used by older rows
        'vehicle' => 'vehicleId',
        'department' => 'departmentId',
        'project' => 'projectId',
        'flock' => 'flockId',
    ];

    /**
     * Best-effort: the holder columns were dropped on write until now, so
     * serials issued through material issues lost the entity that received
     * them. Rebuild that from the issue ledger, then link serials to custody
     * lines where the (holder, product, sector) match is unambiguous.
     */
    public function up(): void
    {
        $this->backfillHoldersFromIssues();
        $this->linkUnambiguousCustodyAssignments();
    }

    private function backfillHoldersFromIssues(): void
    {
        $latestIssueTransaction = DB::table('inventory_serials_transactions')
            ->selectRaw('"serialId", MAX(id) as last_id')
            ->where('referenceType', 'material_issue')
            ->groupBy('serialId');

        DB::table('inventory_serials as s')
            ->joinSub($latestIssueTransaction, 'lt', 'lt.serialId', '=', 's.id')
            ->join('inventory_serials_transactions as t', 't.id', '=', 'lt.last_id')
            ->join('material_issues as mi', 'mi.id', '=', 't.referenceId')
            ->whereIn('s.status', self::HELD_STATUSES)
            ->whereNull('s.holderType')
            ->whereNull('s.deleted_at')
            ->select([
                's.id as serial_id',
                'mi.issueType',
                'mi.employeeId',
                'mi.vehicleId',
                'mi.departmentId',
                'mi.projectId',
                'mi.flockId',
            ])
            ->orderBy('s.id')
            ->chunk(500, function ($rows) {
                foreach ($rows as $row) {
                    $column = self::ISSUE_HOLDER_COLUMNS[$row->issueType] ?? null;

                    if (!$column || empty($row->{$column})) {
                        continue; // sector issues intentionally keep holder = sector context only
                    }

                    DB::table('inventory_serials')->where('id', $row->serial_id)->update([
                        'holderType' => $row->issueType === 'user' ? 'employee' : $row->issueType,
                        'holderId' => (int) $row->{$column},
                    ]);
                }
            });
    }

    private function linkUnambiguousCustodyAssignments(): void
    {
        $assignments = DB::table('stock_custody_assignments')
            ->whereNull('deleted_at')
            ->whereIn('status', ['active', 'partially_returned'])
            ->whereRaw('"assignedQty" - COALESCE("returnedQty", 0) > 0')
            ->orderBy('id')
            ->get(['id', 'custodyType', 'custodyHolderId', 'productId', 'sectorId', 'assignedQty', 'returnedQty']);

        if ($assignments->isEmpty()) {
            return;
        }

        $linkedCounts = DB::table('inventory_serials')
            ->whereNull('deleted_at')
            ->whereNotNull('custodyAssignmentId')
            ->selectRaw('"custodyAssignmentId", COUNT(*) as linked')
            ->groupBy('custodyAssignmentId')
            ->pluck('linked', 'custodyAssignmentId');

        $groups = $assignments->groupBy(fn ($a) => implode(':', [
            $a->custodyType === 'user' ? 'employee' : $a->custodyType,
            $a->custodyHolderId,
            $a->productId,
            $a->sectorId,
        ]));

        foreach ($groups as $group) {
            // More than one active line for the same holder/product/sector is
            // ambiguous — leave those for the assignment screen to resolve.
            if ($group->count() !== 1) {
                continue;
            }

            $assignment = $group->first();
            $holderType = $assignment->custodyType === 'user' ? 'employee' : $assignment->custodyType;
            $capacity = (int) floor(($assignment->assignedQty - $assignment->returnedQty) - ($linkedCounts[$assignment->id] ?? 0));

            if ($capacity <= 0) {
                continue;
            }

            $serialIds = DB::table('inventory_serials')
                ->whereNull('deleted_at')
                ->whereNull('custodyAssignmentId')
                ->whereIn('status', self::HELD_STATUSES)
                ->where('productId', $assignment->productId)
                ->where('sectorId', $assignment->sectorId)
                ->where('holderType', $holderType)
                ->where('holderId', $assignment->custodyHolderId)
                ->orderBy('id')
                ->limit($capacity)
                ->pluck('id');

            if ($serialIds->isNotEmpty()) {
                DB::table('inventory_serials')
                    ->whereIn('id', $serialIds)
                    ->update(['custodyAssignmentId' => $assignment->id]);
            }
        }
    }

    public function down(): void
    {
        // Best-effort backfill; leaving the derived links in place is safe.
    }
};
