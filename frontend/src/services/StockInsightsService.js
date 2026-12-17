import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeMovementRow(row = {}) {
  return {
    ...row,
    // Raw audit timestamps, kept verbatim so print payloads can render them.
    createdAt: row?.createdAt ?? row?.created_at ?? row?.timestamps?.createdAt ?? null,
    updatedAt: row?.updatedAt ?? row?.updated_at ?? row?.timestamps?.updatedAt ?? null,
    inQty: toNumber(row?.inQty),
    outQty: toNumber(row?.outQty),
    balanceQty: toNumber(row?.balanceQty),
    unitCost: toNumber(row?.unitCost),
    totalCost: toNumber(row?.totalCost),
  };
}

class StockInsightsService extends ServiceBase {
  async getOverview(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-insights/overview${this.buildQuery(params)}`,
    );

    return response?.data?.data || null;
  }

  async getMovements(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-insights/movements${this.buildQuery(params)}`,
    );
    const payload = response?.data || {};

    return {
      items: (Array.isArray(payload.data) ? payload.data : []).map(normalizeMovementRow),
      meta: this.normalizePaginationMeta(payload.meta || {}),
    };
  }

  async getFlow(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-insights/flow${this.buildQuery(params)}`,
    );
    const payload = response?.data?.data || {};

    return {
      window: payload.window || null,
      products: Array.isArray(payload.products) ? payload.products : [],
      nodes: Array.isArray(payload.nodes) ? payload.nodes : [],
      links: Array.isArray(payload.links) ? payload.links : [],
      timeline: Array.isArray(payload.timeline) ? payload.timeline : [],
    };
  }

  async getCategorySummary(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-insights/category-summary${this.buildQuery(params)}`,
    );
    const payload = response?.data?.data || {};

    return Array.isArray(payload.categories) ? payload.categories : [];
  }

  async getAllStock(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-insights/all-stock${this.buildQuery(params)}`,
    );
    const payload = response?.data || {};
    const data = payload?.data || {};
    const numericKeys = [
      "good",
      "used",
      "inCustody",
      "quarantine",
      "repair",
      "warranty",
      "qcFailed",
      "wip",
      "inTransit",
      "returnOpen",
      "wastage",
      "disposed",
      "scrapSold",
      "total",
    ];

    const rows = (Array.isArray(data.rows) ? data.rows : []).map((row) => {
      const normalized = { ...row };

      // Raw audit timestamps, kept verbatim so print payloads can render them.
      normalized.createdAt =
        row?.createdAt ?? row?.created_at ?? row?.timestamps?.createdAt ?? null;
      normalized.updatedAt =
        row?.updatedAt ?? row?.updated_at ?? row?.timestamps?.updatedAt ?? null;

      numericKeys.forEach((key) => {
        normalized[key] = toNumber(row?.[key]);
      });

      return normalized;
    });

    return {
      // `items` mirrors getMovements so the shared print walker
      // (fetchAllPaginatedRows) can unwrap every page for printing.
      items: rows,
      rows,
      totals: data.totals || null,
      window: data.window || null,
      meta: this.normalizePaginationMeta(payload.meta || {}),
    };
  }
}

export default StockInsightsService;
