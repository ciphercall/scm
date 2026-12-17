import ServiceBase from "./ServiceBase";
import { resolveStockReceiveProgress } from "@/utils/stockReceiveProgress";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readFirst(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }
  return null;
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

function normalizeName(value, fallback = "-") {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  const firstName = value?.first_name || value?.firstName || "";
  const lastName = value?.last_name || value?.lastName || "";
  const fullName = `${firstName} ${lastName}`.trim();

  return (
    value?.name || value?.full_name || fullName || value?.email || fallback
  );
}

function resolveQty(flat, nested) {
  const flatNum = Number(flat);
  if (Number.isFinite(flatNum) && flatNum !== 0) {
    return flatNum;
  }

  const nestedNum = Number(nested);
  if (Number.isFinite(nestedNum)) {
    return nestedNum;
  }

  return Number.isFinite(flatNum) ? flatNum : 0;
}

function normalizeProduct(item = {}) {
  const product =
    item?.product && typeof item.product === "object" ? item.product : null;
  return {
    id: toNumber(item?.productId || product?.id, 0),
    code: String(
      readFirst(
        item?.productCode,
        product?.productId,
        product?.code,
        product?.productCode,
        "",
      ),
    ),
    name: String(
      readFirst(
        item?.productName,
        product?.productName,
        product?.name,
        "Unknown Product",
      ),
    ),
  };
}

export default class StockReceiveService extends ServiceBase {
  /**
   * Normalize an API response object into a structured StockReceive entity
   */
  normalize(raw = {}) {
    if (!raw) return null;

    const id = toNumber(raw.id, 0);
    const invoiceNo = readFirst(raw.invoiceNo, raw.invoice?.no);
    const invoiceDate = normalizeDate(
      readFirst(raw.invoiceDate, raw.invoice?.date),
    );

    // Relations
    const transfer = raw.transfer || {};
    const sourceSector =
      raw.sourceSector || raw.source_sector || raw.transferFromSector || {};
    const destinationStoreObj =
      (raw.destinationStore &&
        typeof raw.destinationStore === "object" &&
        raw.destinationStore) ||
      (raw.store && typeof raw.store === "object" && raw.store) ||
      {};

    // Audit Users
    const receiverHead = raw.receiverHead || {};

    // Map associated items/details array if present
    const rawItems = Array.isArray(raw.items)
      ? raw.items
      : Array.isArray(raw.details)
        ? raw.details
        : [];
    const items = rawItems.map((item) => this.normalizeItem(item));

    // Summarize quantities and valuations safely
    const transferredQty = toNumber(
      readFirst(
        raw.totals?.transferredQty,
        raw.transferredQty,
        items.reduce((sum, i) => sum + i.quantities.transferred, 0),
      ),
      0,
    );
    const receivedQty = toNumber(
      readFirst(
        raw.totals?.receivedQty,
        raw.totalQty,
        raw.receivedQty,
        items.reduce((sum, i) => sum + i.quantities.received, 0),
      ),
      0,
    );
    const deviationQty = toNumber(
      readFirst(
        raw.totals?.deviationQty,
        raw.deviationQty,
        items.reduce((sum, i) => sum + i.quantities.deviation, 0),
      ),
      0,
    );
    const totalCost = toNumber(
      readFirst(
        raw.totals?.totalCost,
        raw.totalValue,
        raw.totalCost,
        items.reduce((sum, i) => sum + i.valuation.totalCost, 0),
      ),
      0,
    );

    const status = String(raw.status || "draft").toLowerCase();
    const progress = resolveStockReceiveProgress({
      status,
      transferredQty,
      receivedQty,
    });

    return {
      id,
      status,
      remark: String(raw.remark || ""),
      invoice: {
        no: invoiceNo,
        date: invoiceDate,
      },
      transfer: {
        id: toNumber(raw.transferId || transfer.id, 0),
        transferNo: String(transfer.transferNo || ""),
      },
      sourceSector: {
        id: toNumber(sourceSector.id, 0),
        name: sourceSector.name || "-",
      },
      transferNo: transfer.transferNo || "",

      createdByName: normalizeName(
        readFirst(raw.creator, raw.audit?.createdBy),
      ),

      approvedBy: toNumber(raw.approvedBy, null),
      approvedByName: normalizeName(
        readFirst(raw.approver, raw.audit?.approvedBy),
      ),

      labourBill: toNumber(raw.labourBill, 0),

      invoiceNo,
      invoiceDate,

      destinationStore: {
        id: toNumber(readFirst(destinationStoreObj.id, raw.receiveStore), 0),
        name: String(destinationStoreObj.name || "-"),
      },
      receiverHead: {
        id: toNumber(raw.receiveHead || receiverHead.id, 0),
        name: normalizeName(receiverHead),
      },
      labour: {
        unloadBy: toNumber(raw.unloadBy, null),
        labourId: toNumber(raw.labourId, null),
        labourBill: toNumber(raw.labourBill, 0),
        isLabourBill: Boolean(raw.isLabourBill),
        billingHead: toNumber(raw.billingHead, null),
      },
      totals: {
        transferredQty,
        receivedQty,
        deviationQty,
        totalCost,
      },
      totalItems: items.length,

      dispatchedQtyTotal: transferredQty,
      transferredQtyTotal: transferredQty,
      receivedQtyTotal: receivedQty,
      deviationQtyTotal: deviationQty,
      ...progress,

      totalValue: totalCost,
      transferId: toNumber(raw.transferId || transfer.id, 0),

      receiveSectorId: toNumber(
        raw.receiveSectorId || raw.receiveSector?.id || raw.destinationSectorId,
        0,
      ),

      unloadBy: toNumber(raw.unloadBy, null),

      labourId: toNumber(raw.labourId, null),

      isLabourBill: Boolean(raw.isLabourBill),

      billingHead: toNumber(raw.billingHead, null),

      remarks: String(raw.remark || raw.remarks || ""),
      audit: {
        createdBy: normalizeName(
          readFirst(raw.creator, raw.audit?.createdBy),
          "System",
        ),
        approvedBy: normalizeName(
          readFirst(raw.approver, raw.audit?.approvedBy),
        ),
        createdAt: normalizeDateTime(
          readFirst(raw.audit?.createdAt, raw.created_at),
        ),
        updatedAt: normalizeDateTime(
          readFirst(raw.audit?.updatedAt, raw.updated_at),
        ),
        deletedAt: normalizeDateTime(raw.deleted_at),
      },
      items,
    };
  }

  /**
   * Normalize an individual detail line item within a receive document
   */
  normalizeItem(item = {}) {
    const product = normalizeProduct(item);
    const transferred = resolveQty(
      item.transferQty,
      item.quantities?.transferred,
    );
    const received = resolveQty(item.receiveQty, item.quantities?.received);
    const deviation =
      resolveQty(item.deviationQty, item.quantities?.deviation) ??
      received - transferred;
    const unitCost = toNumber(item.unitCost ?? item.valuation?.unitCost, 0);
    const totalCost = toNumber(
      item.totalCost ?? item.valuation?.totalCost,
      received * unitCost,
    );

    return {
      id: toNumber(item.id, 0),

      productId: product.id,
      transferItemId: item.transferItemId ?? null,
      productCode: product.code,
      productName: product.name,

      transferQty: transferred,
      receiveQty: received,
      deviationQty: deviation,
      quantities: {
        transferred,
        received,
        deviation,
      },

      unitCost,
      totalCost,
      uomId: item.uomId ?? null,
      uomName: item.unit?.name ?? item.uomName ?? null,
      baseQuantity: toNumber(item.baseQuantity, received),
      conversionFactor: toNumber(item.conversionFactor, 1),
      batchNo: item.batchNo,
      lotNo: item.lotNo,
      expiredDate: normalizeDate(item.expiredDate),

      quantities: {
        transferred,
        received,
        deviation,
      },

      valuation: {
        unitCost,
        totalCost,
      },

      status: String(item.status || "pending").toLowerCase(),
    };
  }

  /**
   * Get paginated index of Stock Receives
   */
  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-receives`,
      { params },
    );
    if (response?.data?.data && Array.isArray(response.data.data)) {
      response.data.data = response.data.data.map((item) =>
        this.normalize(item),
      );
    }
    return response;
  }

  /**
   * Get single Stock Receive details
   */
  async getOne(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-receives/${id}`,
    );

    const record = response?.data?.data || response?.data;

    return this.normalize(record);
  }

  /**
   * Retrieve standalone line details for expandable row states
   */
  async getDetails(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-receives/${id}`,
    );
    const normalizedData = this.normalize(response?.data);
    return {
      data: {
        items: normalizedData?.items || [],
      },
    };
  }

  /**
   * Create a new Stock Receive Header Record
   */
  async create(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock-receives`,
      values,
    );
    if (response?.data?.data) {
      response.data.data = this.normalize(response.data.data);
    }
    return response;
  }

  /**
   * Update an existing Stock Receive Header Record
   */
  async update(id, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/stock-receives/${id}`,
      values,
    );
    if (response?.data?.data) {
      response.data.data = this.normalize(response.data.data);
    }
    return response;
  }

  /**
   * Delete a Stock Receive entry
   */
  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/stock-receives/${id}`);
  }

  /**
   * Append a single product detail line to the receive draft
   */
  async addDetail(receiveId, itemValues = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock-receives/${receiveId}/details`,
      itemValues,
    );
    if (response?.data?.data) {
      response.data.data = this.normalizeItem(response.data.data);
    }
    return response;
  }

  /**
   * Modify a specific detail row's properties
   */
  async updateDetail(receiveId, detailId, itemValues = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/stock-receives/${receiveId}/details/${detailId}`,
      itemValues,
    );
    if (response?.data?.data) {
      response.data.data = this.normalizeItem(response.data.data);
    }
    return response;
  }

  /**
   * Drop a physical detail row from the receiving spreadsheet
   */
  async removeDetail(receiveId, detailId) {
    return this.axios.delete(
      `${this.baseURL}/api/v2/stock-receives/${receiveId}/details/${detailId}`,
    );
  }

  /**
   * Sync all receive detail lines
   */
  async syncItems(receiveId, items = [], existingItems = []) {
    const existingMap = new Map(
      existingItems.map((item) => [Number(item.id), item]),
    );

    const incomingIds = items
      .filter((item) => item.id)
      .map((item) => Number(item.id));

    // Delete removed items
    for (const existing of existingItems) {
      if (existing.id && !incomingIds.includes(Number(existing.id))) {
        await this.removeDetail(receiveId, existing.id);
      }
    }

    // Create or update items
    for (const item of items) {
      const payload = {
        productId: item.productId,
        transferItemId: item.transferItemId ?? null,
        receiveQty: item.receiveQty,
        uomId: item.uomId || null,
        unitCost: item.unitCost,
        batchNo: item.batchNo || null,
        lotNo: item.lotNo || null,
        expiredDate: item.expiredDate || null,
        note: item.note || null,
      };

      if (item.id && existingMap.has(Number(item.id))) {
        await this.updateDetail(receiveId, item.id, payload);
      } else {
        await this.addDetail(receiveId, payload);
      }
    }

    return true;
  }

  /**
   * Submit draft receive sheet to the verification pipeline
   */
  async submit(id) {
    return this.axios.post(
      `${this.baseURL}/api/v2/stock-receives/${id}/submit`,
    );
  }

  /**
   * Approve/Post validated receipt values directly to the store inventory
   */
  // async approve(id) {
  //   return this.axios.post(
  //     `${this.baseURL}/api/v2/stock-receives/${id}/approve`,
  //   );
  // }

  async approve(id, payload = {}) {
    return this.axios.post(
      `${this.baseURL}/api/v2/stock-receives/${id}/approve`,
      {
        returnRemainder: Boolean(payload?.returnRemainder),
        acknowledgePartial: Boolean(payload?.acknowledgePartial),
      },
    );
  }
}
