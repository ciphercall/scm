import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, normalizeSector, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";
import { normalizeReturnHistoryRows } from "@/utils/stockReturnDestinationUtils";

class QuarantineService extends ServiceBase {
  normalizeItem(item = {}) {
    const product = normalizeProduct(item);

    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      stockId: item?.stockId || item?.stock?.id || null,
      quantity: toNumber(item?.quantity, 0),
      unitCost: toNumber(item?.unitCost, 0),
      totalCost: toNumber(item?.totalCost, 0),
      batchNo: item?.batchNo || "",
      lotNo: item?.lotNo || "",
      serialNo: item?.serialNo || "",
      expiryDate: normalizeDate(item?.expiryDate),
      condition: item?.condition || "damaged",
      isTransferAble: item?.isTransferAble || "No",
      remarks: item?.remarks || "",
      productType: item?.productType || "",
      decision: item?.decision || "pending",
      decisionQty: toNumber(item?.decisionQty, 0),
      decisionRemarks: item?.decisionRemarks || "",
      decidedByName: normalizeName(item?.decider),
      decidedAt: normalizeDateTime(item?.decidedAt),
      // Stamped by the API: is this item already on a live (non-cancelled) transfer?
      transferred: Boolean(item?.transferred),
      transferId: item?.transferId || null,
      transferNo: item?.transferNo || "",
      transferStatus: item?.transferStatus || "",
    });
  }

  normalizeRecord(record = {}) {
    const sector = normalizeSector(record?.sector);
    const quarantineSector = normalizeSector(record?.quarantine_sector?.name);
    const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));
    const pendingItems = items.filter((item) => item.decision === "pending");
    const decidedItems = items.filter((item) => item.decision !== "pending");
    // Lines already posted back to stock (immediately when decided, or via
    // Return Clear Items) are in the history, not waiting to be returned.
    const returnedItemIds = new Set(
      this.normalizeList(record?.returnItems).map((row) => Number(row?.quarantineItemId)),
    );
    const totalItems = toNumber(record?.totalItems ?? record?.items_count, items.length);

    return {
      ...record,
      id: record?.id || null,
      code: record?.entryNo || `QRN-${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      quarantineSectorId: record?.quarantineSectorId || quarantineSector.id || null,
      quarantineSectorName: quarantineSector.name || "",
      entryDate: normalizeDate(record?.entryDate),
      source: record?.source || "other",
      sourceReference: record?.sourceReference || "",
      sourceDisplayName: record?.sourceDisplayName || record?.sourceReference || "",
      description: record?.description || "",
      remarks: record?.remarks || "",
      totalItems,
      totalQty: toNumber(record?.totalQty, items.reduce((sum, item) => sum + item.quantity, 0)),
      totalValue: toNumber(record?.totalValue, items.reduce((sum, item) => sum + item.totalCost, 0)),
      status: record?.status || "draft",
      reviewedByName: normalizeName(record?.reviewer),
      reviewedAt: normalizeDateTime(record?.reviewedAt),
      createdByName: normalizeName(record?.creator),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
      pendingItems,
      decidedItems,
      repairItems: decidedItems.filter((item) => item.decision === "repair"),
      scrapItems: decidedItems.filter((item) => item.decision === "scrap"),
      wastageItems: decidedItems.filter((item) => item.decision === "wastage"),
      returnItems: decidedItems.filter(
        (item) => item.decision === "return_to_stock" && !returnedItemIds.has(Number(item.id)),
      ),
      stockReturnHistory: normalizeReturnHistoryRows(record?.returnItems),
      replacementTransferSent: Boolean(
        record?.replacementTransferSent ??
          record?.replacement_transfer_sent ??
          false,
      ),
      canEdit: record?.status === "draft",
      canSubmit: record?.status === "draft" && totalItems > 0,
      canStartReview: record?.status === "pending_review",
      canDecide: record?.status === "under_review",
      canClose: record?.status === "decided" && pendingItems.length === 0,
      canCancel: !["closed", "cancelled"].includes(record?.status),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/quarantine${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id, params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/quarantine/${id}${this.buildQuery(params)}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/quarantine/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/quarantine/${id}`);
  }

  async addItem(entryId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${entryId}/items`, values);
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(entryId, itemId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/quarantine/${entryId}/items/${itemId}`, values);
    return this.normalizeItem(this.unwrapData(response) || { id: itemId, ...values });
  }

  // Flip Transferable (Yes/No) on an item after the entry has left draft.
  async setItemTransferable(entryId, itemId, isTransferAble) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/quarantine/${entryId}/items/${itemId}/transferable`,
      { isTransferAble },
    );
    return this.normalizeItem(this.unwrapData(response));
  }

  async removeItem(entryId, itemId) {
    return this.axios.delete(`${this.baseURL}/api/v2/quarantine/${entryId}/items/${itemId}`);
  }

  async syncItems(entryId, nextItems = [], currentItems = []) {
    const currentIds = new Set(currentItems.map((item) => item.id).filter(Boolean));
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        stockId: item.stockId ? Number(item.stockId) : null,
        quantity: Number(item.quantity),
        ...buildUomPayload(item),
        unitCost: Number(item.unitCost || 0),
        batchNo: item.batchNo || null,
        lotNo: item.lotNo || null,
        serialNo: item.serialNo || null,
        condition: item.condition || "damaged",
        isTransferAble: item.isTransferAble || "No",
        remarks: item.remarks || null,
        productType: item.productType || null,
      };

      if (item.id) {
        await this.updateItem(entryId, item.id, payload);
      } else {
        await this.addItem(entryId, payload);
      }
    }

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(entryId, item.id);
      }
    }
  }

  async submit(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${id}/submit`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async startReview(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${id}/start-review`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }
  

  async submitAndStartReview(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${id}/submit-and-start-review`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async decideItem(entryId, itemId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${entryId}/decide-item/${itemId}`, values);
    return this.unwrapData(response);
  }

  async returnToStock(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${id}/return-to-stock`, payload);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async getReturnHistory(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/quarantine/${id}/return-history`);
    return normalizeReturnHistoryRows(this.unwrapData(response)?.data || this.unwrapData(response) || []);
  }

  async close(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${id}/close`);
    return this.normalizeRecord(this.unwrapData(response) || { id, status: "closed" });
  }

  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quarantine/${id}/cancel`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }
}

export default QuarantineService;
