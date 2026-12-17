import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function firstDefined(...values) {
  return values.find((value) => value !== null && value !== undefined);
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function normalizeDateTime(value) {
  if (!value) return "";

  return String(value).replace("T", " ").slice(0, 19);
}

function formatTypeLabel(value) {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

class StockLedgerService extends ServiceBase {
  normalizeRecord(record = {}) {
    const quantities = record?.quantities || {};
    const cost = record?.cost || {};
    const stock = record?.stock || {};
    const transaction = record?.transaction || {};
    const product = record?.product || {};
    const sector = record?.sector || {};
    const document = record?.document || {};
    const batch = record?.batch || {};

    const transactionType = firstDefined(
      transaction.type,
      record.transactionType,
      "",
    );

    const liveBalance = firstDefined(stock.liveBalance, record.liveStockTotal);

    const runningBalance = firstDefined(
      quantities.runningQty,
      record.dynamicBalanceQty,
    );

    const ledgerTotal = firstDefined(
      quantities.ledgerTotal,
      record.ledgerTotalQty,
    );

    const batchNos = firstDefined(
      record.batchNos,
      batch.batchNos,
      record.batchNo,
      batch.batchNo,
      "",
    );

    return {
      ...record,

      id: record.id ?? null,
      referenceNo: record.referenceNo || "",

      // Product relationship returned by StockLedgerResource.
      productId: firstDefined(product.id, record.productId, null),
      productName: firstDefined(
        product.name,
        product.productName,
        record.productName,
        "-",
      ),
      sku: firstDefined(product.sku, product.productId, record.sku, "-"),

      sectorId: firstDefined(sector.id, record.sectorId, null),
      sectorName: firstDefined(sector.name, record.sectorName, "-"),

      date: normalizeDate(
        firstDefined(transaction.date, record.transactionDate, record.date),
      ),

      transactionType,
      transactionTypeLabel: firstDefined(
        transaction.typeLabel,
        record.transactionTypeLabel,
        formatTypeLabel(transactionType),
      ),

      documentType: firstDefined(document.type, record.documentType, ""),
      documentId: firstDefined(document.id, record.documentId, null),

      // Grouped movement values take priority over individual batch values.
      inQty: toNumber(
        firstDefined(record.groupInQty, quantities.in, record.inQty),
      ),
      outQty: toNumber(
        firstDefined(record.groupOutQty, quantities.out, record.outQty),
      ),

      balanceQty: toNumber(firstDefined(quantities.balance, record.balanceQty)),

      totalBalance:
        firstDefined(quantities.totalBalance, record.totalBalance) == null
          ? null
          : toNumber(
              firstDefined(quantities.totalBalance, record.totalBalance),
            ),

      // Controller computes this as dynamicBalanceQty.
      runningQty: runningBalance == null ? null : toNumber(runningBalance),

      // Controller computes this as ledgerTotalQty.
      ledgerTotalQty: ledgerTotal == null ? null : toNumber(ledgerTotal),

      netQty: toNumber(
        firstDefined(
          quantities.net,
          record.groupInQty != null || record.groupOutQty != null
            ? toNumber(record.groupInQty) - toNumber(record.groupOutQty)
            : record.netQty,
        ),
      ),

      uomId: firstDefined(record.uomId, record.unit?.id, null),
      uomName: firstDefined(
        record.uomName,
        record.unit?.name,
        typeof record.uom === "string" ? record.uom : "",
      ),
      uom: record.uom || record.unit?.name || "",

      unitCost: toNumber(firstDefined(cost.unitCost, record.unitCost)),

      // Controller groups total cost into groupTotalCost.
      totalCost: toNumber(
        firstDefined(record.groupTotalCost, cost.totalCost, record.totalCost),
      ),

      balanceValue: toNumber(
        firstDefined(cost.balanceValue, record.balanceValue),
      ),

      batchNo: batchNos,
      batchNos,
      batchLineCount: toNumber(firstDefined(record.batchLineCount, 1), 1),
      lotNo: firstDefined(batch.lotNo, record.lotNo, ""),

      // Controller computes this as liveStockTotal.
      stockBalance: liveBalance == null ? null : toNumber(liveBalance),

      // Quarantine / recheck pools are tracked separately and are NOT part
      // of Total Balance. heldBalance is filled in by the page from these.
      isHeldPool: Boolean(record.isHeldPool),
      heldRunningQty:
        record.heldRunningQty == null ? null : toNumber(record.heldRunningQty),
      heldLedgerTotalQty:
        record.heldLedgerTotalQty == null
          ? null
          : toNumber(record.heldLedgerTotalQty),
      liveHeldTotal:
        record.liveHeldTotal == null ? null : toNumber(record.liveHeldTotal),

      // Used stock (custody / used condition) is a subset of Total Balance.
      usedRunningQty:
        record.usedRunningQty == null ? null : toNumber(record.usedRunningQty),
      usedLedgerTotalQty:
        record.usedLedgerTotalQty == null
          ? null
          : toNumber(record.usedLedgerTotalQty),
      liveUsedTotal:
        record.liveUsedTotal == null ? null : toNumber(record.liveUsedTotal),

      // Repair pool (in_repair): own balance, not part of Total Balance.
      isRepairPool: Boolean(record.isRepairPool),
      repairRunningQty:
        record.repairRunningQty == null
          ? null
          : toNumber(record.repairRunningQty),
      repairLedgerTotalQty:
        record.repairLedgerTotalQty == null
          ? null
          : toNumber(record.repairLedgerTotalQty),
      liveRepairTotal:
        record.liveRepairTotal == null
          ? null
          : toNumber(record.liveRepairTotal),

      stockBalanceComparable: Boolean(
        firstDefined(stock.comparable, record.stockBalanceComparable, false),
      ),

      impliedOpening:
        firstDefined(quantities.impliedOpening, record.impliedOpening) == null
          ? null
          : toNumber(
              firstDefined(quantities.impliedOpening, record.impliedOpening),
            ),

      inSync:
        typeof stock.inSync === "boolean"
          ? stock.inSync
          : typeof record.inSync === "boolean"
            ? record.inSync
            : null,

      remarks: record.remarks || "",
      createdByName: firstDefined(
        record.createdBy?.name,
        record.creator?.name,
        record.createdByName,
        "",
      ),
      createdAt: normalizeDateTime(
        firstDefined(record.createdAt, record.created_at),
      ),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeRecord(entry),
    );
  }

  normalizeDailyMovement(record = {}) {
    const transactionType =
      record?.transactionType || record?.transaction_type || "";

    return {
      ...record,
      date: normalizeDate(
        firstDefined(
          record.transactionDate,
          record.transaction_date,
          record.date,
        ),
      ),
      transactionType,
      transactionTypeLabel:
        record.transactionTypeLabel || formatTypeLabel(transactionType),

      transactionCount: toNumber(
        firstDefined(record.transaction_count, record.transactionCount),
      ),
      totalIn: toNumber(firstDefined(record.total_in, record.totalIn)),
      totalOut: toNumber(firstDefined(record.total_out, record.totalOut)),
      totalValue: toNumber(firstDefined(record.total_value, record.totalValue)),
    };
  }

  normalizeDailyMovements(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeDailyMovement(entry),
    );
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-ledger${this.buildQuery(params)}`,
    );

    const payload = response?.data || {};

    return {
      items: this.normalizeRecords(payload?.data || []),
      meta: this.normalizePaginationMeta(payload?.meta || {}),

      stockBreakdown: payload?.stockBreakdown
        ? {
            total: toNumber(payload.stockBreakdown.total),
            good: toNumber(payload.stockBreakdown.good),
            used: toNumber(payload.stockBreakdown.used),
            quarantine: toNumber(payload.stockBreakdown.quarantine),
            recheck: toNumber(payload.stockBreakdown.recheck),
            repair: toNumber(payload.stockBreakdown.repair),
          }
        : null,

      openingBalance: payload?.openingBalance
        ? {
            balanceQty: toNumber(payload.openingBalance.balanceQty),
            balanceValue: toNumber(payload.openingBalance.balanceValue),
            asOf: payload.openingBalance.asOf || "",
            mixedProducts: Boolean(payload.openingBalance.mixedProducts),
            netBefore:
              payload.openingBalance.netBefore == null
                ? null
                : toNumber(payload.openingBalance.netBefore),
            netTotal:
              payload.openingBalance.netTotal == null
                ? null
                : toNumber(payload.openingBalance.netTotal),
            heldBalanceQty:
              payload.openingBalance.heldBalanceQty == null
                ? null
                : toNumber(payload.openingBalance.heldBalanceQty),
            repairBalanceQty:
              payload.openingBalance.repairBalanceQty == null
                ? null
                : toNumber(payload.openingBalance.repairBalanceQty),
          }
        : null,
    };
  }

  /**
   * Current stock for one product and sector.
   * Total = available stock + custody, following the existing
   * Current Stock page calculation.
   */
  async getPresentStock({ productId, sectorId }) {
    try {
      const response = await this.axios.get(
        `${this.baseURL}/api/v2/stock/current-snapshot${this.buildQuery({
          limit: 500,
          page: 1,
          productId,
          sectorId,
          stockPool: "available",
        })}`,
      );

      const rows = response?.data?.data || [];

      let good = 0;
      let split = 0;

      const custody = new Map();

      rows.forEach((row) => {
        const availableQty = toNumber(row?.availableQty);
        const inCustodyQty = toNumber(row?.inCustodyQty);
        const pool = String(row?.stockPool || "available");

        const isCustodyRow = pool === "in_custody";

        if (isCustodyRow) {
          custody.set(`row::${row?.id}`, inCustodyQty || availableQty);
        } else if (inCustodyQty > 0) {
          custody.set(
            `${row?.sectorId}::${row?.batchNo || "na"}`,
            inCustodyQty,
          );
        }

        if (row?.stockCondition === "used" || isCustodyRow) {
          // Counted through custody below.
        } else if (pool !== "available") {
          good += toNumber(row?.qty);
        } else {
          good += availableQty;
        }

        // Aggregate usage across all snapshot rows.
        split +=
          toNumber(row?.employeeUsedQty) +
          toNumber(row?.vehicleUsedQty) +
          toNumber(row?.departmentUsedQty) +
          toNumber(row?.projectUsedQty) +
          toNumber(row?.flockUsedQty) +
          toNumber(row?.sectorUsedQty);
      });

      const physicalCustody = [...custody.values()].reduce(
        (sum, value) => sum + value,
        0,
      );

      return good + Math.max(split, physicalCustody);
    } catch (error) {
      return null;
    }
  }

  async getDailyMovements(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-ledger/daily-movements${this.buildQuery(params)}`,
    );

    return this.normalizeDailyMovements(this.unwrapCollection(response));
  }
}

export default StockLedgerService;
