import ServiceBase from "./ServiceBase";
import { toNumber } from "./ScmBatch12Utils";

const round4 = (v) => Math.round(v * 10000) / 10000;
const round2 = (v) => Math.round(v * 100) / 100;

class QuarantineDispositionService extends ServiceBase {
  normalizeRow(row = {}) {
    return {
      ...row,
      quantity: toNumber(row?.quantity, 0),
      unitCost: toNumber(row?.unitCost, 0),
      totalCost: toNumber(row?.totalCost, 0),
      batchNo: row?.batchNo || "",
      stage: row?.stage || "not_created",
      document: row?.document || null,
    };
  }

  cleanParams(params = {}) {
    return Object.fromEntries(
      Object.entries(params).filter(([, value]) => value !== "" && value !== null && value !== undefined),
    );
  }

  // Reads the raw axios payload on purpose (no unwrapData / unwrapPaginatedItems):
  // this endpoint returns { data, summary, pagination, filterOptions } in one envelope.
  async getReport(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/quarantine-disposition${this.buildQuery(this.cleanParams(params))}`,
    );
    const payload = response?.data || {};

    return {
      rows: (Array.isArray(payload.data) ? payload.data : []).map((row) => this.normalizeRow(row)),
      summary: payload.summary || {},
      pagination: payload.pagination || { page: 1, perPage: 25, total: 0, lastPage: 1 },
      filterOptions: payload.filterOptions || null,
    };
  }

  async getOverview(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/quarantine-disposition/overview${this.buildQuery(this.cleanParams(params))}`,
    );
    const payload = response?.data || {};
    const data = payload.data || {};

    // server-side grouped shape: { totals, rows }; per-tab shape: { repair, scrap, wastage, return_to_stock }
    const overview = Array.isArray(data.rows) ? this.withQuarantineQty({ totals: data.totals || {}, rows: data.rows }) : this.buildOverviewFromSections(data);

    return {
      overview,
      summary: payload.summary || {},
      filterOptions: payload.filterOptions || null,
    };
  }

  // Server-grouped rows: quarantine qty = open qty + returns still pending (when the server didn't send it).
  withQuarantineQty(overview) {
    const rows = overview.rows.map((r) => ({
      ...r,
      quarantineQty:
        r.quarantineQty ??
        round4(toNumber(r.openQty, 0) + toNumber(r.pendingReturnQty, 0) + toNumber(r.pendingReviewQty, 0) + toNumber(r.underReviewQty, 0)),
    }));
    const totals = { ...overview.totals };
    ["quarantineQty", "pendingReviewQty", "underReviewQty", "cancelledQty"].forEach((f) => {
      if (totals[f] === undefined) totals[f] = round4(rows.reduce((n, r) => n + toNumber(r[f], 0), 0));
    });
    return { totals, rows };
  }

  // One row per product + batch, with the qty in each state as columns
  // and, per column, the qty split by current status (repairStages / scrapStages / wastageStages).
  buildOverviewFromSections(data = {}) {
    const map = new Map();

    const slot = (r) => {
      const batchNo = String(r.batchNo || "").trim();
      const key = `${r.productId}|${batchNo}`;
      if (!map.has(key)) {
        map.set(key, {
          productId: r.productId,
          productName: r.productName,
          productSku: r.productSku,
          batchNo,
          uom: r.uom || "",
          repairQty: 0,
          scrapQty: 0,
          wastageQty: 0,
          returnedQty: 0,
          pendingReturnQty: 0,
          openValue: 0,
          repairStages: {},
          scrapStages: {},
          wastageStages: {},
        });
      }
      return map.get(key);
    };

    [
      ["repair", "repairQty"],
      ["scrap", "scrapQty"],
      ["wastage", "wastageQty"],
    ].forEach(([tab, field]) => {
      const stagesField = `${tab}Stages`;

      (data[tab]?.rows || []).forEach((r) => {
        const s = slot(r);
        const qty = toNumber(r.quantity, 0);
        const stage = r.stage || "not_created";

        s[field] += qty;
        s.openValue += toNumber(r.totalCost, 0);
        s[stagesField][stage] = round4((s[stagesField][stage] || 0) + qty);
      });
    });

    (data.return_to_stock?.rows || []).forEach((r) => {
      const s = slot(r);
      const decided = toNumber(r.document?.quantity ?? r.quantity, 0);
      const back = toNumber(r.document?.returnedQty, 0);

      s.returnedQty += back;
      s.pendingReturnQty += Math.max(0, decided - back);
    });

    const rows = [...map.values()]
      .map((s) => ({
        ...s,
        repairQty: round4(s.repairQty),
        scrapQty: round4(s.scrapQty),
        wastageQty: round4(s.wastageQty),
        returnedQty: round4(s.returnedQty),
        pendingReturnQty: round4(s.pendingReturnQty),
        openQty: round4(s.repairQty + s.scrapQty + s.wastageQty),
        quarantineQty: round4(s.repairQty + s.scrapQty + s.wastageQty + s.pendingReturnQty),
        openValue: round2(s.openValue),
      }))
      .filter((s) => s.openQty > 0 || s.returnedQty > 0 || s.pendingReturnQty > 0)
      .sort((a, b) => String(a.productName || "").localeCompare(String(b.productName || "")));

    const sum = (f) => round4(rows.reduce((n, r) => n + r[f], 0));

    return {
      totals: {
        products: new Set(rows.map((r) => r.productId)).size,
        repairQty: sum("repairQty"),
        scrapQty: sum("scrapQty"),
        wastageQty: sum("wastageQty"),
        openQty: sum("openQty"),
        quarantineQty: sum("quarantineQty"),
        returnedQty: sum("returnedQty"),
        openValue: round2(rows.reduce((n, r) => n + r.openValue, 0)),
      },
      rows,
    };
  }
}

export default QuarantineDispositionService;