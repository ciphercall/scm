import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, normalizeSector, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

const WORK_ORDER_STATUS = Object.freeze({
  draft: "draft",
  pendingApproval: "pending_approval",
  approved: "approved",
  released: "released",
  materialsAllocated: "materials_allocated",
  inProgress: "in_progress",
  onHold: "on_hold",
  completed: "completed",
  closed: "closed",
  cancelled: "cancelled",
});

function fallbackLabel(prefix, id) {
  return id ? `${prefix} #${id}` : "-";
}

class WorkOrderService extends ServiceBase {
  normalizeStatus(status) {
    return status || WORK_ORDER_STATUS.draft;
  }

  normalizeItem(item = {}) {
    const product = normalizeProduct(item?.product || item);
    const sector = normalizeSector(item?.sector);

    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      productId: item?.productId || product.id,
      productName: product.name !== "-" ? product.name : fallbackLabel("Product", item?.productId || product.id),
      requiredQty: toNumber(item?.requiredQty ?? item?.quantity, 0),
      allocatedQty: toNumber(item?.allocatedQty, 0),
      issuedQty: toNumber(item?.issuedQty, 0),
      consumedQty: toNumber(item?.consumedQty, 0),
      returnedQty: toNumber(item?.returnedQty, 0),
      scrapQty: toNumber(item?.scrapQty, 0),
      status: this.normalizeStatus(item?.status),
      sectorId: item?.sectorId || sector.id,
      sectorName: sector.name,
      sectorCode: sector.code ?? "",
      remarks: item?.remarks || "",
      isExtraItem: Boolean(item?.isExtraItem),
      extraItemReason: item?.extraItemReason || "",
    });
  }

  normalizeRecord(record = {}) {
    const product = normalizeProduct(record?.product || record);
    const sector = normalizeSector(record?.sector);
    const bom = record?.bom || {};
    const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));
    const plannedQty = toNumber(record?.plannedQty, 0);
    const completedQty = toNumber(record?.completedQty, 0);
    const progress = plannedQty > 0 ? Math.min(100, Math.round((completedQty / plannedQty) * 100)) : 0;
    // totalEstimatedCost is stored per BOM batch (outputQty), so the estimated
    // per-unit cost divides by bom.outputQty; fall back to plannedQty when the
    // BOM relation is missing.
    const totalEstimatedCost = toNumber(record?.totalEstimatedCost, 0);
    const totalActualCost = toNumber(record?.totalActualCost, 0);
    const bomOutputQty = toNumber(record?.bom?.outputQty ?? record?.bom?.output_qty, 0);
    const estimatedUnitCost = bomOutputQty > 0
      ? totalEstimatedCost / bomOutputQty
      : (plannedQty > 0 ? totalEstimatedCost / plannedQty : 0);
    const actualUnitCost = completedQty > 0 ? totalActualCost / completedQty : 0;

    return withNormalizedUom({
      ...record,
      id: record?.id || null,
      code: record?.workOrderNo || `Work Order ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name !== "-" ? sector.name : fallbackLabel("Sector", record?.sectorId || sector.id),
      sectorCode: sector.code ?? "",
      bomId: record?.bomId || bom?.id || null,
      bomCode: bom?.bomNo || fallbackLabel("BOM", record?.bomId || bom?.id),
      productId: record?.productId || product.id,
      productName: product.name !== "-" ? product.name : fallbackLabel("Product", record?.productId || product.id),
      plannedQty,
      completedQty,
      producedQty: completedQty,
      actualQty: completedQty,
      rejectedQty: toNumber(record?.rejectedQty ?? record?.rejected_qty, 0),
      scrapQty: toNumber(record?.scrapQty, 0),
      plannedStartDate: normalizeDate(record?.plannedStartDate),
      plannedEndDate: normalizeDate(record?.plannedEndDate),
      actualStartDate: normalizeDate(record?.actualStartDate),
      actualEndDate: normalizeDate(record?.actualEndDate),
      priority: record?.priority || "normal",
      productionType: record?.productionType || "",
      uom: record?.uom || "",
      status: this.normalizeStatus(record?.status),
      instructions: record?.instructions || "",
      remarks: record?.remarks || "",
      assignedToName: normalizeName(record?.assignedTo),
      supervisorName: normalizeName(record?.supervisor),
      createdByName: normalizeName(record?.creator),
      approvedByName: normalizeName(record?.approvedBy),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
      progress,
      totalEstimatedCost,
      totalActualCost,
      estimatedUnitCost,
      actualUnitCost,
      unitCost: actualUnitCost > 0 ? actualUnitCost : estimatedUnitCost,
      unitCostBasis: actualUnitCost > 0 ? "actual" : "estimated",
      localStockAssigned: Boolean(record?.localStockAssigned),
      localStock: record?.localStock || null,
    });
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/work-orders${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const [recordResponse, itemsResponse] = await Promise.all([
      this.axios.get(`${this.baseURL}/api/v2/work-orders/${id}`),
      this.axios.get(`${this.baseURL}/api/v2/work-orders/${id}/items`),
    ]);

    const record = this.unwrapData(recordResponse) || {};
    const items = this.normalizeList(this.unwrapData(itemsResponse)).map((item) => this.normalizeItem(item));
    return this.normalizeRecord({ ...record, items });
  }

  async createDraft(payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders`, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createFromBom(bomId, payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/from-bom/${bomId}`, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, payload) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/work-orders/${id}`, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async submit(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/submit`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async approve(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/approve`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async release(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/release`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async allocateMaterials(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/allocate-materials`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async releaseMaterials(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/release-materials`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async start(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/start`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async hold(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/hold`, {
      reason: payload?.reason || payload?.remarks || "",
    });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async resume(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/resume`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async consumeMaterials(id, items) {
    const normalizedItems = this.normalizeMaterialMutationItems(items);
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/consume-materials`, {
      items: normalizedItems,
    });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async returnMaterials(id, items) {
    const normalizedItems = this.normalizeMaterialMutationItems(items);
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/return-materials`, {
      items: normalizedItems,
    });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async complete(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/complete`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async close(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/close`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${id}/cancel`, {
      reason: payload?.reason || payload?.remarks || "",
    });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getOutputs(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/work-orders/${id}/outputs`);
    return this.normalizeList(this.unwrapData(response));
  }

  async getOutputCostPreview(workOrderId, params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/work-orders/${workOrderId}/output-cost-preview${this.buildQuery(params)}`
    );
    return this.unwrapData(response);
  }

   async updatePriority(id, data) {
  try {
   
    const url = `${this.baseURL}/api/v2/work-orders/${id}/priority`;
    const res = await this.axios.post(url, data); 
    return res?.data;
  } catch (err) {
    throw err;
  }
}

  normalizeMaterialMutationItems(items = []) {
    return this.normalizeList(items).map((item) => ({
      itemId: Number(item?.itemId ?? item?.id),
      qty: Number(item?.qty ?? item?.quantity ?? 0),
    }));
  }

  async updateItem(workOrderId, itemId, payload = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/work-orders/${workOrderId}/items/${itemId}`, payload);
    return this.normalizeItem(this.unwrapData(response));
  }

  async addItem(workOrderId, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${workOrderId}/items`, payload);
    return this.normalizeItem(this.unwrapData(response));
  }

  async getLocalStock(workOrderId) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/work-orders/${workOrderId}/local-stock`);
    return this.unwrapData(response) || { localStockAssigned: false, items: [] };
  }

  async getLocalStockLeftovers(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/work-orders/reports/local-stock-leftovers${this.buildQuery(params)}`
    );
    return this.normalizeList(this.unwrapData(response));
  }

  async topUpLocalStock(workOrderId, items = [], sectorId = null) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/work-orders/${workOrderId}/local-stock/top-up`, {
      items,
      sectorId,
    });
    return this.unwrapData(response);
  }

  async returnUnusedLocalStock(workOrderId) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/work-orders/${workOrderId}/local-stock/return-unused`
    );
    return this.unwrapData(response);
  }

  async requestLocalStockMaterials(workOrderId, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/work-orders/${workOrderId}/local-stock/request-materials`,
      payload
    );
    return this.unwrapData(response);
  }
}

export default WorkOrderService;