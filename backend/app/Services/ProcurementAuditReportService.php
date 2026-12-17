<?php

namespace App\Services;

use App\Models\ProcurementAuditException;
use App\Models\ProcurementAuditGrnLine;
use App\Models\ProcurementAuditRequest;
use App\Models\ProcurementAuditTrace;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class ProcurementAuditReportService
{
    /** Whitelisted tabs. The frontend never sends raw column names. */
    public const TABS = [
        // Request-centric: stock transfer OR purchase route per request item
        'requests' => [
            'model'  => ProcurementAuditRequest::class,
            'order'  => [['requestDate', 'desc'], ['requestId', 'desc'], ['requestItemId', 'asc']],
            'date'   => 'requestDate',
            'status' => 'requestStatus',
        ],
        'trace' => [
            'model'  => ProcurementAuditTrace::class,
            'order'  => [['prDate', 'desc'], ['prId', 'desc'], ['prItemId', 'asc']],
            'date'   => 'prDate',
            'status' => 'prStatus',
        ],
        'price' => [
            'model'  => ProcurementAuditTrace::class,
            'order'  => [['prDate', 'desc'], ['prId', 'desc'], ['prItemId', 'asc']],
            'date'   => 'prDate',
            'status' => 'prStatus',
        ],
        'cycle_time' => [
            'model'  => ProcurementAuditTrace::class,
            'order'  => [['prDate', 'desc'], ['prId', 'desc'], ['prItemId', 'asc']],
            'date'   => 'prDate',
            'status' => 'prStatus',
        ],
        'receiving_qc' => [
            'model'  => ProcurementAuditGrnLine::class,
            'order'  => [['grnDate', 'desc'], ['grnId', 'desc'], ['grnItemId', 'asc']],
            'date'   => 'grnDate',
            'status' => 'grnStatus',
        ],
        'exceptions' => [
            'model'  => ProcurementAuditException::class,
            'order'  => [['prDate', 'desc'], ['prId', 'desc']],
            'date'   => 'prDate',
            'status' => null,
        ],
    ];

    // request param => array column on the sector views
    private const SECTOR_ARRAY_FILTERS = [
        'requestFromSectorId' => 'requestFromSectorIds',
        'requestToSectorId'   => 'requestToSectorIds',
        'deliverySectorId'    => 'deliverySectorIds',
        'grnSectorId'         => 'grnSectorIds',
    ];

    // request param => aggregated doc-number / name column (ILIKE)
    private const LIKE_BY_TAB = [
        'requests'     => ['requestNo' => 'requestNo', 'transferNo' => 'transferNos', 'prNo' => 'prNos', 'poNo' => 'poNos', 'grnNo' => 'grnNos', 'vendor' => 'poVendors'],
        'trace'        => ['prNo' => 'prNo', 'requestNo' => 'requestNos', 'poNo' => 'poNos', 'grnNo' => 'grnNos', 'vendor' => 'poVendors'],
        'price'        => ['prNo' => 'prNo', 'requestNo' => 'requestNos', 'poNo' => 'poNos', 'grnNo' => 'grnNos', 'vendor' => 'poVendors'],
        'cycle_time'   => ['prNo' => 'prNo', 'requestNo' => 'requestNos', 'poNo' => 'poNos', 'grnNo' => 'grnNos', 'vendor' => 'poVendors'],
        'receiving_qc' => ['prNo' => 'prNo', 'poNo' => 'poNo', 'grnNo' => 'grnNo', 'vendor' => 'vendorName'],
        'exceptions'   => ['prNo' => 'prNo', 'requestNo' => 'requestNos', 'poNo' => 'poNos', 'grnNo' => 'grnNos'],
    ];

    public function report(string $tab, array $f, ?array $sectorIds = null): array
    {
        $cfg   = self::TABS[$tab];
        $query = $this->query($tab, $f, $sectorIds);

        foreach ($cfg['order'] as [$col, $dir]) {
            $query->orderBy($col, $dir);
        }

        $perPage = min((int) ($f['per_page'] ?? 100), 5000); // 5000 for preview/print
        $page    = $query->paginate($perPage);

        return [
            'rows' => $page->items(),
            'meta' => [
                'total'     => $page->total(),
                'page'      => $page->currentPage(),
                'per_page'  => $page->perPage(),
                'last_page' => $page->lastPage(),
            ],
        ];
    }

    /** KPI totals for the current filters + exception counts by severity. */
    public function summary(array $f, ?array $sectorIds = null): array
    {
        $trace = $this->query('trace', $f, $sectorIds)
            ->selectRaw('COUNT(*) AS "lines"')
            ->selectRaw('COUNT(DISTINCT "prId") AS "prs"')
            ->selectRaw('COALESCE(SUM("poAmount"), 0) AS "poAmount"')
            ->selectRaw('COALESCE(SUM("grnAmount"), 0) AS "grnAmount"')
            ->selectRaw('COUNT(*) FILTER (WHERE "poCount" = 0) AS "notOrdered"')
            ->selectRaw('COUNT(*) FILTER (WHERE "poCount" > 0 AND "grnCount" = 0) AS "notReceived"')
            ->first();

        $exceptionQuery = $this->query('exceptions', $f, $sectorIds);
        $bySeverity = (clone $exceptionQuery)
            ->select('severity', DB::raw('COUNT(*) AS cnt'))
            ->groupBy('severity')->pluck('cnt', 'severity');
        $byCode = (clone $exceptionQuery)
            ->select('exceptionCode', 'severity', DB::raw('COUNT(*) AS cnt'))
            ->groupBy('exceptionCode', 'severity')->orderByDesc('cnt')->get();

        return [
            'totals'     => $trace,
            'exceptions' => [
                'high'   => (int) ($bySeverity['high'] ?? 0),
                'medium' => (int) ($bySeverity['medium'] ?? 0),
                'low'    => (int) ($bySeverity['low'] ?? 0),
                'byCode' => $byCode,
            ],
        ];
    }

    private function overlapsSectors($q, string $column, array $ids, string $boolean = 'and'): void
    {
        $literal = '{' . implode(',', array_map('intval', $ids)) . '}';
        $q->whereRaw('"' . $column . '" && ?::bigint[]', [$literal], $boolean);
    }

    private function query(string $tab, array $f, ?array $sectorIds): Builder
    {
        $cfg      = self::TABS[$tab];
        $model    = $cfg['model'];
        $isGrnTab = $tab === 'receiving_qc';
        // Tabs that only carry request from/to sector arrays (no delivery / GRN arrays)
        $limitedSectorArrays = in_array($tab, ['receiving_qc', 'requests'], true);

        /** @var Builder $q */
        $q = $model::query();

        // Access scope: the user's sectors may be requester, requestee, delivery or GRN sector
        if ($sectorIds !== null) {
            if ($isGrnTab) {
                $q->where(function ($w) use ($sectorIds) {
                    $w->whereIn('sectorId', $sectorIds);
                    $this->overlapsSectors($w, 'requestFromSectorIds', $sectorIds, 'or');
                    $this->overlapsSectors($w, 'requestToSectorIds', $sectorIds, 'or');
                });
            } else {
                $this->overlapsSectors($q, 'involvedSectorIds', $sectorIds);
            }
        }

        // "Sector": any stage on PR-item tabs, the GRN sector on the Receiving tab
        if (!empty($f['sectorId'])) {
            $isGrnTab
                ? $q->where('sectorId', $f['sectorId'])
                : $this->overlapsSectors($q, 'involvedSectorIds', [$f['sectorId']]);
        }

        // Specific stage filters
        foreach (self::SECTOR_ARRAY_FILTERS as $param => $col) {
            if (empty($f[$param])) {
                continue;
            }
            if ($limitedSectorArrays && !in_array($col, ['requestFromSectorIds', 'requestToSectorIds'], true)) {
                continue; // delivery / GRN sector arrays only exist on PR-item views
            }
            $this->overlapsSectors($q, $col, [$f[$param]]);
        }

        // Exact filters
        $exactCols = ['companyId', 'prId', 'categoryId'];
        if ($tab === 'exceptions') {
            array_push($exactCols, 'severity', 'exceptionCode');
        }
        if ($tab === 'requests') {
            $exactCols = ['companyId', 'categoryId', 'fulfilmentRoute'];
        }
        foreach ($exactCols as $col) {
            if (!empty($f[$col])) {
                $q->where($col, $f[$col]);
            }
        }

        // Text filters (ILIKE on aggregated doc-number columns)
        foreach (self::LIKE_BY_TAB[$tab] as $param => $col) {
            if (!empty($f[$param])) {
                $q->where($col, 'ILIKE', '%' . trim($f[$param]) . '%');
            }
        }

        // Products: comma list of ids (frontend), or a single id / name search
        if (!empty($f['productIds'])) {
            $ids = array_filter(array_map('intval', explode(',', $f['productIds'])));
            $q->whereIn('productId', $ids);
        } elseif (!empty($f['product'])) {
            $val = trim($f['product']);
            ctype_digit($val)
                ? $q->where('productId', (int) $val)
                : $q->where('productName', 'ILIKE', "%{$val}%");
        }

        if (!empty($f['status']) && $cfg['status']) {
            $q->where($cfg['status'], $f['status']);
        }
        if (!empty($f['dateFrom'])) {
            $q->whereDate($cfg['date'], '>=', $f['dateFrom']);
        }
        if (!empty($f['dateTo'])) {
            $q->whereDate($cfg['date'], '<=', $f['dateTo']);
        }

        // "Only lines with exceptions" on PR-item tabs
        if (!empty($f['exceptionOnly']) && in_array($tab, ['trace', 'price', 'cycle_time'], true)) {
            $q->whereIn('prItemId', ProcurementAuditException::query()->select('prItemId'));
        }

        return $q;
    }

    /** Full document trail for one PR (drill-down). */
    public function trail(int $prId): ?array
    {
        $vendorName = DB::raw('COALESCE(v.display_name, v.legal_name, v.vendor_code) AS "vendorName"');

        $pr = DB::table('purchase_requisitions as pr')
            ->leftJoin('sectors as s', 's.id', '=', 'pr.sectorId')
            ->leftJoin('departments as d', 'd.id', '=', 'pr.departmentId')
            ->leftJoin('users as cu', 'cu.id', '=', 'pr.createdBy')
            ->leftJoin('users as au', 'au.id', '=', 'pr.approvedBy')
            ->where('pr.id', $prId)->whereNull('pr.deleted_at')
            ->select('pr.*', 's.name as sectorName', 'd.name as departmentName',
                     'cu.name as createdByName', 'au.name as approvedByName')
            ->first();
        if (!$pr) {
            return null;
        }

        $prItems = DB::table('purchase_requisition_items as pri')
            ->leftJoin('products_view as p', 'p.id', '=', 'pri.productId')
            ->where('pri.prId', $prId)
            ->select('pri.*', 'p.productName')->get();
        $prItemIds   = $prItems->pluck('id')->all();
        $reqItemRefs = $prItems->pluck('requestItemId')->filter()->all();

        // Requests (via either link direction), with from / to sector names
        $requestItems = DB::table('product_request_items as pqi')
            ->leftJoin('products_view as p', 'p.id', '=', 'pqi.productId')
            ->where(function ($q) use ($prItemIds, $reqItemRefs) {
                $q->whereIn('pqi.prItemId', $prItemIds);
                if ($reqItemRefs) {
                    $q->orWhereIn('pqi.id', $reqItemRefs);
                }
            })
            ->select('pqi.*', 'p.productName')->get();
        $requests = DB::table('product_requests as r')
            ->leftJoin('users as su', 'su.id', '=', 'r.submittedBy')
            ->leftJoin('users as au', 'au.id', '=', 'r.approvedBy')
            ->leftJoin('sectors as fs', 'fs.id', '=', 'r.sectorId')
            ->leftJoin('sectors as ts', 'ts.id', '=', 'r.toSectorId')
            ->whereIn('r.id', $requestItems->pluck('requestId')->unique()->all())
            ->whereNull('r.deleted_at')
            ->select('r.*', 'su.name as submittedByName', 'au.name as approvedByName',
                     'fs.name as fromSectorName', 'ts.name as toSectorName')->get();

        // Stock transfers raised against these request items (the other fulfilment route)
        $transferItems = DB::table('stock_transfer_items')
            ->whereIn('requestItemId', $requestItems->pluck('id')->all())->get();
        $transfers = DB::table('stock_transfers as st')
            ->leftJoin('sectors as fs', 'fs.id', '=', 'st.fromSectorId')
            ->leftJoin('sectors as ts', 'ts.id', '=', 'st.toSectorId')
            ->leftJoin('users as du', 'du.id', '=', 'st.dispatchedBy')
            ->leftJoin('users as ru', 'ru.id', '=', 'st.receivedBy')
            ->whereIn('st.id', $transferItems->pluck('transferId')->unique()->all())
            ->whereNull('st.deleted_at')
            ->select('st.*', 'fs.name as fromSectorName', 'ts.name as toSectorName',
                     'du.name as dispatchedByName', 'ru.name as receivedByName')->get();

        $approvals = DB::table('pr_approvals as a')
            ->leftJoin('users as u1', 'u1.id', '=', 'a.assignedToUserId')
            ->leftJoin('users as u2', 'u2.id', '=', 'a.actedByUserId')
            ->where('a.prId', $prId)->orderBy('a.stepOrder')
            ->select('a.*', 'u1.name as assignedToName', 'u2.name as actedByName')->get();

        // RFQs
        $rfqIds = DB::table('rfq_items')->whereIn('prItemId', $prItemIds)->pluck('rfqId')
            ->merge(DB::table('rfqs')->where('prId', $prId)->whereNull('deleted_at')->pluck('id'))
            ->unique()->values()->all();
        $rfqs = DB::table('rfqs')->whereIn('id', $rfqIds)->whereNull('deleted_at')->get();
        $rfqVendors = DB::table('rfq_vendors as rv')
            ->leftJoin('vendors as v', 'v.id', '=', 'rv.vendorId')
            ->whereIn('rv.rfqId', $rfqIds)
            ->select('rv.id', 'rv.rfqId', 'rv.vendorId', 'rv.status', 'rv.invitedAt', 'rv.sentAt',
                     'rv.viewedAt', 'rv.respondedAt', 'rv.declineReason', $vendorName)->get();

        // Quotations (RFQ-based or manual by PR)
        $quotations = DB::table('vendor_quotations as vq')
            ->leftJoin('vendors as v', 'v.id', '=', 'vq.vendorId')
            ->whereNull('vq.deleted_at')
            ->where(function ($q) use ($prId, $rfqIds) {
                $q->where('vq.prId', $prId);
                if ($rfqIds) {
                    $q->orWhereIn('vq.rfqId', $rfqIds);
                }
            })
            ->select('vq.*', $vendorName)->get();
        $quotationIds   = $quotations->pluck('id')->all();
        $quotationItems = DB::table('vendor_quotation_items')->whereIn('quotationId', $quotationIds)->get();
        $quotationApprovals = DB::table('vendor_quotation_approvals as qa')
            ->leftJoin('users as u2', 'u2.id', '=', 'qa.actedByUserId')
            ->whereIn('qa.quotationId', $quotationIds)->orderBy('qa.stepOrder')
            ->select('qa.*', 'u2.name as actedByName')->get();

        // Purchase orders (+ delivery schedules with sector names)
        $poIds = DB::table('purchase_order_items')->whereIn('prItemId', $prItemIds)->pluck('poId')
            ->merge(DB::table('purchase_orders')->where('prId', $prId)->pluck('id'))
            ->unique()->values()->all();
        $pos = DB::table('purchase_orders as po')
            ->leftJoin('vendors as v', 'v.id', '=', 'po.vendorId')
            ->leftJoin('users as cu', 'cu.id', '=', 'po.createdBy')
            ->leftJoin('users as au', 'au.id', '=', 'po.approvedBy')
            ->leftJoin('sectors as ps', 'ps.id', '=', 'po.sectorId')
            ->whereIn('po.id', $poIds)->whereNull('po.deleted_at')
            ->select('po.*', $vendorName, 'cu.name as createdByName', 'au.name as approvedByName',
                     'ps.name as sectorName')->get();
        $poItems = DB::table('purchase_order_items as poi')
            ->leftJoin('products_view as p', 'p.id', '=', 'poi.productId')
            ->whereIn('poi.poId', $poIds)->select('poi.*', 'p.productName')->get();
        $deliverySchedules = DB::table('po_delivery_schedules as ds')
            ->leftJoin('sectors as s', 's.id', '=', 'ds.sectorId')
            ->whereIn('ds.poId', $poIds)
            ->select('ds.*', 's.name as sectorName')->get();

        // GRN, QC, failed items, three-way match
        $grns = DB::table('goods_receive_notes as g')
            ->leftJoin('users as ru', 'ru.id', '=', 'g.receivedBy')
            ->leftJoin('sectors as s', 's.id', '=', 'g.sectorId')
            ->whereIn('g.poId', $poIds)->whereNull('g.deleted_at')
            ->select('g.*', 'ru.name as receivedByName', 's.name as sectorName')->get();
        $grnItems = DB::table('grn_items')->whereIn('grnId', $grns->pluck('id')->all())->get();

        $qcs = DB::table('qc_inspections as qi')
            ->leftJoin('users as u', 'u.id', '=', 'qi.inspectedBy')
            ->whereNull('qi.deleted_at')
            ->where(function ($q) use ($poIds, $grns) {
                $q->whereIn('qi.poId', $poIds)->orWhereIn('qi.grnId', $grns->pluck('id')->all());
            })
            ->select('qi.*', 'u.name as inspectedByName')->get();
        $failed = DB::table('qc_failed_items')
            ->whereIn('qcInspectionId', $qcs->pluck('id')->all())->get();
        $threeWay = DB::table('three_way_matches as t')
            ->leftJoin('supplier_invoices as si', 'si.id', '=', 't.invoiceId')
            ->whereIn('t.poId', $poIds)
            ->select('t.*', 'si.invoiceNo')->get();

        $exceptions = ProcurementAuditException::query()->where('prId', $prId)->get();

        return [
            'pr' => $pr, 'prItems' => $prItems, 'prApprovals' => $approvals,
            'requests' => $requests, 'requestItems' => $requestItems,
            'stockTransfers' => $transfers, 'stockTransferItems' => $transferItems,
            'rfqs' => $rfqs, 'rfqVendors' => $rfqVendors,
            'quotations' => $quotations, 'quotationItems' => $quotationItems,
            'quotationApprovals' => $quotationApprovals,
            'purchaseOrders' => $pos, 'poItems' => $poItems, 'deliverySchedules' => $deliverySchedules,
            'grns' => $grns, 'grnItems' => $grnItems,
            'qcInspections' => $qcs, 'qcFailedItems' => $failed,
            'threeWayMatches' => $threeWay,
            'exceptions' => $exceptions,
            'timeline' => $this->timeline($pr, $requests, $rfqs, $quotations, $pos, $grns, $qcs, $transfers),
        ];
    }

    private function timeline($pr, $requests, $rfqs, $quotations, $pos, $grns, $qcs, $transfers = []): array
    {
        $ev  = [];
        $add = function (string $stage, ?string $doc, string $event, $at, $by = null) use (&$ev) {
            if ($at) {
                $ev[] = ['stage' => $stage, 'docNo' => $doc, 'event' => $event, 'at' => (string) $at, 'by' => $by];
            }
        };

        foreach ($requests as $r) {
            $add('Request', $r->requestNo, "Created ({$r->fromSectorName} to {$r->toSectorName})", $r->created_at);
            $add('Request', $r->requestNo, 'Submitted', $r->submittedAt, $r->submittedByName);
            $add('Request', $r->requestNo, 'Approved', $r->approvedAt, $r->approvedByName);
            $add('Request', $r->requestNo, 'Rejected', $r->rejectedAt);
        }
        foreach ($transfers as $t) {
            $add('Transfer', $t->transferNo, "Created ({$t->fromSectorName} to {$t->toSectorName})", $t->created_at);
            $add('Transfer', $t->transferNo, 'Dispatched', $t->dispatchedAt, $t->dispatchedByName);
            $add('Transfer', $t->transferNo, 'Received', $t->receivedAt, $t->receivedByName);
        }
        $add('PR', $pr->prNo, 'Created', $pr->created_at, $pr->createdByName);
        $add('PR', $pr->prNo, 'Submitted', $pr->submittedAt);
        $add('PR', $pr->prNo, 'Approved', $pr->approvedAt, $pr->approvedByName);
        foreach ($rfqs as $r) {
            $add('RFQ', $r->rfqNo, 'Issued', $r->issueDate);
            $add('RFQ', $r->rfqNo, 'Sent to vendors', $r->sentAt);
        }
        foreach ($quotations as $q) {
            $add('Quotation', $q->quotationNo, 'Received (' . $q->vendorName . ')', $q->quotationDate);
            $add('Quotation', $q->quotationNo, 'Selected', $q->selectedAt);
        }
        foreach ($pos as $p) {
            $add('PO', $p->poNo, 'Created', $p->created_at, $p->createdByName);
            $add('PO', $p->poNo, 'Submitted', $p->submittedAt);
            $add('PO', $p->poNo, 'Approved', $p->approvedAt, $p->approvedByName);
            $add('PO', $p->poNo, 'Sent to vendor', $p->sentAt);
            $add('PO', $p->poNo, 'Actual delivery', $p->actualDeliveryDate);
        }
        foreach ($grns as $g) {
            $add('GRN', $g->grnNo, "Received at {$g->sectorName}", $g->grnDate, $g->receivedByName);
            $add('GRN', $g->grnNo, 'Stock posted', $g->stockPostedAt);
        }
        foreach ($qcs as $qc) {
            $add('QC', $qc->inspectionNo, 'Inspected (' . $qc->result . ')', $qc->inspectedAt, $qc->inspectedByName);
        }

        usort($ev, fn ($a, $b) => strtotime($a['at']) <=> strtotime($b['at']));
        return $ev;
    }
}
