import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";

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

function vendorName(vendor = {}) {
  return (
    vendor?.display_name ||
    vendor?.legal_name ||
    vendor?.vendor_code ||
    vendor?.tradeName ||
    vendor?.name ||
    vendor?.id ||
    "-"
  );
}

function productName(product = {}) {
  return (
    product?.productName ||
    product?.name ||
    product?.productCode ||
    product?.productId ||
    product?.id ||
    "-"
  );
}

function userName(user = {}) {
  return user?.name || user?.fullName || user?.username || user?.id || "-";
}

function normalizeStatus(status) {
  return status || "draft";
}

function normalizePrintRecord(record = {}) {
  return {
    ...record,
    id: record?.id || null,
    documentType: record?.documentType || "grn",
    documentLabel: record?.documentLabel || "Goods Receipt Note",
    documentId: record?.documentId || null,
    documentNumber: record?.documentNumber || "",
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

function firstNonEmpty(...values) {
  const found = values.find(
    (value) =>
      value !== null &&
      typeof value !== "undefined" &&
      String(value).trim() !== "",
  );
  return typeof found === "undefined" ? "" : String(found);
}

function deriveQcReference(record = {}) {
  const inspectionCandidates = Array.isArray(record?.qcInspections)
    ? record.qcInspections
    : Array.isArray(record?.qcInspection)
      ? record.qcInspection
      : [record?.qcInspection].filter(Boolean);

  const nestedInspection = inspectionCandidates[0] || {};

  return firstNonEmpty(
    record?.grnRef,
    record?.qcRef,
    record?.qcReference,
    record?.qc_reference,
    record?.qcInspectionRef,
    record?.qc_inspection_ref,
    record?.qcInspectionNo,
    record?.qc_inspection_no,
    record?.inspectionNo,
    record?.inspection_no,
    nestedInspection?.inspectionNo,
    nestedInspection?.inspection_no,
    nestedInspection?.code,
    nestedInspection?.referenceNo,
    nestedInspection?.reference_no,
    nestedInspection?.qcRef,
    nestedInspection?.qcReference,
    nestedInspection?.qc_reference,
    nestedInspection?.grnRef,
    nestedInspection?.grn_reference,
    record?.qcInspectionId ? `QC-${record.qcInspectionId}` : "",
  );
}

class GrnService extends ServiceBase {
  normalizeItem(item = {}) {
    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      poItemId: item?.poItemId || item?.po_item_id || null,
      productId: item?.productId || item?.product?.id || null,
      weightScaleId: toNullableId(item?.weightScaleId || item?.weight_scale_id),
      productName: item?.productName || productName(item?.product),
      orderedQty: toNumber(item?.orderedQty, 0),
      previouslyReceivedQty: toNumber(item?.previouslyReceivedQty, 0),
      receivedQty: toNumber(item?.receivedQty ?? item?.receivedQuantity, 0),
      acceptedQty: toNumber(item?.acceptedQty ?? item?.accepted_qty, 0),
      rejectedQty: toNumber(item?.rejectedQty ?? item?.rejected_qty, 0),
      pendingQcQty: toNumber(item?.pendingQcQty ?? item?.pending_qc_qty, 0),
      adjustedQty: toNumber(item?.adjustedQty ?? item?.adjusted_qty, 0),
      stockPostedQty: toNumber(
        item?.stockPostedQty ?? item?.stock_posted_qty,
        0,
      ),
      unitPrice: toNumber(item?.unitPrice, 0),
      poPrice: toNumber(item?.poPrice ?? item?.poItem?.unitPrice, 0),
      totalAmount: toNumber(item?.totalAmount, 0),
      batchNo: item?.batchNo || "",
      lotNo: item?.lotNo || "",
      serialNo: item?.serialNo || "",
      manufactureDate: normalizeDate(item?.manufactureDate),
      expiryDate: normalizeDate(item?.expiryDate),
      rejectionReason: item?.rejectionReason || "",
      remarks: item?.remarks || "",
      status: item?.status || "received",
    });
  }

  normalizeRecord(record = {}) {
    const normalizedStatus = normalizeStatus(record?.status);
    const qcReference = deriveQcReference(record);

    return {
      ...record,
      code: record?.grnNo || record?.code || "",
      poId: record?.poId || record?.purchaseOrder?.id || null,
      poRef:
        record?.poRef ||
        record?.purchaseOrder?.poNo ||
        record?.purchaseOrder?.code ||
        "",
      poDate: normalizeDate(record?.purchaseOrder?.poDate || record?.poDate),
      vendorId: record?.vendorId || record?.vendor?.id || null,
      vendorName: record?.vendorName || vendorName(record?.vendor),
      companyId: record?.companyId || record?.company?.id || null,
      companyName: record?.companyName || record?.company?.name || "",
      sectorId: record?.sectorId || record?.sector?.id || null,
      sectorName: record?.sectorName || record?.sector?.name || "",
      grnDate: normalizeDate(record?.grnDate),
      receivedDate: normalizeDate(record?.grnDate),
      note: record?.note || "",
      parentGrnId: record?.parentGrnId ?? null,
      chunkSequence: record?.chunkSequence ?? null,
      chunksCount: toNumber(record?.chunksCount ?? record?.chunks_count, 0),
      isParent: record?.isParent ?? record?.parentGrnId == null,
      qcChunkLogId: record?.qcChunkLogId ?? null,
      qcChunkLog: record?.qcChunkLog || null,
      unloadBy: record?.unloadBy || record?.unload_by || "", // Added normalization field
      unloadById: toNullableId(record?.unloadById || record?.unload_by_id), // Added normalization field
      unloadBill: toNumber(record?.unloadBill || record?.unload_bill, 0), // Added normalization field
      chunks: Array.isArray(record?.chunks)
        ? this.normalizeList(record.chunks).map((chunk) =>
            this.normalizeRecord(chunk),
          )
        : [],
      status: normalizedStatus,
      rawStatus: record?.status || normalizedStatus,
      requiresQc: Boolean(record?.requiresQc),
      totalItems: toNumber(
        record?.totalItems ??
          record?.itemsCount ??
          record?.relatedCounts?.items,
        this.normalizeList(record?.items).length,
      ),
      totalReceivedQty: toNumber(record?.totalReceivedQty, 0),
      totalAcceptedQty: toNumber(record?.totalAcceptedQty, 0),
      totalRejectedQty: toNumber(record?.totalRejectedQty, 0),
      totalPendingQcQty: toNumber(record?.totalPendingQcQty, 0),
      receivedBy: record?.receivedByUser || record?.receivedBy || null,
      receivedByName: userName(
        record?.receivedByUser || record?.receivedBy || {},
      ),
      verifiedBy: record?.verifiedByUser || record?.verifiedBy || null,
      verifiedByName: userName(
        record?.verifiedByUser || record?.verifiedBy || {},
      ),
      adjustedAt: record?.adjustedAt || record?.adjusted_at || "",
      stockPostedAt: record?.stockPostedAt || record?.stock_posted_at || "",
      grnRef: qcReference,
      items: this.normalizeList(record?.items).map((item) =>
        this.normalizeItem(item),
      ),
      supplierInvoiceId:
        record?.supplierInvoiceId || record?.supplierInvoice?.id || null,
      supplierInvoiceNo:
        record?.supplierInvoiceNo || record?.supplierInvoice?.invoiceNo || "",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeRecord(entry),
    );
  }

  buildPayload(values = {}) {
    const payload = {
      poId: toNullableId(values.poId),
      vendorId: toNullableId(values.vendorId),
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      grnDate: values.grnDate,
      requiresQc: Boolean(values.requiresQc),
      note: values.note || null,
    };

    // Only include unload keys when callers provide them so a partial update
    // (e.g. note-only) cannot wipe unloadBy / unloadById / unloadBill to null.
    if (Object.prototype.hasOwnProperty.call(values, "unloadBy")) {
      payload.unloadBy = values.unloadBy || null;
    }
    if (Object.prototype.hasOwnProperty.call(values, "unloadById")) {
      payload.unloadById = toNullableId(values.unloadById);
    }
    if (Object.prototype.hasOwnProperty.call(values, "unloadBill")) {
      payload.unloadBill = toNumber(values.unloadBill, 0);
    }

    return payload;
  }

  // Full payload for CREATING an item (addItem) — structural fields are
  // required here since there's no existing row to fall back on.
  buildItemPayload(item = {}) {
    return {
      poItemId: toNullableId(item.poItemId),
      productId: toNullableId(item.productId),
      weightScaleId: toNullableId(item.weightScaleId), // Added payload mapping
      orderedQty: toNumber(item.orderedQty, 0),
      receivedQty: toNumber(item.receivedQty, 0),
      unitPrice: toNumber(item.unitPrice, 0),
      ...buildUomPayload(item),
      batchNo: item.batchNo || null,
      expiryDate: item.expiryDate || null,
      remarks: item.remarks || null,
    };
  }

  // Partial payload for CORRECTING an existing item (updateItem). Only
  // includes keys the caller actually passed, so a correction modal that
  // edits e.g. just expiryDate/remarks can never null out poItemId,
  // productId, orderedQty, receivedQty, or unitPrice on the existing row.
  // Mirrors the hasOwnProperty guard pattern used in buildPayload() above.
  buildItemUpdatePayload(item = {}) {
    const payload = {};

    if (Object.prototype.hasOwnProperty.call(item, "acceptedQty")) {
      payload.acceptedQty = toNumber(item.acceptedQty, 0);
    }
    if (Object.prototype.hasOwnProperty.call(item, "rejectedQty")) {
      payload.rejectedQty = toNumber(item.rejectedQty, 0);
    }
    if (Object.prototype.hasOwnProperty.call(item, "batchNo")) {
      payload.batchNo = item.batchNo || null;
    }
    if (Object.prototype.hasOwnProperty.call(item, "lotNo")) {
      payload.lotNo = item.lotNo || null;
    }
    if (Object.prototype.hasOwnProperty.call(item, "serialNo")) {
      payload.serialNo = item.serialNo || null;
    }
    if (Object.prototype.hasOwnProperty.call(item, "expiryDate")) {
      payload.expiryDate = item.expiryDate || null;
    }
    if (Object.prototype.hasOwnProperty.call(item, "remarks")) {
      payload.remarks = item.remarks || null;
    }

    return payload;
  }

  async getAll(params = {}) {
    const query = {
      ...params,
      per_page: params.per_page || params.limit || 1000,
    };
    delete query.limit;

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/grn${this.buildQuery(query)}`,
    );
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/grn/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async listChunks(parentGrnId, params = {}) {
    return this.getAll({ ...params, parentGrnId, withItems: true });
  }

  async create(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn`,
      this.buildPayload(values),
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getDeliveryContext(poId, sectorId) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/grn/purchase-orders/${poId}/sectors/${sectorId}/delivery-context`,
    );
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  async getUnprocessedSummary(vendorId, options = {}) {
    const params = { vendorId: toNullableId(vendorId) };
    if (toNullableId(options?.currentInvoiceId) !== null) {
      params.currentInvoiceId = toNullableId(options.currentInvoiceId);
    }

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/grn/unprocessed-summary${this.buildQuery(params)}`,
    );
    const data = this.unwrapData(response) ?? response?.data ?? null;

    const grns = this.normalizeList(data?.grns || []);
    return {
      count: toNumber(data?.count, 0),
      total: toNumber(data?.total, 0),
      grns: grns.map((grn) => ({
        id: grn?.id || null,
        grnNo: grn?.grnNo || grn?.grn_no || grn?.code || "",
        grnDate: grn?.grnDate || grn?.grn_date || "",
        total: toNumber(grn?.total, 0),
        itemCount: toNumber(grn?.itemCount ?? grn?.item_count, 0),
      })),
    };
  }

  async createFromQc(poId, overrides = {}) {
    const body = {};

    const sectorId = toNullableId(overrides?.sectorId);
    if (sectorId !== null) {
      body.sectorId = sectorId;
    }

    if (overrides?.unloadBy) body.unloadBy = overrides.unloadBy;
    const unloadById = toNullableId(overrides?.unloadById);
    if (unloadById !== null) body.unloadById = unloadById;
    if (overrides?.unloadBill != null)
      body.unloadBill = Number(overrides.unloadBill) || 0;
    // if (overrides?.weightScaleId) body.weightScaleId = toNullableId(overrides.weightScaleId);

    if (Array.isArray(overrides?.items) && overrides.items.length > 0) {
      body.items = overrides.items
        .map((item) => {
          const poItemId = toNullableId(item?.poItemId);
          if (poItemId === null) return null;
          const payload = {
            poItemId,
            acceptedQty: toNumber(item?.acceptedQty, 0),
          };
          const expiryDate = normalizeDate(item?.expiryDate);
          if (expiryDate) {
            payload.expiryDate = expiryDate;
          }
          return payload;
        })
        .filter(Boolean);
      if (body.items.length === 0) {
        delete body.items;
      }
    }

    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/from-qc/${poId}`,
      body,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createFromPassedQc(values = {}) {
    const { poId, sectorId, items } = values || {};
    return this.createFromQc(poId, { sectorId, items });
  }

  canGenerateSupplierInvoice(record = {}) {
    return !this.getSupplierInvoiceEligibilityIssue(record);
  }

  getSupplierInvoiceEligibilityIssue(record = {}) {
    const status = String(record?.status || "").toLowerCase();
    if (status !== "completed") {
      return "GRN must be completed before invoice generation.";
    }

    if (!record?.adjustedAt) {
      return "GRN adjustment is pending. Complete adjustment before generating invoice.";
    }

    if (!record?.stockPostedAt) {
      return "GRN stock posting is pending. Post stock before generating invoice.";
    }

    if (record?.supplierInvoiceId) {
      return "Supplier invoice already exists for this GRN.";
    }

    return null;
  }

  async update(id, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/grn/${id}`,
      this.buildPayload(values),
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async delete(id) {
    const response = await this.axios.delete(
      `${this.baseURL}/api/v2/grn/${id}`,
    );
    return this.unwrapData(response) || response?.data || null;
  }

  async addItem(grnId, item = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/${grnId}/items`,
      this.buildItemPayload(item),
    );
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(grnId, itemId, item = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/grn/${grnId}/items/${itemId}`,
      this.buildItemUpdatePayload(item),
    );
    return this.normalizeItem(this.unwrapData(response));
  }

  async removeItem(grnId, itemId) {
    const response = await this.axios.delete(
      `${this.baseURL}/api/v2/grn/${grnId}/items/${itemId}`,
    );
    return this.unwrapData(response) || response?.data || null;
  }

  async adjustFromQc(id, items = []) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/${id}/adjust-from-qc`,
      {
        items: (items || []).map((item) => ({
          grnItemId: toNullableId(item.grnItemId || item.id),
          acceptedQty: toNumber(item.acceptedQty, 0),
          rejectedQty: toNumber(item.rejectedQty, 0),
          rejectionReason: item.rejectionReason || null,
          remarks: item.remarks || null,
        })),
      },
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async complete(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/${id}/complete`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async sendSmsToVendor(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/${id}/send-sms`,
    );
    return response?.data || null;
  }

  async cancel(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/${id}/cancel`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getQcInspections(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/grn/${id}/qc-inspections`,
    );
    return this.normalizeList(this.unwrapData(response));
  }

  async createPrintRecord(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/${id}/print-records`,
    );
    return normalizePrintRecord(this.unwrapData(response));
  }

  async createSummaryPrintRecord(grnIds = []) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/grn/summary-print-records`,
      {
        grnIds,
      },
    );

    return normalizePrintRecord(this.unwrapData(response));
  }
}

export default GrnService;
