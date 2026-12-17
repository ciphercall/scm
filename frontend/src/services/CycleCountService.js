import ServiceBase from "./ServiceBase";
import { normalizeDateTime, normalizeProduct, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

class CycleCountService extends ServiceBase {
  normalizeRecord(record = {}) {
    const product = normalizeProduct(record?.product || record);

    return {
      ...record,
      id: record?.id || null,
      planId: record?.planId || record?.plan?.id || null,
      productId: record?.productId || product.id,
      productName: product.name,
      sku: product.sku,
      stockId: record?.stockId || null,
      sectorId: record?.sectorId || null,
      systemQty: toNumber(record?.systemQty, 0),
      countedQty: toNumber(record?.countedQty, 0),
      firstCountQty: toNumber(record?.firstCountQty, 0),
      recountQty: toNumber(record?.recountQty, 0),
      varianceQty: toNumber(record?.varianceQty, 0),
      varianceValue: toNumber(record?.varianceValue, 0),
      variancePercent: toNumber(record?.variancePercent, 0),
      uomId: record?.uomId || null,
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      recountRequired: Boolean(record?.recountRequired),
      status: record?.status || "pending",
      remarks: record?.remarks || "",
      firstCountAt: normalizeDateTime(record?.firstCountAt),
      recountAt: normalizeDateTime(record?.recountAt),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-counts${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-counts/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getByPlan(planId) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-counts/plan/${planId}`);
    return this.normalizeRecords(this.unwrapData(response));
  }

  async recordCount(id, qty, options = {}) {
    const payload = { qty };
    if (options.uomId) {
      payload.uomId = options.uomId;
    }
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-counts/${id}/count`, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async recordRecount(id, qty, options = {}) {
    const payload = { qty };
    if (options.uomId) {
      payload.uomId = options.uomId;
    }
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-counts/${id}/recount`, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async approveVariance(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-counts/${id}/approve-variance`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async skip(id, reason) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-counts/${id}/skip`, { reason });
    return this.normalizeRecord(this.unwrapData(response));
  }
}

export default CycleCountService;