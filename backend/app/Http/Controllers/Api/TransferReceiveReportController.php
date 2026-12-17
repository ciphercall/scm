<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\Schema;
use App\Models\Stock;

class TransferReceiveReportController extends Controller
{
    private const TRANSFER_VIEW = 'view_scm_stock_transfer_summary';
    private const RECEIVE_VIEW = 'view_scm_stock_receive_summary';

    private function validated(Request $request): array
    {
        return $request->validate([
            'company_id' => ['nullable', 'integer', 'min:1'],
            'from_sector_ids' => ['nullable', 'array'],
            'from_sector_ids.*' => ['integer', 'min:1', 'distinct'],
            'to_sector_ids' => ['nullable', 'array'],
            'to_sector_ids.*' => ['integer', 'min:1', 'distinct'],
            'product_id' => ['nullable', 'integer', 'min:1'],
            'transfer_no' => ['nullable', 'string', 'max:100'],
            'invoice_no' => ['nullable', 'string', 'max:100'],
            'status' => ['nullable', 'string', 'max:60'],
            'requested_by' => ['nullable', 'integer', 'min:1'],
            'approved_by' => ['nullable', 'integer', 'min:1'],
            'dispatched_by' => ['nullable', 'integer', 'min:1'],
            'received_by' => ['nullable', 'integer', 'min:1'],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
            'group_by' => ['nullable', Rule::in(['product', 'from_sector', 'to_sector', 'status'])],
            'difference_only' => ['nullable', 'boolean'],
            'document_type' => ['nullable', Rule::in(['transfer', 'receive'])],
            'labour_ref' => ['nullable', 'regex:/^(transfer|receive):[1-9][0-9]*$/'],
        ]);
    }

    private function transferQuery(array $f)
    {
        $q = DB::table(self::TRANSFER_VIEW . ' as v');
        if (!empty($f['company_id'])) $q->where('v.companyId', $f['company_id']);
        if (!empty($f['from_sector_ids'])) $q->whereIn('v.fromSectorId', $f['from_sector_ids']);
        if (!empty($f['to_sector_ids'])) $q->whereIn('v.toSectorId', $f['to_sector_ids']);
        if (!empty($f['product_id'])) $q->where('v.productId', $f['product_id']);
        if (!empty($f['transfer_no'])) $q->where('v.transferNo', 'ilike', '%' . $f['transfer_no'] . '%');
        if (!empty($f['status'])) $q->where('v.transferStatus', $f['status']);
        foreach (['requested_by' => 'requestedBy', 'approved_by' => 'approvedBy', 'dispatched_by' => 'dispatchedBy', 'received_by' => 'receivedBy'] as $arg => $column) {
            if (!empty($f[$arg])) $q->where('v.' . $column, $f[$arg]);
        }
        if (!empty($f['from_date'])) $q->whereDate('v.reportDate', '>=', $f['from_date']);
        if (!empty($f['to_date'])) $q->whereDate('v.reportDate', '<=', $f['to_date']);
        return $q;
    }

    private function receiveQuery(array $f)
    {
        $q = DB::table(self::RECEIVE_VIEW . ' as v')
            ->leftJoin('stock_transfers as st', 'st.id', '=', 'v.transferId');
        if (!empty($f['company_id'])) $q->where('st.companyId', $f['company_id']);
        if (!empty($f['from_sector_ids'])) $q->whereIn('v.transferFrom', $f['from_sector_ids']);
        if (!empty($f['to_sector_ids'])) $q->whereIn('v.receiveStore', $f['to_sector_ids']);
        if (!empty($f['product_id'])) $q->where('v.productId', $f['product_id']);
        if (!empty($f['transfer_no'])) $q->where('st.transferNo', 'ilike', '%' . $f['transfer_no'] . '%');
        if (!empty($f['invoice_no'])) $q->where('v.invoiceNo', 'ilike', '%' . $f['invoice_no'] . '%');
        if (!empty($f['status'])) $q->where('v.receiveStatus', $f['status']);
        if (!empty($f['approved_by'])) $q->where('v.approvedBy', $f['approved_by']);
        if (!empty($f['from_date'])) $q->whereDate('v.reportDate', '>=', $f['from_date']);
        if (!empty($f['to_date'])) $q->whereDate('v.reportDate', '<=', $f['to_date']);
        return $q;
    }

    public function transfers(Request $request)
    {
        $f = $this->validated($request);
        $data = $this->transferQuery($f)
            ->leftJoin('stock_transfers as hdr', 'hdr.id', '=', 'v.transferId')
            ->select('v.*', 'hdr.labourBill', 'hdr.labourGroupId', 'hdr.loadBy')
            ->orderByDesc('v.reportDate')->orderByDesc('v.transferItemId')->limit(3000)->get();
        return response()->json(['data' => $data]);
    }

    public function receives(Request $request)
    {
        $f = $this->validated($request);
        $data = $this->receiveQuery($f)
            ->leftJoin('stock_receives as hdr', 'hdr.id', '=', 'v.receiveId')
            ->select('v.*', 'st.transferNo', 'st.companyId', 'hdr.labourBill', 'hdr.labourId', 'hdr.isLabourBill')
            ->orderByDesc('v.reportDate')->orderByDesc('v.receiveDetailId')->limit(3000)->get();
        return response()->json(['data' => $data]);
    }

    public function reconciliation(Request $request)
    {
        $f = $this->validated($request);
        // This is the authoritative transfer-item snapshot, NOT an arbitrary
        // join on productId (a transfer may contain multiple lines per product).
        $q = $this->transferQuery($f)
            ->select('v.*')
            ->selectRaw('COALESCE(v."dispatchedQty", 0) - COALESCE(v."receivedQty", 0) as "pendingQty"');
        if (!empty($f['difference_only'])) {
            $q->whereRaw('COALESCE(v."dispatchedQty",0) <> COALESCE(v."receivedQty",0)');
        }
        return response()->json(['data' => $q->orderByDesc('v.reportDate')->limit(3000)->get()]);
    }

   public function summary(Request $request)
    {
        $f = $this->validated($request);

        // PostgreSQL case-sensitive column names
        $map = [
            'product' => [
                'v."productId"',
                'v."productName"',
            ],

            'from_sector' => [
                'v."fromSectorId"',
                'v."fromSectorName"',
            ],

            'to_sector' => [
                'v."toSectorId"',
                'v."toSectorName"',
            ],

            'status' => [
                'v."transferStatus"',
                'v."transferStatus"',
            ],
        ];

        $groupBy = $f['group_by'] ?? 'product';

        [$idCol, $nameCol] = $map[$groupBy];

        $rows = $this->transferQuery($f)
            ->selectRaw(
                "{$idCol} AS \"groupId\", " .
                "{$nameCol} AS \"groupName\""
            )
            ->selectRaw(
                'SUM(COALESCE(v."requestedQty", 0)) AS "requestedQty"'
            )
            ->selectRaw(
                'SUM(COALESCE(v."dispatchedQty", 0)) AS "dispatchedQty"'
            )
            ->selectRaw(
                'SUM(COALESCE(v."receivedQty", 0)) AS "receivedQty"'
            )
            ->selectRaw(
                'SUM(
                    COALESCE(v."dispatchedQty", 0)
                    - COALESCE(v."receivedQty", 0)
                ) AS "pendingQty"'
            )
            ->selectRaw(
                'SUM(COALESCE(v."totalCost", 0)) AS "totalValue"'
            )
            ->selectRaw(
                'SUM(COALESCE(v."totalCost", 0))
                    / NULLIF(SUM(COALESCE(v."dispatchedQty", 0)), 0) AS "unitCost"'
            )
            ->selectRaw('COUNT(DISTINCT v."transferId") AS "transferCount"')
            ->selectRaw('MAX(v."reportDate") AS "lastTransferDate"')
            ->selectRaw(
                "STRING_AGG(DISTINCT v.\"fromSectorName\"::text, ', ' ORDER BY v.\"fromSectorName\"::text) AS \"fromSectorName\""
            )
            ->selectRaw(
                "STRING_AGG(DISTINCT v.\"toSectorName\"::text, ', ' ORDER BY v.\"toSectorName\"::text) AS \"toSectorName\""
            )
            ->groupByRaw(
                "{$idCol}, {$nameCol}"
            )
            ->orderByDesc('totalValue')
            ->limit(500)
            ->get();

        // Current available GOOD stock (available pool + good condition) per group.
        // Not meaningful when grouped by status, so it stays null there.
        $stockByGroup = [];
        if ($groupBy !== 'status') {
            $stockQ = DB::table('stocks as s')
                ->whereNull('s.deleted_at')
                ->where('s.stockPool', Stock::POOL_AVAILABLE)
                ->where('s.stockCondition', Stock::CONDITION_GOOD);
            if (!empty($f['company_id'])) $stockQ->where('s.companyId', $f['company_id']);
            if ($groupBy === 'product') {
                // limit to the sectors the report is about (from + to), if any were chosen
                $scope = array_values(array_unique(array_merge(
                    $f['from_sector_ids'] ?? [],
                    $f['to_sector_ids'] ?? []
                )));
                if ($scope) $stockQ->whereIn('s.sectorId', $scope);
                $stockCol = 's."productId"';
            } else {
                if (!empty($f['product_id'])) $stockQ->where('s.productId', $f['product_id']);
                $stockCol = 's."sectorId"';
            }
            $stockByGroup = $stockQ
                ->selectRaw("{$stockCol} AS \"gid\", SUM(COALESCE(s.\"availableQty\", 0)) AS \"qty\"")
                ->groupByRaw($stockCol)
                ->pluck('qty', 'gid')
                ->all();
        }
        foreach ($rows as $row) {
            $row->availableGoodQty = $groupBy === 'status'
                ? null
                : (float) ($stockByGroup[$row->groupId] ?? 0);
        }

        return response()->json([
            'data' => $rows,
        ]);
    }
    /**
     * One row per transfer or receive document. Labour bill is a HEADER expense,
     * so never sum it through stock_transfer_items/stock_receive_details.
     * Date filters use the respective document date.
     */
    // Separate Labour Bill endpoints, each locked to its own source table.
    public function transferLabour(Request $request)
    {
        $request->merge(['document_type' => 'transfer']);
        return $this->labour($request);
    }

    public function receiveLabour(Request $request)
    {
        $request->merge(['document_type' => 'receive']);
        return $this->labour($request);
    }

    private function labourProductNames(string $kind, array $ids): array
    {
        if (count($ids) === 0) return [];
        $table = $kind === 'transfer' ? 'stock_transfer_items' : 'stock_receive_details';
        $fk = $kind === 'transfer' ? 'transferId' : 'receiveId';
        return DB::table($table . ' as li')
            ->leftJoin('products as p', 'p.id', '=', 'li.productId')
            ->whereIn('li.' . $fk, $ids)
            ->selectRaw('li."' . $fk . '" as "docId"')
            ->selectRaw("STRING_AGG(DISTINCT p.\"productName\"::text, ', ' ORDER BY p.\"productName\"::text) as \"names\"")
            ->groupBy('li.' . $fk)
            ->pluck('names', 'docId')->all();
    }

    /** One document header = one labour bill, independent of item count. */
    public function labour(Request $request)
    {
        $f = $this->validated($request);
        [$labourKind, $labourId] = !empty($f['labour_ref'])
            ? explode(':', $f['labour_ref'], 2) : [null, null];
        if ($labourKind && !empty($f['document_type']) && $labourKind !== $f['document_type']) {
            return response()->json(['message' => 'Selected labour does not belong to this report.'], 422);
        }
        $kind = $f['document_type'] ?? $labourKind;
        $rows = collect();
        if ($kind !== 'receive') {
            $t = DB::table('stock_transfers as t')
                ->leftJoin('sectors as fs', 'fs.id', '=', 't.fromSectorId')
                ->leftJoin('sectors as ts', 'ts.id', '=', 't.toSectorId')
                ->whereNull('t.deleted_at')->where('t.labourBill', '>', 0);
            if ($labourKind === 'transfer') $t->where('t.loadBy', (int) $labourId);
            if (!empty($f['company_id'])) $t->where('t.companyId', $f['company_id']);
            if (!empty($f['from_sector_ids'])) $t->whereIn('t.fromSectorId', $f['from_sector_ids']);
            if (!empty($f['to_sector_ids'])) $t->whereIn('t.toSectorId', $f['to_sector_ids']);
            if (!empty($f['transfer_no'])) $t->where('t.transferNo', 'ilike', '%' . $f['transfer_no'] . '%');
            if (!empty($f['status'])) $t->where('t.status', $f['status']);
            if (!empty($f['from_date'])) $t->whereDate('t.transferDate', '>=', $f['from_date']);
            if (!empty($f['to_date'])) $t->whereDate('t.transferDate', '<=', $f['to_date']);
            if (!empty($f['product_id'])) {
                $t->whereExists(function ($q) use ($f) {
                    $q->selectRaw('1')->from('stock_transfer_items as li')
                        ->whereColumn('li.transferId', 't.id')
                        ->where('li.productId', $f['product_id']);
                });
            }
            $tRows = $t->selectRaw("'transfer' as \"documentType\"")
                ->addSelect('t.id as documentId', 't.transferNo as documentNo',
                    't.transferDate as reportDate', 't.companyId',
                    't.fromSectorId', 't.toSectorId',
                    'fs.name as fromSectorName', 'ts.name as toSectorName',
                    't.status as documentStatus', 't.labourBill', 't.labourGroupId', 't.loadBy')
                ->orderByDesc('t.transferDate')->orderByDesc('t.id')->limit(3000)->get();
            $products = $this->labourProductNames('transfer', $tRows->pluck('documentId')->all());
            foreach ($tRows as $row) {
                $row->labourName = $row->loadBy ? ('Labour #' . $row->loadBy) : '-'; // Frontend resolves SalesService labourName
                $row->productName = $products[$row->documentId] ?? '-';
                $row->transferLabourBill = $row->labourBill;
                $row->receiveLabourBill = null;
                $rows->push($row);
            }
        }
        if ($kind !== 'transfer') {
            $r = DB::table('stock_receives as r')
                ->leftJoin('stock_transfers as t', 't.id', '=', 'r.transferId')
                ->leftJoin('sectors as fs', 'fs.id', '=', 'r.transferFrom')
                ->leftJoin('sectors as ts', 'ts.id', '=', 'r.receiveStore')
                ->whereNull('r.deleted_at')->where('r.labourBill', '>', 0);
            if ($labourKind === 'receive') $r->where('r.labourId', (int) $labourId);
            if (!empty($f['company_id'])) $r->where('t.companyId', $f['company_id']);
            if (!empty($f['from_sector_ids'])) $r->whereIn('r.transferFrom', $f['from_sector_ids']);
            if (!empty($f['to_sector_ids'])) $r->whereIn('r.receiveStore', $f['to_sector_ids']);
            if (!empty($f['transfer_no'])) $r->where('t.transferNo', 'ilike', '%' . $f['transfer_no'] . '%');
            if (!empty($f['invoice_no'])) $r->where('r.invoiceNo', 'ilike', '%' . $f['invoice_no'] . '%');
            if (!empty($f['status'])) $r->where('r.status', $f['status']);
            if (!empty($f['from_date'])) $r->whereDate('r.invoiceDate', '>=', $f['from_date']);
            if (!empty($f['to_date'])) $r->whereDate('r.invoiceDate', '<=', $f['to_date']);
            if (!empty($f['product_id'])) {
                $r->whereExists(function ($q) use ($f) {
                    $q->selectRaw('1')->from('stock_receive_details as li')
                        ->whereColumn('li.receiveId', 'r.id')
                        ->where('li.productId', $f['product_id']);
                });
            }
            $rRows = $r->selectRaw("'receive' as \"documentType\"")
                ->addSelect('r.id as documentId', 'r.invoiceNo as documentNo',
                    'r.invoiceDate as reportDate', 't.companyId',
                    'r.transferFrom as fromSectorId', 'r.receiveStore as toSectorId',
                    'fs.name as fromSectorName', 'ts.name as toSectorName',
                    'r.status as documentStatus', 'r.labourBill', 'r.labourId')
                ->orderByDesc('r.invoiceDate')->orderByDesc('r.id')->limit(3000)->get();
            $products = $this->labourProductNames('receive', $rRows->pluck('documentId')->all());
            foreach ($rRows as $row) {
                $row->labourName = $row->labourId ? ('Labour #' . $row->labourId) : '-'; // Frontend resolves SalesService labourName
                $row->productName = $products[$row->documentId] ?? '-';
                $row->transferLabourBill = null;
                $row->receiveLabourBill = $row->labourBill;
                $rows->push($row);
            }
        }
        $data = $rows->sortByDesc(fn ($row) => $row->reportDate . ':' . $row->documentId)->values();
        return response()->json(['data' => $data, 'totals' => [
            'transferLabourBill' => $data->where('documentType', 'transfer')->sum('labourBill'),
            'receiveLabourBill' => $data->where('documentType', 'receive')->sum('labourBill'),
            'grandTotal' => $data->sum('labourBill'),
        ]]);
    }

    private function labourOptions()
    {
        // Actual labour ID: transfer.loadBy / receive.labourId.
        // Labels are enriched in React from SalesService.getLabourInfoList().
        $transfer = DB::table('stock_transfers')
            ->whereNull('deleted_at')->where('labourGroupId', 1)
            ->whereNotNull('loadBy')->where('labourBill', '>', 0)
            ->distinct()->orderBy('loadBy')->pluck('loadBy')
            ->map(fn ($id) => ['value' => 'transfer:' . $id, 'label' => 'Labour #' . $id]);
        $receive = DB::table('stock_receives')
            ->whereNull('deleted_at')->where('unloadBy', 1)
            ->whereNotNull('labourId')->where('labourBill', '>', 0)
            ->distinct()->orderBy('labourId')->pluck('labourId')
            ->map(fn ($id) => ['value' => 'receive:' . $id, 'label' => 'Labour #' . $id]);
        return $transfer->concat($receive)->values();
    }

    public function options(Request $request)
    {
        // Constrained to reference/master data, not the first 1,000 report rows.
        return response()->json([
            'companies' => DB::table('companies')->select('id', 'nameEn as name')->orderBy('nameEn')->get(),
            'sectors' => DB::table('sectors')->select('id', 'name', 'companyId')->orderBy('name')->get(),
            'products' => DB::table('products')->select('id', 'productName as name')->orderBy('productName')->limit(10000)->get(),
            'users' => DB::table('users')->select('id', 'name')->orderBy('name')->get(),
            'transferStatuses' => DB::table('stock_transfers')->select('status')->distinct()->orderBy('status')->pluck('status'),
            'receiveStatuses' => DB::table('stock_receives')->select('status')->distinct()->orderBy('status')->pluck('status'),
            'labours' => $this->labourOptions(),
        ]);
    }
}
