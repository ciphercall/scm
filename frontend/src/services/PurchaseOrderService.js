import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function deriveSourceType(record = {}) {
  if (record?.quotationId) return "quotation";
  if (record?.prId) return "requisition";
  return "manual";
}

function coerceBoolForPayload(value, defaultValue = false) {
  if (typeof value === "boolean") return value;
  if (value === "true" || value === "1" || value === 1) return true;
  if (value === "false" || value === "0" || value === 0) return false;
  return defaultValue;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function toNullableId(value) {
  if (value === "" || value === null || typeof value === "undefined") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function findValuesLineForRow(valuesItems = [], rowItem = {}, rowIndex = 0) {
  if (!Array.isArray(valuesItems) || valuesItems.length === 0) {
    return null;
  }

  const quotationItemId = rowItem.quotationItemId ?? rowItem.quotation_item_id;
  if (quotationItemId) {
    const matched = valuesItems.find(
      (line) =>
        line?.quotationItemId != null &&
        String(line.quotationItemId) === String(quotationItemId),
    );
    if (matched) {
      return matched;
    }
  }

  return valuesItems[rowIndex] ?? null;
}

function mapPoLinePayloadItem(item = {}, valuesLine = null) {
  const merged = valuesLine ? { ...item, ...valuesLine } : { ...item };

  return {
    ...merged,
    productId: toNullableId(
      merged.productId || merged.product_id || merged.product?.id,
    ),
    prItemId: toNullableId(merged.prItemId || merged.pr_item_id),
    quotationItemId: toNullableId(
      merged.quotationItemId || merged.quotation_item_id,
    ),
    focType: merged.focType || null,
    quantity: toNumber(merged.quantity || merged.qty || 0),
    uomId: toNullableId(merged.uomId || merged.uom_id || merged.unitId),
    unitPrice: toNumber(merged.unitPrice ?? merged.unit_price ?? 0),
    taxRate: toNumber(merged.taxRate || merged.tax_rate || 0),
    discount: toNumber(
      merged.discount ?? merged.discountAmount ?? merged.discount_amount ?? 0,
    ),
    discountPercent: toNumber(
      merged.discountPercent || merged.discount_percent || 0,
    ),
    vatRate: toNumber(merged.vatRate ?? merged.vat_rate ?? 0),
    withPackaging:
      merged.withPackaging === true ||
      merged.withPackaging === "1" ||
      merged.withPackaging === 1 ||
      false,
    transportInclude:
      merged.transportInclude === true ||
      merged.transportInclude === "1" ||
      merged.transportInclude === 1 ||
      false,
    packagingType: merged.packagingType || null,
  };
}

function vendorName(vendor = {}) {
  return (
    vendor?.display_name ||
    vendor?.legal_name ||
    vendor?.vendor_code ||
    vendor?.tradeName ||
    vendor?.id ||
    "-"
  );
}

function productName(product = {}) {
  return (
    product?.productName ||
    product?.name ||
    product?.productCode ||
    product?.id ||
    "-"
  );
}

class PurchaseOrderService extends ServiceBase {
  normalizeItemPreview(item = {}) {
    return {
      ...item,
      productId: item?.productId || item?.productCode || "",
      productName: item?.productName || item?.label || "",
    };
  }

  normalizeItem(item = {}) {
    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      productId: item?.productId || item?.product?.id || null,
      prItemId: item?.prItemId || null,
      quotationItemId: item?.quotationItemId || null,
      quantity: toNumber(item?.quantity, 0),
      unitPrice: toNumber(item?.unitPrice ?? item.estimatedUnitPrice, 0),
      discount: toNumber(item?.discount ?? item.discountAmount, 0),
      discountPercent: toNumber(item?.discountPercent, 0),
      taxRate: toNumber(item?.taxRate, 0),
      amount: toNumber(item?.amount ?? item.estimatedAmount, 0),
      taxAmount: toNumber(item?.taxAmount, 0),
      totalAmount: toNumber(item?.totalAmount, 0),
      pendingQty: toNumber(item?.pendingQty, 0),
      warrantyDays:
        item?.warrantyDays != null ? toNumber(item.warrantyDays, null) : null,
      warrantyTerms: item?.warrantyTerms || "",
      remarks: item?.remarks || "",
      focType: item?.focType || null,
      productName: productName(item?.product),
      receivedQty: toNumber(item?.receivedQty, 0),
      acceptedQty: toNumber(item?.acceptedQty, 0),
      rejectedQty: toNumber(item?.rejectedQty, 0),
      invoicedQty: toNumber(item?.invoicedQty, 0),
      pendingQty: toNumber(item?.pendingQty, 0),
      status: item?.status || "pending",
    });
  }

  normalizeApproval(approval = {}) {
    return {
      ...approval,
      assignedTo: approval?.assignedTo || null,
      actedBy: approval?.actedBy || approval?.actedByUserId || null,
    };
  }

  normalizeSchedule(schedule = {}) {
    return {
      ...schedule,

      poItemId: toNullableId(schedule.poItemId),
      sectorId: toNullableId(schedule.sectorId),

      scheduleNo: toNumber(schedule.scheduleNo, 0),
      scheduledQty: toNumber(schedule.scheduledQty, 0),
      scheduledDate: normalizeDate(schedule.scheduledDate),

      deliveryNoteNo: schedule.deliveryNoteNo || "",
      vehicleNo: schedule.vehicleNo || "",
      driverName: schedule.driverName || "",
      driverPhone: schedule.driverPhone || "",

      remarks: schedule.remarks || "",
    };
  }

  resolveSignatureUrl(value) {
    if (!value) return null;

    const raw = String(value).trim();

    if (!raw) return null;

    if (raw.startsWith("data:image/")) {
      return raw;
    }

    try {
      const apiOrigin = new URL(
        this.baseURL || window.location.origin,
        window.location.origin,
      ).origin;

      const url = new URL(raw, apiOrigin);

      const isSignaturePath =
        url.pathname.startsWith("/api/v2/signature-image/") ||
        url.pathname.startsWith("/images/signature/");

      if (!isSignaturePath) return null;

      return new URL(url.pathname + url.search, apiOrigin).href;
    } catch (error) {
      console.error("Signature URL resolution failed:", error);
      return null;
    }
  }

  normalizeSignatureUser(user) {
    if (!user) return null;

    return {
      ...user,
      signature: this.resolveSignatureUrl(user.signature),
      signaturePng: this.resolveSignatureUrl(user.signaturePng),
    };
  }

  normalizeRecord(record = {}) {
    return {
      ...record,
      sourceType: record?.sourceType || deriveSourceType(record),
      purchaseType: record?.purchaseType || "local",
      code: record?.poNo || "",
      requestNo: record?.poNo || "",
      vendorName: vendorName(record?.vendor),
      quotationRef: record?.quotation?.quotationNo || "",
      prNo: record?.purchaseRequisition?.prNo || record?.requisitionNo || "",
      requisitionNo:
        record?.purchaseRequisition?.prNo || record?.requisitionNo || "",
      date: normalizeDate(record?.poDate),
      isFoc: coerceBoolForPayload(record?.isFoc, false),
      expectedDelivery: normalizeDate(record?.expectedDeliveryDate),
      requiredDate: normalizeDate(record?.expectedDeliveryDate),
      totalAmount: toNumber(record?.grandTotal ?? record?.totalAmount, 0),
      deliveryProgress: toNumber(record?.receivedPercentage, 0),
      itemsCount: toNumber(
        record?.itemsCount ??
          record?.items_count ??
          record?.relatedCounts?.items ??
          record?.items?.length,
        0,
      ),
      itemPreview: this.normalizeList(record.itemPreview).map((item) =>
        this.normalizeItemPreview(item),
      ),
      itemPreviewOverflow: toNumber(record.itemPreviewOverflow, 0),
      priority: record?.priority || "medium",
      currentApprovalStep: record?.currentApprovalStep || "",
      canEdit: record?.canEdit || false,
      cannotEditReason: record?.cannotEditReason || "",
      deliverySchedules: this.normalizeList(record?.deliverySchedules).map(
        (schedule) => this.normalizeSchedule(schedule),
      ),
      items: this.normalizeList(record?.items).map((item) =>
        this.normalizeItem(item),
      ),
      approvals: this.normalizeList(record?.approvals).map((approval) =>
        this.normalizeApproval(approval),
      ),
      createdAt: record?.createdAt || record?.created_at || "",
      updatedAt: record?.updatedAt || record?.updated_at || "",
      sector: record?.sector || null,
      company: record?.company || null,
      department: record?.department || null,
      project: record?.project || null,
      creator: this.normalizeSignatureUser(record?.creator),
      submitter: this.normalizeSignatureUser(record?.submitter),
      approver: this.normalizeSignatureUser(record?.approver),
    };
  }

  normalizeSummary(summary = {}) {
    const totalMatchingRows = toNumber(summary.totalMatchingRows, 0);
    const totalEstimatedAmount = toNumber(summary.totalEstimatedAmount, 0);
    const urgentCount = toNumber(summary.urgentCount, 0);
    const overdueCount = toNumber(summary.overdueCount, 0);

    return {
      totalMatchingRows,
      totalEstimatedAmount,
      urgentCount,
      overdueCount,
      statusCounts: summary?.statusCounts || {},
      priorityCounts: summary?.priorityCounts || {},
      recentRequests: this.normalizeRecords(summary?.recentRequests || []),
    };
  }

  normalizeWorkspaceFilters(filters = {}) {
    return {
      companies: this.normalizeList(filters?.companies),
      sectors: this.normalizeList(filters?.sectors),
      categories: this.normalizeList(filters?.categories),
      subCategories: this.normalizeList(filters?.subCategories),
      products: this.normalizeList(filters?.products),
      vendors: this.normalizeList(filters?.vendors || []),
    };
  }

  normalizeWorkspaceProduct(product = {}) {
    return {
      ...product,
      id: toNullableId(product?.id),
      categoryId: toNullableId(product?.categoryId ?? product?.category?.id),
      subCategoryId: toNullableId(
        product?.subCategoryId ?? product?.subCategory?.id,
      ),
      productId: product?.productId || "",
      productName: product?.productName || product?.name || "",
      basePrice: toNumber(product?.basePrice, 0),
      averagePurchasePrice: toNumber(product?.averagePurchasePrice, 0),
      lastPurchasePrice: toNumber(product?.lastPurchasePrice, 0),
      reorderLevel: toNumber(product?.reorderLevel, 0),
    };
  }

  buildItemPayload(item = {}) {
    return {
      productId: toNullableId(item.productId),
      prItemId: toNullableId(item.prItemId),
      quotationItemId: toNullableId(item.quotationItemId),
      quantity: toNumber(item.quantity ?? item.requestedQty, 0),
      ...buildUomPayload(item),
      unitPrice: toNumber(item.unitPrice ?? item.estimatedUnitPrice, 0),
      discount: toNumber(item.discount ?? item.discountAmount, 0),
      discountPercent: toNumber(item.discountPercent, 0),
      taxRate: toNumber(item.taxRate, 0),
      warrantyDays:
        item.warrantyDays === "" || item.warrantyDays == null
          ? null
          : toNumber(item.warrantyDays, null),
      warrantyTerms: item.warrantyTerms || null,
      remarks: item.remarks || null,
      status: item.status || "pending",
    };
  }

  buildSchedulePayload(schedule = {}) {
    return {
      poItemId: toNullableId(schedule.poItemId),
      sectorId: toNullableId(schedule.sectorId),

      scheduleNo: toNumber(schedule.scheduleNo, 0),
      scheduledDate: schedule.scheduledDate || null,
      scheduledQty: toNumber(schedule.scheduledQty, 0),

      deliveryNoteNo: schedule.deliveryNoteNo || null,
      vehicleNo: schedule.vehicleNo || null,
      driverName: schedule.driverName || null,
      driverPhone: schedule.driverPhone || null,

      remarks: schedule.remarks || null,
    };
  }

  buildPayload(values, items = [], deliverySchedules = []) {
    const valuesItems = Array.isArray(values?.items) ? values.items : [];
    const rowItems =
      Array.isArray(items) && items.length > 0 ? items : valuesItems;

    return {
      ...values,
      isFoc: coerceBoolForPayload(values.isFoc, false),
      prId: toNullableId(values.prId),
      quotationId: toNullableId(values.quotationId),
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      projectId: toNullableId(values.projectId),

      items: rowItems.map((item, index) =>
        mapPoLinePayloadItem(
          item,
          findValuesLineForRow(valuesItems, item, index),
        ),
      ),

      deliverySchedules: Array.isArray(deliverySchedules)
        ? deliverySchedules.map((sch, index) => ({
            ...sch,

            scheduleNo: sch.scheduleNo ? Number(sch.scheduleNo) : index + 1,

            // ADD THESE
            productId: toNullableId(
              sch.productId ||
                sch.product_id ||
                sch.item?.productId ||
                sch.item?.product?.id,
            ),

            poItemId: toNullableId(sch.poItemId || sch.po_item_id),
            itemIndex:
              sch.itemIndex !== "" && sch.itemIndex != null
                ? Number(sch.itemIndex)
                : null,

            scheduledQty: toNumber(sch.scheduledQty || sch.scheduled_qty || 0),

            scheduledDate: sch.scheduledDate || sch.scheduled_date || null,

            sectorId: toNullableId(sch.sectorId),
            sector_id: toNullableId(sch.sectorId || sch.sector_id),

            deliveryNoteNo: sch.deliveryNoteNo || sch.delivery_note_no || null,
            vehicleNo: sch.vehicleNo || sch.vehicle_no || null,
            driverName: sch.driverName || sch.driver_name || null,
            driverPhone: sch.driverPhone || sch.driver_phone || null,
            remarks: sch.remarks || null,
          }))
        : [],
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeRecord(entry),
    );
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders${this.buildQuery(params)}`,
    );
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
      summary: this.normalizeSummary(payload?.summary || {}),
    };
  }

  async getWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-orders/workspace${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return {
      filters: this.normalizeWorkspaceFilters(
        response?.data?.data?.filters || {},
      ),
      summary: this.normalizeSummary(response?.data?.data?.summary || {}),
    };
  }

  // Previous purchase history for a Purchase Requisition - every PO that
  // already has at least one line item sourced from this PR. Used on the
  // PO-create screen to warn about already-ordered PR items and to render
  // the "previous purchase history" panel.
  async getHistoryForPr(prId, params = {}) {
    if (!prId) return { items: [], meta: {}, summary: {} };
    return this.getAll({ ...params, prId, limit: params.limit || 10 });
  }

  async getSummary(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-orders/summary${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeSummary(response?.data?.data || {});
  }

  async getOne(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values, items = [], deliverySchedules = []) {
    let finalValues = { ...values };
    let finalItems =
      Array.isArray(items) && items.length > 0 ? items : values?.items || [];
    let finalSchedules = Array.isArray(deliverySchedules)
      ? deliverySchedules
      : [];
    const payload = this.buildPayload(finalValues, finalItems, finalSchedules);
    const url = payload.quotationId
      ? `${this.baseURL}/api/v2/purchase-orders/from-quotation`
      : `${this.baseURL}/api/v2/purchase-orders`;

    const response = await this.axios.post(url, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values, items = [], deliverySchedules = []) {
    let finalValues = { ...values };
    let finalItems =
      Array.isArray(items) && items.length > 0 ? items : values?.items || [];
    let finalSchedules =
      Array.isArray(deliverySchedules) && deliverySchedules.length > 0
        ? deliverySchedules
        : values?.deliverySchedules || [];

    const response = await this.axios.put(
      `${this.baseURL}/api/v2/purchase-orders/${id}`,
      this.buildPayload(finalValues, finalItems, finalSchedules),
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async delete(id) {
    const response = await this.axios.delete(
      `${this.baseURL}/api/v2/purchase-orders/${id}`,
    );
    return this.unwrapData(response) || response?.data || null;
  }

  async submit(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/submit`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async approve(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/approve`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async reject(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/reject`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async send(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/send`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async sendSmsToVendor(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/send-sms`,
    );
    return response?.data || null;
  }

  async acknowledge(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/acknowledge`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/cancel`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async close(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/close`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async complete(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/complete`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  getGrns(id) {
    return this.axios.get(`${this.baseURL}/api/v2/purchase-orders/${id}/grns`);
  }

  getInvoices(id) {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/${id}/invoices`,
    );
  }

  getSchedules(id) {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/${id}/schedules`,
    );
  }

  addSchedule(id, data) {
    return this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/schedules`,
      data,
    );
  }

  updateSchedule(id, scheduleId, data) {
    return this.axios.put(
      `${this.baseURL}/api/v2/purchase-orders/${id}/schedules/${scheduleId}`,
      data,
    );
  }

  addItem(id, data) {
    return this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/items`,
      data,
    );
  }

  updateItem(id, itemId, data) {
    return this.axios.put(
      `${this.baseURL}/api/v2/purchase-orders/${id}/items/${itemId}`,
      data,
    );
  }

  removeItem(id, itemId) {
    return this.axios.delete(
      `${this.baseURL}/api/v2/purchase-orders/${id}/items/${itemId}`,
    );
  }

  getPendingApprovals() {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/approvals/pending`,
    );
  }

  getApprovalHistory(id) {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/${id}/approval-history`,
    );
  }

  getAnalytics(params = {}) {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/reports/analytics${this.buildQuery(params)}`,
    );
  }

  getPendingDeliveries() {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/reports/pending-deliveries`,
    );
  }

  getOverdueDeliveries() {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/reports/overdue-deliveries`,
    );
  }

  export(params = {}) {
    return this.axios.get(
      `${this.baseURL}/api/v2/purchase-orders/export${this.buildQuery(params)}`,
    );
  }

  print(id) {
    return this.axios.get(`${this.baseURL}/api/v2/purchase-orders/${id}/print`);
  }

  downloadPdf(id) {
    return this.axios.get(`${this.baseURL}/api/v2/purchase-orders/${id}/pdf`, {
      responseType: "blob",
    });
  }

  emailToVendor(id) {
    return this.axios.post(
      `${this.baseURL}/api/v2/purchase-orders/${id}/email`,
    );
  }
}

export default PurchaseOrderService;
