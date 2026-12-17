<?php

namespace App\Services;

use App\Models\MaterialIssue;
use Illuminate\Support\Facades\DB;

class UsedStockDetailsService
{
    /**
     * Return paginated, filtered used-stock summary rows.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function getSummary(array $filters): array
    {
        $companyId = $filters['companyId'] ?? null;
        $effectiveSectorIds = $filters['effectiveSectorIds'] ?? null;

        if ($effectiveSectorIds === []) {
            return $this->emptyResult($filters);
        }

        $combined = $this->buildCombinedQuery($companyId, $effectiveSectorIds);

        $perPage = max(1, (int) ($filters['perPage'] ?? 25));
        $page = max(1, (int) ($filters['page'] ?? 1));

        $filtered = $this->applyFilters(
            DB::query()->fromSub($combined, 'used_stock'),
            $filters
        );

        $total = (int) (clone $filtered)->count();

        $summary = $this->buildSummary(
            DB::query()->fromSub($combined, 'used_stock'),
            $filters
        );

        $rows = (clone $filtered)
            ->orderBy('productName')
            ->orderBy('sectorName')
            ->orderBy('issueType')
            ->orderBy('holderName')
            ->orderBy('batchNo')
            ->orderBy('lotNo')
            ->forPage($page, $perPage)
            ->get();

        return [
            'data' => $rows,
            'summary' => $summary,
            'meta' => [
                'current_page' => $page,
                'last_page' => (int) max(ceil($total / $perPage), 1),
                'per_page' => $perPage,
                'total' => $total,
            ],
        ];
    }

    /**
     * Return underlying detail lines for a single summary key.
     *
     * @param  array<string, mixed>  $parts
     * @param  array<string, mixed>  $filters
     * @return array<int, array<string, mixed>>
     */
    public function getDetailLines(array $parts, array $filters): array
    {
        $companyId = $filters['companyId'] ?? null;
        $effectiveSectorIds = $filters['effectiveSectorIds'] ?? null;

        if ($effectiveSectorIds === []) {
            return [];
        }

        $issueType = $parts['issueType'] ?? '';

        if ($issueType === 'sector') {
            // Sector-held used stock is a `custodyType='sector'` assignment in
            // the new model — the custody detail path resolves it. The stocks
            // fallback only serves uncovered in_custody leftovers (which the
            // summary's sector safety-net leg surfaces).
            $custodyLines = $this->getCustodyDetailLines($parts, $companyId, $effectiveSectorIds);

            return !empty($custodyLines)
                ? $custodyLines
                : $this->getSectorDetailLines($parts, $companyId, $effectiveSectorIds);
        }

        return $this->getCustodyDetailLines($parts, $companyId, $effectiveSectorIds);
    }

    /**
     * Build the unioned sector + custody source query.
     */
    private function buildCombinedQuery(?int $companyId, ?array $effectiveSectorIds)
    {
        $issueCountsSub = DB::table('material_issue_items as mii')
            ->join('material_issues as mi', 'mi.id', '=', 'mii.issueId')
            ->whereIn('mi.status', ['issued', 'partially_issued'])
            ->whereNotNull('mii.usedStockId')
            ->select('mii.usedStockId as used_stock_id')
            ->selectRaw('COUNT(DISTINCT mi.id) as issue_count')
            ->selectRaw('MAX(mi."issuedAt") as last_issued_at')
            ->groupBy('mii.usedStockId');

        $sectorQuery = DB::table('stocks as s')
            ->leftJoin('products as p', 'p.id', '=', 's.productId')
            ->leftJoin('sub_categories as sub', 'sub.id', '=', 'p.subCategoryId')
            ->leftJoin('categories as cat', 'cat.id', '=', 'sub.categoryId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 's.sectorId')
            ->leftJoinSub($issueCountsSub, 'ic', function ($join) {
                $join->on('ic.used_stock_id', '=', 's.id');
            })
            ->whereNull('s.deleted_at')
            ->where('s.stockCondition', 'used')
            // Two-condition model: used stock lives in the in_custody pool and
            // is normally covered by a stock_custody_assignments row (which the
            // custody leg below already reports). This stocks leg is a safety
            // net for in_custody rows with NO active covering assignment —
            // surfaced under the legacy 'sector' issue type.
            ->where('s.stockPool', 'in_custody')
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))
                    ->from('stock_custody_assignments as ca')
                    ->whereColumn('ca.stockId', 's.id')
                    ->whereIn('ca.status', ['active', 'partially_returned'])
                    ->whereNull('ca.deleted_at')
                    ->whereRaw('ca."assignedQty" - COALESCE(ca."returnedQty", 0) > 0');
            })
            ->where('s.quantity', '>', 0)
            ->when($companyId !== null, fn ($q) => $q->where('s.companyId', $companyId))
            ->tap(fn ($q) => $this->applySectorIds($q, $effectiveSectorIds, 's.sectorId'))
            ->selectRaw("'sector' as \"issueType\"")
            ->selectRaw('NULL::bigint as "holderId"')
            ->selectRaw('s."productId" as "productId"')
            ->selectRaw('cat.id as "categoryId"')
            ->selectRaw('cat.name as "categoryName"')
            ->selectRaw('sub.id as "subcategoryId"')
            ->selectRaw('sub."subCategoryName" as "subcategoryName"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as "sku"')
            ->selectRaw('s."sectorId" as "sectorId"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "holderName"')
            ->selectRaw('s."batchNo" as "batchNo"')
            ->selectRaw('s."lotNo" as "lotNo"')
            ->selectRaw('u.name as uom')
            ->selectRaw('SUM(s.quantity) as "qty"')
            ->selectRaw('SUM(s."availableQty") as "availableQty"')
            ->selectRaw('0::numeric as "assignedQty"')
            ->selectRaw('0::numeric as "returnedQty"')
            ->selectRaw('ROUND(SUM(s."totalValue")::numeric, 2) as "totalValue"')
            ->selectRaw('COALESCE(SUM(ic.issue_count), 0)::bigint as "issueCount"')
            ->selectRaw('MAX(COALESCE(ic.last_issued_at, s."lastMovementAt")) as "lastIssueAt"')
            ->selectRaw('MIN(s.id) as "stockId"')
            ->selectRaw('NULL::varchar(30) as "rawStatus"')
            ->groupBy(
                's.productId',
                'p.productName',
                'p.productId',
                'p.id',
                'cat.id',
                'cat.name',
                'sub.id',
                'sub.subCategoryName',
                'u.name',
                's.sectorId',
                'sec.name',
                'sec.salesPointName',
                's.batchNo',
                's.lotNo'
            );

        $custodyQuery = DB::table('stock_custody_assignments as c')
            ->leftJoin('stocks as s', 's.id', '=', 'c.stockId')
            ->leftJoin('products as p', 'p.id', '=', 'c.productId')
            ->leftJoin('sub_categories as sub', 'sub.id', '=', 'p.subCategoryId')
            ->leftJoin('categories as cat', 'cat.id', '=', 'sub.categoryId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'c.sectorId')
            ->leftJoin('employees as emp', function ($join) {
                $join->on('emp.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'employee');
            })
            ->leftJoin('vehicles as v', function ($join) {
                $join->on('v.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'vehicle');
            })
            ->leftJoin('departments as dep', function ($join) {
                $join->on('dep.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'department');
            })
            ->leftJoin('projects as proj', function ($join) {
                $join->on('proj.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'project');
            })
            ->leftJoin('flock_info as f', function ($join) {
                $join->on('f.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'flock');
            })
            ->leftJoin('sectors as sh', function ($join) {
                $join->on('sh.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'sector');
            })
            ->whereNull('c.deleted_at')
            ->whereIn('c.status', ['active', 'partially_returned'])
            ->where('c.stockCondition', 'used')
            ->whereRaw('c."assignedQty" - c."returnedQty" > 0')
            ->when($companyId !== null, fn ($q) => $q->where('c.companyId', $companyId))
            ->tap(fn ($q) => $this->applySectorIds($q, $effectiveSectorIds, 'c.sectorId'))
            ->selectRaw("CASE WHEN c.\"custodyType\" = 'user' THEN 'employee' ELSE c.\"custodyType\" END as \"issueType\"")
            ->selectRaw('c."custodyHolderId" as "holderId"')
            ->selectRaw('c."productId" as "productId"')
            ->selectRaw('cat.id as "categoryId"')
            ->selectRaw('cat.name as "categoryName"')
            ->selectRaw('sub.id as "subcategoryId"')
            ->selectRaw('sub."subCategoryName" as "subcategoryName"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(p."productId", CAST(p.id AS text)) as "sku"')
            ->selectRaw('c."sectorId" as "sectorId"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw("MAX(COALESCE(NULLIF(CONCAT_WS(' ', emp.first_name, emp.last_name), ''), v.\"vehicleNo\", dep.name, proj.\"projectName\", f.\"flockName\", sh.name)) as \"holderName\"")
            ->selectRaw('c."batchNo" as "batchNo"')
            ->selectRaw('c."lotNo" as "lotNo"')
            ->selectRaw('MAX(u.name) as uom')
            ->selectRaw('SUM(c."assignedQty" - c."returnedQty") as "qty"')
            ->selectRaw('0::numeric as "availableQty"')
            ->selectRaw('SUM(c."assignedQty") as "assignedQty"')
            ->selectRaw('SUM(c."returnedQty") as "returnedQty"')
            ->selectRaw('ROUND(SUM((c."assignedQty" - c."returnedQty") * c."unitCost")::numeric, 2) as "totalValue"')
            ->selectRaw('COUNT(DISTINCT COALESCE(c."sourceDocumentId", c.id))::bigint as "issueCount"')
            ->selectRaw('MAX(c."assignedAt") as "lastIssueAt"')
            ->selectRaw('MIN(c."stockId") as "stockId"')
            ->selectRaw('MAX(c.status) as "rawStatus"')
            ->groupBy(
                'c.productId',
                'p.productName',
                'p.productId',
                'p.id',
                'cat.id',
                'cat.name',
                'sub.id',
                'sub.subCategoryName',
                'c.sectorId',
                'sec.name',
                'sec.salesPointName',
                'c.custodyHolderId',
                'c.batchNo',
                'c.lotNo'
            )
            ->groupBy(
                DB::raw("CASE WHEN c.\"custodyType\" = 'user' THEN 'employee' ELSE c.\"custodyType\" END")
            );

        return $sectorQuery->unionAll($custodyQuery);
    }

    /**
     * Apply sector scoping to a query builder.
     */
    private function applySectorIds($query, ?array $sectorIds, string $column): void
    {
        if ($sectorIds === null) {
            return;
        }

        if (count($sectorIds) === 0) {
            $query->whereRaw('1 = 0');

            return;
        }

        if (count($sectorIds) === 1) {
            $query->where($column, $sectorIds[0]);

            return;
        }

        $query->whereIn($column, $sectorIds);
    }

    /**
     * Apply query-string filters on top of the combined union subquery.
     */
    private function applyFilters($query, array $filters): mixed
    {
        if (! empty($filters['issueTypes'])) {
            $query->whereIn('issueType', $filters['issueTypes']);
        }

        if (! empty($filters['productId'])) {
            $query->where('productId', $filters['productId']);
        }

        if (! empty($filters['categoryId'])) {
            $query->where('categoryId', $filters['categoryId']);
        }

        if (! empty($filters['subcategoryId'])) {
            $query->where('subcategoryId', $filters['subcategoryId']);
        }

        if (! empty($filters['batchNo'])) {
            $query->where('batchNo', $filters['batchNo']);
        }

        if (! empty($filters['lotNo'])) {
            $query->where('lotNo', $filters['lotNo']);
        }

        $this->applyHolderFilter($query, $filters, 'employeeId', 'employee');
        $this->applyHolderFilter($query, $filters, 'vehicleId', 'vehicle');
        $this->applyHolderFilter($query, $filters, 'departmentId', 'department');
        $this->applyHolderFilter($query, $filters, 'projectId', 'project');
        $this->applyHolderFilter($query, $filters, 'flockId', 'flock');

        if (! empty($filters['startDate'])) {
            $query->whereDate('lastIssueAt', '>=', $filters['startDate']);
        }

        if (! empty($filters['endDate'])) {
            $query->whereDate('lastIssueAt', '<=', $filters['endDate']);
        }

        if (! empty($filters['search'])) {
            $term = '%'.trim((string) $filters['search']).'%';
            $query->where(function ($q) use ($term) {
                $q->where('productName', 'ilike', $term)
                    ->orWhere('sku', 'ilike', $term)
                    ->orWhere('categoryName', 'ilike', $term)
                    ->orWhere('subcategoryName', 'ilike', $term)
                    ->orWhere('sectorName', 'ilike', $term)
                    ->orWhere('holderName', 'ilike', $term)
                    ->orWhere('batchNo', 'ilike', $term)
                    ->orWhere('lotNo', 'ilike', $term);
            });
        }

        return $query;
    }

    private function applyHolderFilter($query, array $filters, string $key, string $issueType): void
    {
        if (empty($filters[$key])) {
            return;
        }

        $query->where('issueType', $issueType)
            ->where('holderId', $filters[$key]);
    }

    /**
     * Build the summary block from the filtered combined query.
     */
    private function buildSummary($query, array $filters): array
    {
        $row = $this->applyFilters($query, $filters)
            ->selectRaw('COALESCE(SUM(qty), 0) as "totalQty"')
            ->selectRaw('COALESCE(SUM("totalValue"), 0) as "totalValue"')
            ->selectRaw('COUNT(DISTINCT "productId") as "productCount"')
            ->selectRaw('COUNT(DISTINCT "issueType" || \':\' || COALESCE("holderId"::text, \'\') || \':\' || "sectorId"::text) as "holderCount"')
            ->selectRaw('COALESCE(SUM("issueCount"), 0) as "issueCount"')
            ->first();

        return [
            'totalQty' => (float) ($row->totalQty ?? 0),
            'totalValue' => (float) ($row->totalValue ?? 0),
            'productCount' => (int) ($row->productCount ?? 0),
            'holderCount' => (int) ($row->holderCount ?? 0),
            'issueCount' => (int) ($row->issueCount ?? 0),
        ];
    }

    /**
     * Return material-issue item lines backing a sector used-stock row.
     */
    private function getSectorDetailLines(array $parts, ?int $companyId, ?array $effectiveSectorIds): array
    {
        $productId = (int) $parts['productId'];
        $sectorId = (int) $parts['sectorId'];
        $batchNo = $this->nullableString($parts['batchNo'] ?? null);
        $lotNo = $this->nullableString($parts['lotNo'] ?? null);

        $stocksQuery = DB::table('stocks')
            ->where('productId', $productId)
            ->where('sectorId', $sectorId)
            ->where('stockCondition', 'used')
            // Uncovered in_custody leftovers only — assignment-backed custody
            // is served by getCustodyDetailLines().
            ->where('stockPool', 'in_custody')
            ->whereNotExists(function ($q) {
                $q->select(DB::raw(1))
                    ->from('stock_custody_assignments as ca')
                    ->whereColumn('ca.stockId', 'stocks.id')
                    ->whereIn('ca.status', ['active', 'partially_returned'])
                    ->whereNull('ca.deleted_at')
                    ->whereRaw('ca."assignedQty" - COALESCE(ca."returnedQty", 0) > 0');
            })
            ->where('quantity', '>', 0)
            ->whereNull('deleted_at')
            ->when($companyId !== null, fn ($q) => $q->where('companyId', $companyId))
            ->tap(fn ($q) => $this->applySectorIds($q, $effectiveSectorIds, 'sectorId'));

        $this->matchBatchLot($stocksQuery, $batchNo, $lotNo, '');

        $stockIds = $stocksQuery->pluck('id');

        if ($stockIds->isEmpty()) {
            return [];
        }

        $rows = DB::table('material_issue_items as mii')
            ->join('material_issues as mi', 'mi.id', '=', 'mii.issueId')
            ->leftJoin('products as p', 'p.id', '=', 'mii.productId')
            ->leftJoin('stocks as s', 's.id', '=', 'mii.usedStockId')
            ->leftJoin('units as u', 'u.id', '=', 'mii.uomId')
            ->leftJoin('employees as emp', 'emp.id', '=', 'mi.employeeId')
            ->leftJoin('vehicles as v', 'v.id', '=', 'mi.vehicleId')
            ->leftJoin('departments as dep', 'dep.id', '=', 'mi.departmentId')
            ->leftJoin('projects as proj', 'proj.id', '=', 'mi.projectId')
            ->leftJoin('flock_info as f', 'f.id', '=', 'mi.flockId')
            ->whereIn('mii.usedStockId', $stockIds)
            ->whereIn('mi.status', ['issued', 'partially_issued'])
            ->where('mii.issuedQty', '>', 0)
            ->when($companyId !== null, fn ($q) => $q->where('mi.companyId', $companyId))
            ->select('mii.id as lineId')
            ->selectRaw('mii."issueId" as "issueId"')
            ->selectRaw('mi."issueNo" as "issueNo"')
            ->selectRaw('mi."issuedAt" as "issuedAt"')
            ->selectRaw('mi.status as "issueStatus"')
            ->selectRaw('mii."productId" as "productId"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('COALESCE(u.name, \'\') as uom')
            ->selectRaw('mii."usedStockId" as "usedStockId"')
            ->selectRaw('COALESCE(mii."batchNo", s."batchNo") as "batchNo"')
            ->selectRaw('COALESCE(mii."lotNo", s."lotNo") as "lotNo"')
            ->selectRaw('mii."issuedQty" as "issuedQty"')
            ->selectRaw('mii."returnedQty" as "returnedQty"')
            ->selectRaw('mii."reversedQty" as "reversedQty"')
            ->selectRaw('COALESCE(mii."unitCost", s."unitCost") as "unitCost"')
            ->selectRaw('mii."totalCost" as "totalCost"')
            ->selectRaw('mi."employeeId" as "employeeId"')
            ->selectRaw('mi."vehicleId" as "vehicleId"')
            ->selectRaw('mi."departmentId" as "departmentId"')
            ->selectRaw('mi."projectId" as "projectId"')
            ->selectRaw('mi."flockId" as "flockId"')
            ->selectRaw("CONCAT_WS(' ', emp.first_name, emp.last_name) as \"employeeName\"")
            ->selectRaw('v."vehicleNo" as "vehicleNo"')
            ->selectRaw('dep.name as "departmentName"')
            ->selectRaw('proj."projectName" as "projectName"')
            ->selectRaw('f."flockName" as "flockName"')
            ->orderByDesc('mi.issuedAt')
            ->get();

        return $rows->map(fn (object $row): array => [
            'lineType' => 'material_issue',
            'id' => (int) $row->lineId,
            'issueId' => (int) $row->issueId,
            'issueNo' => $row->issueNo,
            'issuedAt' => $this->formatDate($row->issuedAt),
            'issueStatus' => $row->issueStatus,
            'productId' => (int) $row->productId,
            'productName' => $row->productName,
            'uom' => (string) ($row->uom ?? ''),
            'usedStockId' => $row->usedStockId ? (int) $row->usedStockId : null,
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'issuedQty' => (float) $row->issuedQty,
            'returnedQty' => (float) $row->returnedQty,
            'reversedQty' => (float) $row->reversedQty,
            'unitCost' => (float) ($row->unitCost ?? 0),
            'totalCost' => (float) ($row->totalCost ?? 0),
            'employeeId' => $row->employeeId ? (int) $row->employeeId : null,
            'employeeName' => $row->employeeName,
            'vehicleId' => $row->vehicleId ? (int) $row->vehicleId : null,
            'vehicleNo' => $row->vehicleNo,
            'departmentId' => $row->departmentId ? (int) $row->departmentId : null,
            'departmentName' => $row->departmentName,
            'projectId' => $row->projectId ? (int) $row->projectId : null,
            'projectName' => $row->projectName,
            'flockId' => $row->flockId ? (int) $row->flockId : null,
            'flockName' => $row->flockName,
        ])->all();
    }

    /**
     * Return custody assignment lines backing a non-sector used-stock summary row.
     */
    private function getCustodyDetailLines(array $parts, ?int $companyId, ?array $effectiveSectorIds): array
    {
        $productId = (int) $parts['productId'];
        $sectorId = (int) $parts['sectorId'];
        $issueType = $parts['issueType'] ?? '';
        $holderId = $parts['holderId'] ?? null;
        $batchNo = $this->nullableString($parts['batchNo'] ?? null);
        $lotNo = $this->nullableString($parts['lotNo'] ?? null);

        $query = DB::table('stock_custody_assignments as c')
            ->leftJoin('products as p', 'p.id', '=', 'c.productId')
            ->leftJoin('sectors as sec', 'sec.id', '=', 'c.sectorId')
            ->leftJoin('units as u', 'u.id', '=', 'p.unitId')
            ->leftJoin('employees as emp', function ($join) {
                $join->on('emp.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'employee');
            })
            ->leftJoin('vehicles as v', function ($join) {
                $join->on('v.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'vehicle');
            })
            ->leftJoin('departments as dep', function ($join) {
                $join->on('dep.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'department');
            })
            ->leftJoin('projects as proj', function ($join) {
                $join->on('proj.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'project');
            })
            ->leftJoin('flock_info as f', function ($join) {
                $join->on('f.id', '=', 'c.custodyHolderId')->where('c.custodyType', '=', 'flock');
            })
            ->leftJoin('material_issues as mi', function ($join) {
                $join->on('mi.id', '=', 'c.sourceDocumentId')
                    ->where('c.sourceDocumentType', '=', MaterialIssue::class);
            })
            ->where('c.productId', $productId)
            ->where('c.sectorId', $sectorId)
            ->whereIn('c.status', ['active', 'partially_returned'])
            ->where('c.stockCondition', 'used')
            ->whereRaw('c."assignedQty" - c."returnedQty" > 0')
            ->whereRaw("CASE WHEN c.\"custodyType\" = 'user' THEN 'employee' ELSE c.\"custodyType\" END = ?", [$issueType])
            ->where('c.custodyHolderId', $holderId)
            ->when($companyId !== null, fn ($q) => $q->where('c.companyId', $companyId))
            ->tap(fn ($q) => $this->applySectorIds($q, $effectiveSectorIds, 'c.sectorId'));

        $this->matchBatchLot($query, $batchNo, $lotNo, 'c.');

        $rows = $query
            ->select('c.id as lineId')
            ->selectRaw('c."custodyType" as "custodyType"')
            ->selectRaw('c."custodyHolderId" as "custodyHolderId"')
            ->selectRaw('c."productId" as "productId"')
            ->selectRaw('COALESCE(p."productName", p."productId", CAST(p.id AS text)) as "productName"')
            ->selectRaw('c."sectorId" as "sectorId"')
            ->selectRaw('COALESCE(sec.name, sec."salesPointName") as "sectorName"')
            ->selectRaw("COALESCE(NULLIF(CONCAT_WS(' ', emp.first_name, emp.last_name), ''), v.\"vehicleNo\", dep.name, proj.\"projectName\", f.\"flockName\") as \"holderName\"")
            ->selectRaw('c."batchNo" as "batchNo"')
            ->selectRaw('c."lotNo" as "lotNo"')
            ->selectRaw('COALESCE(u.name, \'\') as uom')
            ->selectRaw('c."assignedQty" as "assignedQty"')
            ->selectRaw('c."returnedQty" as "returnedQty"')
            ->selectRaw('c."assignedQty" - c."returnedQty" as "qty"')
            ->selectRaw('c."unitCost" as "unitCost"')
            ->selectRaw('c."bookValue" as "bookValue"')
            ->selectRaw('c."assignedAt" as "assignedAt"')
            ->selectRaw('c."expectedReturnAt" as "expectedReturnAt"')
            ->selectRaw('c."returnedAt" as "returnedAt"')
            ->selectRaw('c."sourceDocumentType" as "sourceDocumentType"')
            ->selectRaw('c."sourceDocumentId" as "sourceDocumentId"')
            ->selectRaw('c.status as status')
            ->selectRaw('mi."issueNo" as "issueNo"')
            ->orderByDesc('c.assignedAt')
            ->get();

        return $rows->map(fn (object $row): array => [
            'lineType' => 'custody',
            'id' => (int) $row->lineId,
            'custodyType' => $row->custodyType,
            'custodyHolderId' => (int) $row->custodyHolderId,
            'productId' => (int) $row->productId,
            'productName' => $row->productName,
            'sectorId' => (int) $row->sectorId,
            'sectorName' => $row->sectorName,
            'holderName' => $row->holderName,
            'batchNo' => $row->batchNo,
            'lotNo' => $row->lotNo,
            'uom' => (string) ($row->uom ?? ''),
            'assignedQty' => (float) $row->assignedQty,
            'returnedQty' => (float) $row->returnedQty,
            'qty' => (float) $row->qty,
            'unitCost' => (float) ($row->unitCost ?? 0),
            'bookValue' => (float) ($row->bookValue ?? 0),
            'assignedAt' => $this->formatDate($row->assignedAt),
            'expectedReturnAt' => $this->formatDate($row->expectedReturnAt),
            'returnedAt' => $this->formatDate($row->returnedAt),
            'sourceDocumentType' => $row->sourceDocumentType,
            'sourceDocumentId' => $row->sourceDocumentId ? (int) $row->sourceDocumentId : null,
            'sourceDocumentNo' => $row->issueNo,
            'status' => $row->status,
        ])->all();
    }

    /**
     * Add exact batch / lot matching (including NULL) to a query.
     */
    private function matchBatchLot($query, ?string $batchNo, ?string $lotNo, string $prefix): void
    {
        $columnBatch = $prefix ? $prefix.'"batchNo"' : '"batchNo"';
        $columnLot = $prefix ? $prefix.'"lotNo"' : '"lotNo"';

        if ($batchNo === null) {
            $query->whereRaw("{$columnBatch} IS NULL");
        } else {
            $query->whereRaw("{$columnBatch} = ?", [$batchNo]);
        }

        if ($lotNo === null) {
            $query->whereRaw("{$columnLot} IS NULL");
        } else {
            $query->whereRaw("{$columnLot} = ?", [$lotNo]);
        }
    }

    private function nullableString(mixed $value): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (string) $value;
    }

    private function formatDate(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        try {
            return \Illuminate\Support\Carbon::parse($value)->format('Y-m-d');
        } catch (\Throwable) {
            return null;
        }
    }

    private function emptyResult(array $filters): array
    {
        return [
            'data' => collect(),
            'summary' => [
                'totalQty' => 0.0,
                'totalValue' => 0.0,
                'productCount' => 0,
                'holderCount' => 0,
                'issueCount' => 0,
            ],
            'meta' => [
                'current_page' => max(1, (int) ($filters['page'] ?? 1)),
                'last_page' => 1,
                'per_page' => max(1, (int) ($filters['perPage'] ?? 25)),
                'total' => 0,
            ],
        ];
    }
}
