import ServiceBase from "./ServiceBase";
import { AVAILABLE_STOCK_FILTER } from "@/constant/stockDomain";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function normalizeProduct(record = {}) {
  const product = record?.product || {};

  return {
    id: record?.productId || product?.id || null,
    name: product?.name || product?.productName || record?.productName || "-",
    sku: product?.sku || product?.productId || record?.sku || "-",
  };
}

function normalizeSector(record = {}) {
  const sector = record?.sector || {};

  return {
    id: record?.sectorId || sector?.id || null,
    name: sector?.name || record?.sectorName || "-",
    code: sector?.code || record?.sectorCode || "",
  };
}

class StockService extends ServiceBase {
  normalizeRecord(record = {}) {
    const product = normalizeProduct(record);
    const sector = normalizeSector(record);

    return {
      ...record,
      id: record?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      sectorId: sector.id,
      sectorName: sector.name,
      sectorCode: sector.code,
      qty: toNumber(record?.quantities?.total, 0),
      quantity: toNumber(record?.quantities?.total, 0),
      reservedQty: toNumber(record?.quantities?.reserved, 0),
      availableQty: toNumber(record?.quantities?.available, 0),
      inTransitQty: toNumber(record?.quantities?.inTransit, 0),
      onOrderQty: toNumber(record?.quantities?.onOrder, 0),
      unit: record?.uomName || record?.uom || (typeof record?.unit === "string" ? record.unit : record?.unit?.name) || "",
      batchNo: record?.batch?.batchNo || "",
      lotNo: record?.batch?.lotNo || "",
      serialNo: record?.serialNo || record?.batch?.serialNo || "",
      manufactureDate: normalizeDate(record?.dates?.manufactureDate),
      expiryDate: normalizeDate(record?.dates?.expiryDate),
      daysToExpiry: toNumber(record?.dates?.daysToExpiry, 0),
      unitCost: toNumber(record?.cost?.unitCost, 0),
      totalValue: toNumber(record?.cost?.totalValue, 0),
      status: record?.status || "unknown",
      stockPool: record?.stockPool || "available",
      stockCondition: record?.stockCondition || "good",
      // In-custody quantity for this product/sector/batch — assigned out to
      // a holder and never issuable as warehouse stock.
      inCustodyQty: toNumber(record?.inCustodyQty ?? record?.quantities?.inCustody, 0),
      isExpired: Boolean(record?.flags?.isExpired),
      isExpiringSoon: Boolean(record?.flags?.isExpiringSoon),
      lastMovementAt: record?.lastMovement?.at || "",
      lastMovementType: record?.lastMovement?.type || "",
      createdAt: record?.timestamps?.createdAt || "",
      updatedAt: record?.timestamps?.updatedAt || "",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  normalizeSummaryRecord(record = {}) {
    const product = normalizeProduct(record);
    const sector = normalizeSector(record);

    return {
      ...record,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      sectorId: sector.id,
      sectorName: sector.name,
      sectorCode: sector.code,
      qty: toNumber(record?.totalQty, 0),
      reservedQty: toNumber(record?.totalReserved, 0),
      availableQty: toNumber(record?.totalAvailable, 0),
      totalValue: toNumber(record?.totalValue, 0),
    };
  }

  normalizeSummaryRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeSummaryRecord(entry));
  }

  normalizeCurrentSnapshotRecord(record = {}) {
    const product = normalizeProduct(record);
    const sector = normalizeSector(record);
    const qty = toNumber(record?.qty ?? record?.totalQty, 0);
    const reservedQty = toNumber(record?.reservedQty ?? record?.totalReserved, 0);
    const availableQty = toNumber(record?.availableQty ?? record?.totalAvailable, 0);

    return {
      ...record,
      id: record?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      sectorId: sector.id,
      sectorName: sector.name,
      sectorCode: sector.code,
      qty,
      quantity: qty,
      totalQty: qty,
      reservedQty,
      totalReserved: reservedQty,
      availableQty,
      totalAvailable: availableQty,
      unitCost: toNumber(record?.unitCost, 0),
      totalValue: toNumber(record?.totalValue, 0),
      unit: record?.uomName || record?.unit || record?.uom || "",
      status: record?.status || "available",
      isExpired: Boolean(record?.isExpired),
      isExpiringSoon: Boolean(record?.isExpiringSoon),
      lowStock: Boolean(record?.lowStock),
      expiryDate: normalizeDate(record?.expiryDate || record?.nextExpiryDate),
      daysToExpiry: record?.daysToExpiry === null || typeof record?.daysToExpiry === "undefined" ? null : toNumber(record?.daysToExpiry, 0),
      batchNo: record?.batchNo || null,
      stockCondition: record?.stockCondition || "good",
      stockPool: record?.stockPool || "available",
      // Quantity of this product/sector/batch sitting in the in_custody pool
      // (assigned out to employees/vehicles/entities — not issuable stock).
      inCustodyQty: toNumber(record?.inCustodyQty, 0),
      bookValue: toNumber(record?.bookValue ?? record?.totalBookValue, 0),
      originalUnitCost:
        record?.originalUnitCost === null || typeof record?.originalUnitCost === "undefined"
          ? null
          : toNumber(record?.originalUnitCost, 0),
      acquiredAt: normalizeDate(record?.acquiredAt),
      monthlyDepreciationPercent:
        record?.monthlyDepreciationPercent === null ||
        typeof record?.monthlyDepreciationPercent === "undefined"
          ? null
          : toNumber(record?.monthlyDepreciationPercent, 0),
      // Present only when the API responded in "recipient" mode (an
      // employee/vehicle/department/project filter was supplied) — these
      // rows represent used-stock issued to that recipient, not a batch.
      employeeId: record?.employeeId ?? null,
      vehicleId: record?.vehicleId ?? null,
      departmentId: record?.departmentId ?? null,
      departmentName: record?.departmentName || "",
      projectId: record?.projectId ?? null,
      projectName: record?.projectName || "",
      issueCount: toNumber(record?.issueCount, 0),
      // Used-condition quantity broken down by who the issue went to.
      // `used` stock is always custody-backed, so these buckets describe
      // which holder type is carrying the custody.
      employeeUsedQty: toNumber(record?.employeeUsedQty, 0),
      vehicleUsedQty: toNumber(record?.vehicleUsedQty, 0),
      departmentUsedQty: toNumber(record?.departmentUsedQty, 0),
      projectUsedQty: toNumber(record?.projectUsedQty, 0),
      flockUsedQty: toNumber(record?.flockUsedQty, 0),
      sectorUsedQty: toNumber(record?.sectorUsedQty, 0),
    };
  }

  normalizeCurrentSnapshotRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeCurrentSnapshotRecord(entry));
  }

  normalizeCurrentSnapshotSummary(summary = {}) {
    return {
      rowCount: toNumber(summary?.rowCount, 0),
      skuCount: toNumber(summary?.skuCount, 0),
      sectorCount: toNumber(summary?.sectorCount, 0),
      totalQty: toNumber(summary?.totalQty, 0),
      totalReserved: toNumber(summary?.totalReserved, 0),
      totalAvailable: toNumber(summary?.totalAvailable, 0),
      totalValue: toNumber(summary?.totalValue, 0),
      // Reserved-excluded monetary total across the *entire* filtered
      // result set. Not all backend versions return this yet; defaults to
      // null (rather than 0) so the UI can tell "not supported" apart from
      // "genuinely zero" and fall back to a page-scoped total instead.
      totalAvailableValue:
        summary?.totalAvailableValue === null ||
        typeof summary?.totalAvailableValue === "undefined"
          ? null
          : toNumber(summary.totalAvailableValue, 0),
      lowStockCount: toNumber(summary?.lowStockCount, 0),
      expiringCount: toNumber(summary?.expiringCount, 0),
      totalBookValue: toNumber(summary?.totalBookValue, 0),
      goodQty: toNumber(summary?.goodQty, 0),
      usedQty: toNumber(summary?.usedQty, 0),
      // Available-pool good/used only; custody-backed stock is reported
      // separately and never folds into totalAvailable.
      inCustodyQty: toNumber(summary?.inCustodyQty, 0),
      quarantineQty: toNumber(summary?.quarantineQty, 0),
      inRepairQty: toNumber(summary?.inRepairQty, 0),
      warrantyHoldQty: toNumber(summary?.warrantyHoldQty, 0),
    };
  }

  normalizeCurrentSnapshotSectors(sectors = []) {
    return this.normalizeList(sectors).map((sector) => ({
      id: sector?.id || sector?.sectorId || null,
      name: sector?.name || sector?.sectorName || "-",
    }));
  }

  normalizeDashboardPressure(record = {}) {
    return {
      activeAlertCount: toNumber(record?.activeAlertCount, 0),
      lowStockCount: toNumber(record?.lowStockCount, 0),
      lowStockProductName: record?.lowStockProductName || "",
      expiringCount: toNumber(record?.expiringCount, 0),
      expiringProductName: record?.expiringProductName || "",
      activeReservationCount: toNumber(record?.activeReservationCount, 0),
      reservedQty: toNumber(record?.reservedQty, 0),
      remainingQty: toNumber(record?.remainingQty, 0),
      reservationDocumentNo: record?.reservationDocumentNo || "",
    };
  }

  normalizeDashboardReservation(record = {}) {
    return {
      ...record,
      id: record?.id || null,
      productId: record?.productId || null,
      productName: record?.productName || "-",
      sku: record?.sku || "-",
      sectorId: record?.sectorId || null,
      sectorName: record?.sectorName || "-",
      documentType: record?.documentType || "",
      documentNo: record?.documentNo || "",
      reservedQty: toNumber(record?.reservedQty, 0),
      remainingQty: toNumber(record?.remainingQty, 0),
      requiredDate: normalizeDate(record?.requiredDate),
      isActive: Boolean(record?.isActive),
    };
  }

  normalizeDashboardLedger(record = {}) {
    return {
      ...record,
      id: record?.id || null,
      date: normalizeDate(record?.date),
      referenceNo: record?.referenceNo || "",
      productName: record?.productName || "-",
      sectorName: record?.sectorName || "-",
      transactionType: record?.transactionType || "",
      transactionTypeLabel: record?.transactionTypeLabel || record?.transactionType || "",
      netQty: toNumber(record?.netQty, 0),
    };
  }

  normalizeDashboardValuation(record = null) {
    if (!record) {
      return null;
    }

    return {
      ...record,
      id: record?.id || null,
      productId: record?.productId || null,
      productName: record?.productName || "-",
      sku: record?.sku || "-",
      sectorId: record?.sectorId || null,
      sectorName: record?.sectorName || "-",
      valuationDate: normalizeDate(record?.valuationDate),
      method: record?.method || "weighted_average",
      totalValue: toNumber(record?.totalValue, 0),
    };
  }

  normalizeDashboardExpiringRecord(record = {}) {
    return {
      ...record,
      stockId: record?.stockId || null,
      productId: record?.productId || null,
      productName: record?.productName || "-",
      sku: record?.sku || "-",
      sectorId: record?.sectorId || null,
      sectorName: record?.sectorName || "-",
      qty: toNumber(record?.qty, 0),
      reservedQty: toNumber(record?.reservedQty, 0),
      availableQty: toNumber(record?.availableQty, 0),
      expiryDate: normalizeDate(record?.expiryDate),
      daysToExpiry: toNumber(record?.daysToExpiry, 0),
      totalValue: toNumber(record?.totalValue, 0),
      status: record?.status || "unknown",
    };
  }

  normalizeDashboardPayload(payload = {}) {
    return {
      summaryRows: this.normalizeSummaryRecords(payload?.summary || []),
      summaryMeta: {
        limit: toNumber(payload?.summaryMeta?.limit, 100),
        total: toNumber(payload?.summaryMeta?.total, 0),
        returned: toNumber(payload?.summaryMeta?.returned, 0),
      },
      sectors: this.normalizeList(payload?.sectors).map((sector) => ({
        id: sector?.id || sector?.sectorId || null,
        name: sector?.name || sector?.sectorName || "-",
      })),
      pressure: this.normalizeDashboardPressure(payload?.pressure || {}),
      reservations: this.normalizeList(payload?.reservations).map((entry) => this.normalizeDashboardReservation(entry)),
      ledgerRows: this.normalizeList(payload?.ledger).map((entry) => this.normalizeDashboardLedger(entry)),
      latestValuation: this.normalizeDashboardValuation(payload?.latestValuation || null),
      expiringRows: this.normalizeList(payload?.expiring).map((entry) => this.normalizeDashboardExpiringRecord(entry)),
    };
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getAllUnpaged(params = {}) {
    const allItems = [];
    let page = 1;
    let lastPage = 1;

    do {
      const response = await this.getAll({ ...params, page, limit: 250 });
      allItems.push(...(response.items || []));
      const meta = response.meta || {};
      lastPage = meta.lastPage || meta.last_page || 1;
      page += 1;
    } while (page <= lastPage);

    return allItems;
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getSummary(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/reports/summary${this.buildQuery(params)}`);
    return this.normalizeSummaryRecords(this.unwrapCollection(response));
  }

  /**
   * Issuable-stock snapshot used by issue/transfer/assign pickers.
   * `used` rows are always custody-backed and never issuable, so an
   * available-pool query defaults to `good` condition unless the caller
   * explicitly scopes otherwise.
   */
  async getCurrentSnapshot(params = {}) {
    const stockPool = params.stockPool || AVAILABLE_STOCK_FILTER.stockPool;
    const stockCondition =
      stockPool === AVAILABLE_STOCK_FILTER.stockPool &&
      (!params.stockCondition || params.stockCondition === "all")
        ? AVAILABLE_STOCK_FILTER.stockCondition
        : params.stockCondition;

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock/current-snapshot${this.buildQuery({
        ...params,
        stockPool,
        stockCondition,
      })}`,
    );
    return this.normalizeCurrentSnapshotRecords(this.unwrapCollection(response));
  }

  async getCurrentSnapshotResult(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/current-snapshot${this.buildQuery(params)}`);
    const payload = response?.data || {};

    return {
      items: this.normalizeCurrentSnapshotRecords(payload?.data || []),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
      summary: this.normalizeCurrentSnapshotSummary(payload?.summary || {}),
      sectors: this.normalizeCurrentSnapshotSectors(payload?.sectors || []),
      mode: payload?.mode === "recipient" ? "recipient" : "default",
    };
  }

  async getBatchNumberSelector(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock/batch-numbers/selector${this.buildQuery(params)}`,
    );
    const payload = response?.data || {};

    return this.normalizeList(payload?.data || []).map((entry) => ({
      value: String(entry?.id ?? entry?.label ?? ""),
      label: String(entry?.label ?? entry?.id ?? ""),
    }));
  }

  async getLowStock() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/reports/low-stock`);
    return this.unwrapCollection(response);
  }

  async getExpiring(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/reports/expiring${this.buildQuery(params)}`);
    return this.normalizeRecords(this.unwrapCollection(response));
  }
}

export default StockService;