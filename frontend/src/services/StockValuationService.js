import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function normalizeDateTime(value) {
  if (!value) {
    return "";
  }

  return String(value).replace("T", " ").slice(0, 19);
}

class StockValuationService extends ServiceBase {
  normalizeRecord(record = {}) {
    return {
      ...record,
      id: record?.id || null,
      productId: record?.product?.id || null,
      productName: record?.product?.name || "-",
      sku: record?.product?.sku || "-",
      sectorId: record?.sector?.id || null,
      sectorName: record?.sector?.name || "-",
      valuationDate: normalizeDate(record?.valuationDate),
      method: record?.method || "weighted_average",
      methodLabel: record?.methodLabel || record?.method || "Weighted Average",
      quantity: toNumber(record?.quantity, 0),
      unitCost: toNumber(record?.cost?.unitCost, 0),
      totalValue: toNumber(record?.cost?.totalValue, 0),
      averageCost: toNumber(record?.cost?.averageCost, 0),
      costLayers: Array.isArray(record?.costLayers) ? record.costLayers : [],
      standardCost: toNumber(record?.standardCosting?.standardCost, 0),
      variance: toNumber(record?.standardCosting?.variance, 0),
      periodStart: normalizeDate(record?.period?.start),
      periodEnd: normalizeDate(record?.period?.end),
      isPeriodClosed: Boolean(record?.period?.isClosed),
      createdByName: record?.createdBy?.name || "",
      createdAt: normalizeDateTime(record?.timestamps?.createdAt),
      updatedAt: normalizeDateTime(record?.timestamps?.updatedAt),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-valuation${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getReport(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-valuation/report${this.buildQuery(params)}`);
    return this.normalizeRecords(this.unwrapData(response));
  }

  async calculate(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-valuation/calculate`, {
      productId: Number(values.productId),
      sectorId: Number(values.sectorId),
      method: values.method,
      date: values.date || null,
    });

    return this.normalizeRecord(this.unwrapData(response));
  }

  async closePeriod(values = {}) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-valuation/close-period`, {
      productId: Number(values.productId),
      sectorId: Number(values.sectorId),
      periodEnd: values.periodEnd,
    });
  }
}

export default StockValuationService;