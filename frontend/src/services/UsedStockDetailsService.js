import ServiceBase from "./ServiceBase";
import {
  normalizeDate,
  normalizeName,
  normalizeProduct,
  normalizeSector,
  toNumber,
} from "./ScmBatch12Utils";

/**
 * Issue-type (custody destination) catalog for the used-stock details report.
 * `value` is what the API expects; `label` is the exact UI wording.
 */
export const USED_STOCK_ISSUE_TYPE_OPTIONS = [
  { value: "sector", label: "Sector Wise" },
  { value: "department", label: "Department Wise" },
  { value: "employee", label: "Employee Wise" },
  { value: "vehicle", label: "Vehicle Wise" },
  { value: "project", label: "Project Wise" },
  { value: "flock", label: "Flock Wise" },
];

const ISSUE_TYPE_LABELS = USED_STOCK_ISSUE_TYPE_OPTIONS.reduce(
  (map, option) => ({ ...map, [option.value]: option.label }),
  {},
);

// Legacy payloads stored employee-targeted rows under custodyType "user".
const LEGACY_ISSUE_TYPE_ALIASES = {
  user: "employee",
  custody: "employee",
};

export function normalizeUsedStockIssueType(value) {
  const raw = String(value || "").trim().toLowerCase();
  return LEGACY_ISSUE_TYPE_ALIASES[raw] || raw;
}

export function usedStockIssueTypeLabel(value, fallbackLabel = "") {
  const normalized = normalizeUsedStockIssueType(value);
  return fallbackLabel || ISSUE_TYPE_LABELS[normalized] || "-";
}

class UsedStockDetailsService extends ServiceBase {
  /**
   * One row per used-stock summary bucket (product x sector x holder x batch).
   * The API already ships most fields flat; we normalize types/aliases so the
   * table layer stays dumb.
   */
  normalizeRecord(record = {}) {
    const product = normalizeProduct(record);
    const sector = normalizeSector(record?.sector);
    const issueType = normalizeUsedStockIssueType(
      record?.issueType || record?.custodyType,
    );

    return {
      ...record,
      id: record?.id ?? null,
      issueType,
      issueTypeLabel: usedStockIssueTypeLabel(
        issueType,
        record?.issueTypeLabel,
      ),
      productId: record?.productId || product.id,
      productName: product.name,
      sku: product.sku,
      categoryId: record?.categoryId ?? record?.category?.id ?? null,
      categoryName:
        record?.categoryName || record?.category?.name || "",
      subcategoryId:
        record?.subcategoryId ??
        record?.subCategoryId ??
        record?.subCategory?.id ??
        null,
      subcategoryName:
        record?.subcategoryName ||
        record?.subCategoryName ||
        record?.subCategory?.name ||
        record?.subCategory?.subCategoryName ||
        "",
      sectorId: record?.sectorId || sector.id,
      sectorName: record?.sectorName || sector.name,
      holderId:
        record?.holderId ??
        record?.custodyHolderId ??
        record?.employeeId ??
        record?.vehicleId ??
        record?.departmentId ??
        record?.projectId ??
        record?.flockId ??
        null,
      holderName: record?.holderName || normalizeName(record?.holder, ""),
      holderCode: record?.holderCode || "",
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      serialNo: record?.serialNo || "",
      stockCondition: record?.stockCondition || "used",
      uom:
        record?.uom ||
        record?.uomName ||
        (typeof record?.unit === "string" ? record.unit : record?.unit?.name) ||
        "",
      qty: toNumber(record?.qty, 0),
      availableQty: toNumber(record?.availableQty, 0),
      assignedQty: toNumber(record?.assignedQty, 0),
      returnedQty: toNumber(record?.returnedQty, 0),
      unitCost: toNumber(record?.unitCost, 0),
      totalValue: toNumber(record?.totalValue, 0),
      issueCount: toNumber(record?.issueCount, 0),
      lastIssueAt: normalizeDate(record?.lastIssueAt),
      status: record?.status || "assigned",
      stockId: record?.stockId ?? null,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  normalizeSummary(summary = {}) {
    return {
      totalQty: toNumber(summary?.totalQty, 0),
      totalValue: toNumber(summary?.totalValue, 0),
      productCount: toNumber(summary?.productCount, 0),
      holderCount: toNumber(summary?.holderCount, 0),
      issueCount: toNumber(summary?.issueCount, 0),
    };
  }

  /**
   * One row per underlying assignment / stock line that rolls up into a
   * summary row. Field names are mapped defensively because the endpoint may
   * return either material-issue lines or custody lines.
   */
  normalizeLineRecord(record = {}) {
    const qty = toNumber(
      record?.qty ?? record?.assignedQty ?? record?.issuedQty,
      0,
    );
    const returnedQty = toNumber(record?.returnedQty, 0);
    const unitCost = toNumber(record?.unitCost, 0);

    return {
      ...record,
      id:
        record?.id ??
        record?.lineId ??
        record?.issueItemId ??
        record?.custodyId ??
        null,
      issueId:
        record?.issueId ??
        record?.stockIssueId ??
        record?.materialIssueId ??
        record?.material_issue_id ??
        null,
      issueNo:
        record?.issueNo ||
        record?.issueNumber ||
        record?.issue_no ||
        record?.referenceNo ||
        record?.documentNo ||
        "",
      issueDate: normalizeDate(
        record?.issueDate || record?.issue_date || record?.issuedAt,
      ),
      qty,
      returnedQty,
      balanceQty: toNumber(
        record?.balanceQty,
        Math.max(0, qty - returnedQty),
      ),
      unitCost,
      totalValue: toNumber(record?.totalValue, qty * unitCost),
      status: record?.status || "",
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      sectorName: record?.sectorName || normalizeSector(record?.sector).name,
      holderName: record?.holderName || normalizeName(record?.holder, ""),
      remarks: record?.remarks || "",
    };
  }

  normalizeLineRecords(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeLineRecord(entry),
    );
  }

  /**
   * GET /api/v2/used-stock/details
   * Returns { items, meta, summary } like StockService.getCurrentSnapshotResult.
   */
  async getDetails(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/used-stock/details${this.buildQuery(params)}`,
    );
    const payload = response?.data || {};

    return {
      items: this.normalizeRecords(payload?.data || []),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
      summary: this.normalizeSummary(payload?.summary || {}),
    };
  }

  // Alias so generic prefetch/paged-route helpers that call `getAll` keep working.
  async getAll(params = {}) {
    return this.getDetails(params);
  }

  /**
   * GET /api/v2/used-stock/details/{summaryKey}/lines
   * `summaryKey` is the composite row id (e.g. "2778:41:employee:1::"), so it
   * must be URL-encoded before being placed in the path.
   */
  async getDetailLines(summaryKey) {
    const key = encodeURIComponent(String(summaryKey ?? ""));
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/used-stock/details/${key}/lines`,
    );

    return this.normalizeLineRecords(this.unwrapData(response) || []);
  }
}

export default UsedStockDetailsService;
