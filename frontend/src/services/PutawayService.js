import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNullableId(value) {
  if (value === "" || value === null || typeof value === "undefined") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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
function normalizePrintRecord(record = {}) {
  return {
    ...record,
    id: record?.id || null,
    documentType: record?.documentType || "",
    documentLabel: record?.documentLabel || "",
    documentId: record?.documentId || null,
    documentNumber: record?.documentNumber || "",
    companyId: record?.companyId || null,
    verificationCode: record?.verificationCode || "",
    barcodeValue: record?.barcodeValue || record?.verificationCode || "",
    barcodeFormat: record?.barcodeFormat || "code128",
    printedAt: record?.printedAt || "",
    printedById: record?.printedById || null,
    printedByName: record?.printedByName || "",
    snapshot: record?.snapshot || {},
    meta: record?.meta || {},
  };
}


function productName(product = {}) {
  return product?.productName || product?.name || product?.productCode || product?.id || "-";
}

function sectorName(sector = {}) {
  return sector?.name || sector?.sectorName || sector?.code || sector?.id || "";
}

function userName(user = {}) {
  return user?.name || user?.fullName || user?.username || user?.id || "-";
}

class PutawayService extends ServiceBase {
  normalizeItem(item = {}) {
    const quantity = toNumber(item?.quantity, 0);
    const putawayQty = toNumber(item?.putawayQty, 0);
    const suggestedSector = item?.suggestedSector || {};
    const actualSector = item?.actualSector || {};

    return {
      ...item,
      id: item?.id || null,
      grnItemId: item?.grnItemId || item?.grn_item_id || item?.grnItem?.id || null,
      qcInspectionId: item?.qcInspectionId || item?.qc_inspection_id || item?.qcInspection?.id || null,
      qcInspectionCode: item?.qcInspection?.inspectionNo || item?.qcInspection?.code || "",
      qcInspectionResult: item?.qcInspection?.result || "",
      productId: item?.productId || item?.product?.id || item?.grnItem?.productId || null,
      productName: item?.productName || productName(item?.product || item?.grnItem?.product),
      unitPrice: toNumber(item?.unitPrice ?? item?.grnItem?.unitPrice ?? item?.grn_item?.unitPrice, 0),
      totalAmount: toNumber(item?.totalAmount ?? item?.grnItem?.totalAmount ?? item?.grn_item?.totalAmount, 0),
      quantity,
      qty: putawayQty || quantity,
      putawayQty,
      remainingQty: Math.max(quantity - putawayQty, 0),
      uom: item?.uom || "",
      batchNo: item?.batchNo || "",
      lotNo: item?.lotNo || "",
      serialNo: item?.serialNo || "",
      expiryDate: normalizeDate(item?.expiryDate),
      suggestedSectorId: item?.suggestedSectorId || suggestedSector?.id || null,
      suggestedSectorName: sectorName(suggestedSector),
      actualSectorId: item?.actualSectorId || actualSector?.id || null,
      actualSectorName: sectorName(actualSector),
      status: item?.status || "pending",
      placed: item?.status === "completed",
      bin: sectorName(actualSector) || sectorName(suggestedSector),
      remarks: item?.remarks || item?.skipReason || "",
      skipReason: item?.skipReason || "",
    };
  }

  normalizeRecord(record = {}) {
    const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));
    const derivedTotalQty = items.reduce((sum, item) => sum + toNumber(item.quantity, 0), 0);
    const derivedTotalItems = items.length;
    const rawTotalQty = toNumber(record?.totalQty, 0);
    const rawTotalItems = toNumber(record?.totalItems ?? record?.itemsCount ?? record?.items_count ?? record?.relatedCounts?.items, 0);
    const totalQty = rawTotalQty > 0 ? rawTotalQty : derivedTotalQty;
    const totalItems = rawTotalItems > 0 ? rawTotalItems : derivedTotalItems;
    const completedItemsCount = toNumber(record?.completedItemsCount ?? record?.completed_items_count ?? record?.relatedCounts?.completedItems, items.filter((item) => item.status === "completed").length);
    const skippedItemsCount = toNumber(record?.skippedItemsCount ?? record?.skipped_items_count ?? record?.relatedCounts?.skippedItems, items.filter((item) => item.status === "skipped").length);
    const pendingItemsCount = Math.max(totalItems - completedItemsCount - skippedItemsCount, 0);
    const releasedQty = toNumber(record?.releasedQty ?? record?.released_qty, items.reduce((sum, item) => sum + toNumber(item.putawayQty, 0), 0));

    return {
      ...record,
      id: record?.id || null,
      code: record?.putawayNo || record?.code || "",
      putawayNo: record?.putawayNo || record?.code || "",
      grnId: record?.grnId || record?.grn?.id || null,
      grnRef: record?.grnRef || record?.grn?.grnNo || record?.grn?.code || "",
      companyId: record?.companyId || record?.company?.id || null,
      companyName: record?.companyName || record?.company?.nameEn || record?.company?.name || record?.grn?.companyName || record?.grn?.company?.name || "",
      sectorId: record?.sectorId || record?.sector?.id || null,
      sectorName: record?.sectorName || record?.sector?.name || "",
      date: normalizeDate(record?.putawayDate),
      putawayDate: normalizeDate(record?.putawayDate),
      totalItems,
      totalQty,
      releasedQty,
      completedItemsCount,
      skippedItemsCount,
      pendingItemsCount,
      progressPercent: totalItems > 0 ? Math.round(((completedItemsCount + skippedItemsCount) / totalItems) * 100) : 0,
      assignedTo: record?.assignedTo || record?.assignedToUser || null,
      assignedToName: record?.assignedToName || userName(record?.assignedTo || record?.assignedToUser || {}),
      completedByName: record?.completedByName || userName(record?.completedBy || record?.completedByUser || {}),
      completedAt: normalizeDateTime(record?.completedAt),
      status: record?.status || "pending",
      remarks: record?.remarks || "",
      location: record?.sectorName || record?.sector?.name || "",
      items,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  buildCreatePayload(values = {}) {
    return {
      grnId: toNullableId(values.grnId),
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      putawayDate: values.putawayDate,
      items: (values.items || []).map((item) => ({
        grnItemId: toNullableId(item.grnItemId),
        productId: toNullableId(item.productId),
        qcInspectionId: toNullableId(item.qcInspectionId),
        quantity: toNumber(item.quantity, 0),
        uom: item.uom || null,
        batchNo: item.batchNo || null,
        lotNo: item.lotNo || null,
        serialNo: item.serialNo || null,
        expiryDate: item.expiryDate || null,
      })),
    };
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/putaways${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getPending() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/putaways/pending`);
    return this.normalizeRecords(this.unwrapData(response));
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/putaways/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways`, this.buildCreatePayload(values));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createFromGrn(grnId) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/grn/${grnId}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async start(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/${id}/start`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async complete(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/${id}/complete`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/${id}/cancel`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async confirmItem(putawayId, itemId, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/${putawayId}/items/${itemId}/confirm`, {
      stockId: payload.stockId || null,
      productId: toNullableId(payload.productId),
      grnItemId: toNullableId(payload.grnItemId),
      qcInspectionId: toNullableId(payload.qcInspectionId),
      putwayId: toNullableId(putawayId),
      quantity: toNumber(payload.quantity, 0),
      putawayQty: toNumber(payload.putawayQty ?? payload.quantity, 0),
    });

    return this.normalizeItem(this.unwrapData(response));
  }

  async skipItem(putawayId, itemId, reason) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/${putawayId}/items/${itemId}/skip`, { reason });
    return this.normalizeItem(this.unwrapData(response));
  }

  async createSummaryPrintRecord(putawayIds = []) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/putaways/summary-print-records`, {
      putawayIds,
    });

    return normalizePrintRecord(this.unwrapData(response));
  }
}

export default PutawayService;