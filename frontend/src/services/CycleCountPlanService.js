import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeSector, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

function toNullableId(value) {
  const nextValue = Number(value);
  return Number.isFinite(nextValue) && nextValue > 0 ? nextValue : null;
}

function toNullableNumber(value) {
  if (value === "" || value === null || typeof value === "undefined") {
    return null;
  }

  const nextValue = Number(value);
  return Number.isFinite(nextValue) ? nextValue : null;
}

class CycleCountPlanService extends ServiceBase {
  normalizeRecord(record = {}) {
    const sector = normalizeSector(record?.sector);
    const totalItems = toNumber(record?.totalItems, 0);
    const countedItems = toNumber(record?.countedItems, 0);
    const varianceItems = toNumber(record?.varianceItems, 0);

    return {
      ...record,
      id: record?.id || null,
      code: record?.planNo || `Cycle Count ${record?.id || ""}`.trim(),
      name: record?.name || record?.planNo || "Cycle Count Plan",
      companyId: record?.companyId || null,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      countScope: record?.countScope || "full",
      frequency: record?.frequency || "one_time",
      scheduledDate: normalizeDate(record?.scheduledDate),
      startDate: normalizeDate(record?.startDate),
      endDate: normalizeDate(record?.endDate),
      preferredTime: record?.preferredTime || "",
      assignedTo: record?.assignedTo || null,
      assignedToName: normalizeName(record?.assignee),
      createdByName: normalizeName(record?.creator),
      approvedByName: normalizeName(record?.approvedBy),
      categoryId: record?.categoryId || null,
      abcClass: record?.abcClass || "",
      sampleSize: toNumber(record?.sampleSize, 0),
      expiryDays: toNumber(record?.expiryDays, 0),
      instructions: record?.instructions || "",
      remarks: record?.remarks || "",
      totalItems,
      countedItems,
      varianceItems,
      varianceValue: toNumber(record?.varianceValue, 0),
      status: record?.status || "draft",
      progress: totalItems > 0 ? Math.round((countedItems / totalItems) * 100) : 0,
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  buildPayload(payload = {}) {
    return {
      name: payload.name?.trim() || "",
      companyId: toNullableId(payload.companyId),
      sectorId: toNullableId(payload.sectorId),
      countScope: payload.countScope || "full",
      categoryId: toNullableId(payload.categoryId),
      abcClass: payload.abcClass || null,
      sampleSize: toNullableNumber(payload.sampleSize),
      expiryDays: toNullableNumber(payload.expiryDays),
      frequency: payload.frequency || "one_time",
      scheduledDate: payload.scheduledDate || null,
      preferredTime: payload.preferredTime || null,
      assignedTo: toNullableId(payload.assignedTo),
      instructions: payload.instructions?.trim() || null,
      remarks: payload.remarks?.trim() || null,
    };
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-count-plans${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-count-plans/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans`, this.buildPayload(payload));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, payload) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/cycle-count-plans/${id}`, this.buildPayload(payload));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/cycle-count-plans/${id}`);
  }

  async generateItems(id) {
    return this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans/${id}/generate-items`);
  }

  async start(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans/${id}/start`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async complete(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans/${id}/complete`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async approve(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans/${id}/approve`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans/${id}/cancel`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getProgress(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-count-plans/${id}/progress`);
    return response?.data || {};
  }

  async getVarianceSummary(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/cycle-count-plans/${id}/variance-summary`);
    return this.unwrapData(response) || {};
  }

  async createAdjustment(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/cycle-count-plans/${id}/create-adjustment`);
    return this.unwrapData(response);
  }
}

export default CycleCountPlanService;