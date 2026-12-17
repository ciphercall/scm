import ServiceBase from "./ServiceBase";
import {
  normalizeDate,
  normalizeDateTime,
  normalizeName,
  normalizeProduct,
  normalizeSector,
  toNumber,
  unwrapPaginatedItems,
} from "./ScmBatch12Utils";

class DisposalService extends ServiceBase {
  normalizeItem(item = {}) {
    const product = normalizeProduct(item);

    return {
      ...item,
      id: item?.id || null,
      productId: product.id,
      productName: product.name,
      sectorId: item?.sectorId || item?.sector?.id || null,
      sectorName: item?.sector?.name || "",
      quantity: toNumber(item?.quantity, 0),
      uom: item?.uom || "",
      bookValue: toNumber(item?.bookValue, 0),
      recoveryValue: toNumber(item?.recoveryValue, 0),
      batchNo: item?.batchNo || "",
      remarks: item?.remarks || "",
    };
  }

  normalizeRecord(record = {}) {
    const sector = normalizeSector(record?.sector);
    const items = this.normalizeList(record?.items).map((item) =>
      this.normalizeItem(item),
    );
    // A disposal can span several sectors (record.sectorIds); keep the primary first.
    const primarySectorId = record?.sectorId || sector.id;
    const sectorIds = [
      ...new Set(
        [primarySectorId, ...(record?.sectorIds || [])]
          .filter(Boolean)
          .map(Number),
      ),
    ];

    return {
      ...record,
      id: record?.id || null,
      code: record?.disposalNo || `Disposal ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      sectorIds,
      sectorNames: record?.sectorNames?.length
        ? record.sectorNames
        : sector.name
          ? [sector.name]
          : [],
      wastageId: record?.wastageId || null,
      disposalDate: normalizeDate(record?.disposalDate),
      disposalMethod: record?.disposalMethod || "write_off",
      description: record?.description || "",
      disposedTo: record?.disposedTo || "",
      disposedToContact: record?.disposedToContact || "",
      invoiceNo: record?.invoiceNo || "",
      remarks: record?.remarks || "",
      totalItems: toNumber(record?.totalItems, items.length),
      totalQty: toNumber(
        record?.totalQty,
        items.reduce((sum, item) => sum + item.quantity, 0),
      ),
      originalValue: toNumber(
        record?.originalValue,
        items.reduce((sum, item) => sum + item.bookValue, 0),
      ),
      recoveryValue: toNumber(
        record?.recoveryValue,
        items.reduce((sum, item) => sum + item.recoveryValue, 0),
      ),
      lossValue: toNumber(record?.lossValue, 0),
      status: record?.status || "draft",
      createdByName: normalizeName(record?.creator),
      approvedByName: record?.approved_by
        ? normalizeName(record.approved_by)
        : "",
      completedByName: record?.completed_by
        ? normalizeName(record.completed_by)
        : "",
      approvedAt: normalizeDateTime(record?.approvedAt),
      completedAt: normalizeDateTime(record?.completedAt),
      // Raw audit timestamps, kept verbatim so print payloads can render them.
      createdAt: record?.createdAt || record?.created_at || "",
      updatedAt: record?.updatedAt || record?.updated_at || "",
      items,
      canEdit: record?.status === "draft",
      canSubmit: record?.status === "draft" && items.length > 0,
      canApprove: record?.status === "pending_approval",
      canStart: record?.status === "approved",
      canComplete: ["approved", "in_progress"].includes(record?.status),
      canCancel:
        record?.status !== "completed" && record?.status !== "cancelled",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) =>
      this.normalizeRecord(record),
    );
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/disposals${this.buildQuery(params)}`,
    );
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems(
      { ...payload, data: normalized },
      (value) => value,
    );
  }

  async getOne(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/disposals/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/disposals/${id}`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/disposals/${id}`);
  }

  async addItem(disposalId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals/${disposalId}/items`,
      values,
    );
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(disposalId, itemId, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/disposals/${disposalId}/items/${itemId}`,
      values,
    );
    return this.normalizeItem(
      this.unwrapData(response) || { id: itemId, ...values },
    );
  }

  async removeItem(disposalId, itemId) {
    return this.axios.delete(
      `${this.baseURL}/api/v2/disposals/${disposalId}/items/${itemId}`,
    );
  }

  async syncItems(disposalId, nextItems = [], currentItems = []) {
    const currentIds = new Set(
      currentItems.map((item) => item.id).filter(Boolean),
    );
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        wastageItemId: item.wastageItemId ? Number(item.wastageItemId) : null,
        sectorId: item.sectorId ? Number(item.sectorId) : null,
        quantity: Number(item.quantity),
        uom: item.uom || null,
        bookValue: Number(item.bookValue || 0),
        recoveryValue: Number(item.recoveryValue || 0),
        batchNo: item.batchNo || null,
        remarks: item.remarks || null,
      };

      if (item.id) {
        await this.updateItem(disposalId, item.id, payload);
      } else {
        await this.addItem(disposalId, payload);
      }
    }

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(disposalId, item.id);
      }
    }
  }

  async submit(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals/${id}/submit`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async approve(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals/${id}/approve`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async start(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals/${id}/start`,
    );
    return this.normalizeRecord(
      this.unwrapData(response) || { id, status: "in_progress" },
    );
  }

  async complete(id, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals/${id}/complete`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async cancel(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/disposals/${id}/cancel`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }
}

export default DisposalService;
