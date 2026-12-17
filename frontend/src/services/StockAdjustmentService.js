import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, normalizeSector, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

class StockAdjustmentService extends ServiceBase {
  normalizeItem(item = {}) {
    const product = normalizeProduct(item?.product || item);

    return {
      ...item,
      id: item?.id || null,
      productId: item?.productId || product.id,
      productName: product.name,
      sku: product.sku,
      stockId: item?.stockId || null,
      cycleCountId: item?.cycleCountId || null,
      systemQty: toNumber(item?.systemQty, 0),
      actualQty: toNumber(item?.actualQty, 0),
      adjustmentQty: toNumber(item?.adjustmentQty, 0),
      adjustmentValue: toNumber(item?.adjustmentValue, 0),
      adjustmentDirection: item?.adjustmentDirection || "positive",
      unitCost: toNumber(item?.unitCost, 0),
      batchNo: item?.batchNo || "",
      lotNo: item?.lotNo || "",
      reason: item?.reason || "",
    };
  }

  normalizeRecord(record = {}) {
    const sector = normalizeSector(record?.sector);
    const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));

    return {
      ...record,
      id: record?.id || null,
      code: record?.adjustmentNo || `Adjustment ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      planId: record?.planId || null,
      cycleCountId: record?.cycleCountId || null,
      adjustmentDate: normalizeDate(record?.adjustmentDate),
      adjustmentType: record?.adjustmentType || "cycle_count",
      totalItems: toNumber(record?.totalItems, items.length),
      totalPositiveAdj: toNumber(record?.totalPositiveAdj, 0),
      totalNegativeAdj: toNumber(record?.totalNegativeAdj, 0),
      netAdjustment: toNumber(record?.netAdjustment, 0),
      status: record?.status || "draft",
      reason: record?.reason || "",
      remarks: record?.remarks || "",
      isPosted: Boolean(record?.isPosted),
      createdByName: normalizeName(record?.creator),
      approvedByName: normalizeName(record?.approvedBy),
      postedByName: normalizeName(record?.postedBy),
      approvedAt: normalizeDateTime(record?.approvedAt),
      postedAt: normalizeDateTime(record?.postedAt),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/count-adjustments${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/count-adjustments/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createFromPlan(planId) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/count-adjustments/from-plan/${planId}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async submit(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/count-adjustments/${id}/submit`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async approve(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/count-adjustments/${id}/approve`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async post(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/count-adjustments/${id}/post`);
    return this.normalizeRecord(this.unwrapData(response));
  }
}

export default StockAdjustmentService;