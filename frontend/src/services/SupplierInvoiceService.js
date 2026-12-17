import { toast } from "react-toastify";
import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";
import { todayDate, daysBetweenDateOnly } from "@/utils/dateOnly";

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

function relation(record = {}, camelKey, snakeKey) {
  return record?.[camelKey] || record?.[snakeKey] || null;
}

function normalizeDateTime(value) {
  return value ? String(value).replace("T", " ").slice(0, 19) : "";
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

class SupplierInvoiceService extends ServiceBase {
  normalizeItem(item = {}) {
    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      productId: item?.productId || item?.product?.id || null,
      poItemId: item?.poItemId || null,
      grnItemId: item?.grnItemId || null,
      productName: item?.productName || productName(item?.product),
      quantity: toNumber(item?.quantity, 0),
      addQty: toNumber(item?.addQty, 0),
      unitPrice: toNumber(item?.unitPrice, 0),
      discount: toNumber(item?.discount, 0),
      discountPercent: toNumber(item?.discountPercent, 0),
      roundAmount: toNumber(item?.roundAmount, 0),
      taxRate: toNumber(item?.taxRate, 0),
      taxAmount: toNumber(item?.taxAmount, 0),
      amount: toNumber(item?.amount, 0),
      poQty: toNumber(item?.poQty, 0),
      poPrice: toNumber(item?.poPrice, 0),
      grnQty: toNumber(item?.grnQty, 0),
      qtyVariance:
        item?.qtyVariance === null || typeof item?.qtyVariance === "undefined"
          ? null
          : toNumber(item?.qtyVariance, 0),
      priceVariance:
        item?.priceVariance === null ||
        typeof item?.priceVariance === "undefined"
          ? null
          : toNumber(item?.priceVariance, 0),
      remarks: item?.remarks || "",
      deductQty: toNumber(item?.deductQty, 0),
      deductionType: item?.deductionType || null,
      deductionQtyFlat:
        item?.deductionQtyFlat === null
          ? null
          : toNumber(item?.deductionQtyFlat, 0),
      deductionQtyPercentage:
        item?.deductionQtyPercentage === null
          ? null
          : toNumber(item?.deductionQtyPercentage, 0),
      isRawMaterial: Boolean(item?.isRawMaterial),
    });
  }

  normalizeRecord(record = {}) {
    const dueDate = normalizeDate(record?.dueDate);
    const dueInDays = dueDate
      ? daysBetweenDateOnly(todayDate(), dueDate)
      : null;
    const vendor = relation(record, "vendor", "vendor");
    const company = relation(record, "company", "company");
    const purchaseOrder = relation(record, "purchaseOrder", "purchase_order");
    const grn = relation(record, "grn", "grn");
    const schedule = record?.schedule || record?.payableSchedule || null;
    const items = this.normalizeList(record?.items).map((item) =>
      this.normalizeItem(item),
    );
    const itemsCount = toNumber(
      record?.itemsCount ?? record?.items_count ?? record?.relatedCounts?.items,
      items.length,
    );
    const sectorId = toNullableId(
      record?.sectorId ??
        grn?.sectorId ??
        grn?.sector?.id ??
        purchaseOrder?.sectorId ??
        purchaseOrder?.sector?.id ??
        null,
    );

    return {
      ...record,
      code: record?.invoiceNo || record?.code || "",
      vendorInvoiceNo: record?.vendorInvoiceNo || "",
      vendorId: record?.vendorId || vendor?.id || null,
      vendorName: record?.vendorName || vendorName(vendor),
      companyId: record?.companyId || company?.id || null,
      poId: record?.poId || purchaseOrder?.id || null,
      poRef: record?.poRef || purchaseOrder?.poNo || purchaseOrder?.code || "",
      qcRef: record?.qcRef || grn?.qcReference || grn?.qcRef || "",
      qcChallanQty:
        record?.qcChallanQty ??
        record?.qc_challan_qty ??
        grn?.qcChallanQty ??
        grn?.qc_challan_qty ??
        grn?.challanQty ??
        null,
      grnId: record?.grnId || grn?.id || null,
      grnRef: record?.grnRef || grn?.grnNo || grn?.code || "",
      sectorId,
      sectorRef:
        record?.sectorRef ||
        grn?.sectorName ||
        grn?.sector?.name ||
        purchaseOrder?.sector?.name ||
        "",
      date: normalizeDate(record?.invoiceDate),
      invoiceDate: normalizeDate(record?.invoiceDate),
      dueDate,
      receivedDate: normalizeDate(record?.receivedDate),
      subtotal: toNumber(record?.subtotal, 0),
      taxRate: record?.taxRate == null ? null : toNumber(record.taxRate, 0),
      tax: toNumber(record?.taxAmount, 0),
      taxAmount: toNumber(record?.taxAmount, 0),
      vatAmount: toNumber(record?.vatAmount, 0),
      aitAmount: toNumber(record?.aitAmount, 0),
      discountAmount: toNumber(record?.discountAmount, 0),
      roundAmount:
        record?.roundAmount == null ? null : toNumber(record.roundAmount, 0),
      freightCharges: toNumber(record?.freightCharges, 0),
      otherCharges: toNumber(record?.otherCharges, 0),
      deliveryExpense: toNumber(record?.deliveryExpense, 0),
      additionalExpense: toNumber(record?.additionalExpense, 0),
      additionalExpenseReason: record?.additionalExpenseReason || "",
      poDiscountPercent: toNumber(record?.poDiscountPercent, 0),
      poDiscountAmount: toNumber(record?.poDiscountAmount, 0),
      unloadBill: toNumber(record?.unloadBill, 0),
      totalAmount: toNumber(record?.grandTotal ?? record?.totalAmount, 0),
      grandTotal: toNumber(record?.grandTotal ?? record?.totalAmount, 0),
      paidAmount: toNumber(record?.paidAmount, 0),
      balanceAmount: toNumber(record?.balanceAmount, 0),
      currency: record?.currency || "BDT",
      exchangeRate: toNumber(record?.exchangeRate, 1),
      status: record?.status || "draft",
      paymentType: record?.paymentType || "",
      paymentStatus: record?.paymentStatus || "due",
      accountHead: record?.accountHead || "",
      paymentHead: record?.paymentHead || "",
      isPoMatched: Boolean(record?.isPoMatched),
      isGrnMatched: Boolean(record?.isGrnMatched),
      isQtyMatched: Boolean(record?.isQtyMatched),
      isPriceMatched: Boolean(record?.isPriceMatched),
      matchDiscrepancies: record?.matchDiscrepancies || "",
      dueInDays,
      itemsCount,
      schedule: schedule ? this.normalizeSchedule(schedule) : null,
      items,
    };
  }

  normalizeMatchResult(result = {}) {
    return {
      ...result,
      status: result?.status || "matched",
      matchedAt: result?.matchedAt || result?.matched_at || null,
      discrepancies: Array.isArray(result?.discrepancies)
        ? result.discrepancies
        : [],
      qtyMatched: Boolean(result?.qtyMatched ?? result?.qty_matched),
      priceMatched: Boolean(result?.priceMatched ?? result?.price_matched),
      totalMatched: Boolean(result?.totalMatched ?? result?.total_matched),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) =>
      this.normalizeRecord(entry),
    );
  }

  normalizeSchedule(record = {}) {
    const calculationMeta = record?.calculationMeta || {};

    return {
      ...record,
      id: record?.id || null,
      invoiceId: record?.invoiceId || null,
      companyId: record?.companyId || null,
      vendorId: record?.vendorId || null,
      baseDate: normalizeDate(record?.baseDate),
      calculatedDueDate: normalizeDate(record?.calculatedDueDate),
      plannedPaymentDate: normalizeDate(record?.plannedPaymentDate),
      termDays: toNumber(record?.termDays, 0),
      extraDays: toNumber(record?.extraDays, 0),
      totalTermDays:
        toNumber(record?.termDays, 0) + toNumber(record?.extraDays, 0),
      status: record?.status || "",
      calculatedAt: normalizeDateTime(record?.calculatedAt),
      ruleCode: calculationMeta?.ruleCode || "",
      baseType: calculationMeta?.baseType || "invoice_date",
      remarks: record?.remarks || "",
    };
  }

  buildPayload(values = {}, items = []) {
    return {
      vendorId: toNullableId(values.vendorId),
      companyId: toNullableId(values.companyId),
      poId: toNullableId(values.poId),
      grnId: toNullableId(values.grnId),
      vendorInvoiceNo: values.vendorInvoiceNo || null,
      invoiceNo: values.invoiceNo,
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate,
      currency: values.currency || "BDT",
      exchangeRate: toNumber(values.exchangeRate, 1),
      taxRate:
        values.taxRate === null || typeof values.taxRate === "undefined"
          ? null
          : toNumber(values.taxRate, 0),
      roundAmount:
        values.roundAmount === null || typeof values.roundAmount === "undefined"
          ? null
          : toNumber(values.roundAmount, 0),
      freightCharges: toNumber(values.freightCharges, 0),
      otherCharges: toNumber(values.otherCharges, 0),
      deliveryExpense: toNumber(values.deliveryExpense, 0),
      additionalExpense: toNumber(values.additionalExpense, 0),
      additionalExpenseReason: values.additionalExpenseReason || null,
      poDiscountPercent: toNumber(values.poDiscountPercent, 0),
      poDiscountAmount: toNumber(values.poDiscountAmount, 0),
      // Was missing entirely — every update() call silently fell back to
      // whatever unloadBill the invoice already had, no matter what the
      // "include unload bill" checkbox in the form said.
      unloadBill: toNumber(values.unloadBill, 0),
      paymentType: values.paymentType || null,
      paymentStatus: values.paymentStatus || "due",
      accountHead: values.accountHead || null,
      paymentHead: values.paymentHead || null,
      items: (items || [])
        .filter((entry) => entry?.productId && Number(entry?.quantity) > 0)
        .map((entry) => ({
          productId: toNullableId(entry.productId),
          poItemId: toNullableId(entry.poItemId),
          grnItemId: toNullableId(entry.grnItemId),
          quantity: toNumber(entry.quantity, 0),
          addQty: toNumber(entry.addQty, 0),
          deductQty: toNumber(entry.deductQty, 0),
          ...buildUomPayload(entry),
          unitPrice: toNumber(entry.unitPrice, 0),
          discount: toNumber(entry.discount, 0),
          discountPercent: toNumber(entry.discountPercent, 0),
          remarks: entry.remarks || null,
          deductQty: toNumber(entry.deductQty, 0),
          deductionType: entry.deductionType || null,
          deductionQtyFlat: entry.deductionQtyFlat ?? null,
          deductionQtyPercentage: entry.deductionQtyPercentage ?? null,
          isRawMaterial: Boolean(entry.isRawMaterial),
        })),
    };
  }

  async getAll(params = {}) {
    const query = {
      ...params,
      per_page: params.per_page || params.limit || 100,
    };
    delete query.limit;

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/supplier-invoices${this.buildQuery(query)}`,
    );
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getOne(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/supplier-invoices/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}, items = []) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices`,
      this.buildPayload(values, items),
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}, items = []) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/supplier-invoices/${id}`,
      this.buildPayload(values, items),
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async delete(id) {
    const response = await this.axios.delete(
      `${this.baseURL}/api/v2/supplier-invoices/${id}`,
    );
    return this.unwrapData(response) || response?.data || null;
  }

  async createFromGrn(values = {}) {
    const chunkIds = Array.isArray(values.chunkGrnIds)
      ? values.chunkGrnIds
          .map((entry) => toNullableId(entry))
          .filter((entry) => entry !== null)
      : [];

    const itemOverrides = Array.isArray(values.itemOverrides)
      ? values.itemOverrides
          .filter((entry) => toNullableId(entry?.grnItemId) !== null)
          .map((entry) => ({
            grnItemId: toNullableId(entry.grnItemId),
            quantity: toNumber(entry.quantity, 0) || undefined,
            unitPrice: toNumber(entry.unitPrice, 0) || undefined,
            discount: toNumber(entry.discount, 0) || undefined,
            discountPercent: toNumber(entry.discountPercent, 0) || undefined,
            remarks: entry.remarks || undefined,
          }))
      : [];

    const payload = {
      parentGrnId: toNullableId(values.parentGrnId ?? values.grnId),
      chunkGrnIds: chunkIds,
      // Defaults come from the parent GRN on the backend, but the user can
      // override company/vendor in the form — only send them when actually
      // set so an untouched form still falls back to the GRN's values.
      companyId: toNullableId(values.companyId) ?? undefined,
      vendorId: toNullableId(values.vendorId) ?? undefined,
      invoiceDate: values.invoiceDate,
      dueDate: values.dueDate,
      currency: values.currency || "BDT",
      exchangeRate: toNumber(values.exchangeRate, 1),
      taxRate:
        values.taxRate === null || typeof values.taxRate === "undefined"
          ? null
          : toNumber(values.taxRate, 0),
      roundAmount:
        values.roundAmount === null || typeof values.roundAmount === "undefined"
          ? null
          : toNumber(values.roundAmount, 0),
      freightCharges: toNumber(values.freightCharges, 0),
      otherCharges: toNumber(values.otherCharges, 0),
      deliveryExpense: toNumber(values.deliveryExpense, 0),
      additionalExpense: toNumber(values.additionalExpense, 0),
      additionalExpenseReason: values.additionalExpenseReason || null,
      poDiscountPercent: toNumber(values.poDiscountPercent, 0),
      poDiscountAmount: toNumber(values.poDiscountAmount, 0),
      // includePoAdjustments mirrors includeUnloadBill: lets the backend
      // know whether freight/other charges/delivery/additional
      // expense/PO discount should be zeroed on this chunk-invoice. The
      // backend independently re-derives whether this is really the last
      // chunk for the PO and won't apply these just because this is true —
      // it only lets the client force them OFF, never force them on early.
      includePoAdjustments:
        values.includePoAdjustments === undefined
          ? undefined
          : Boolean(values.includePoAdjustments),
      // includeUnloadBill lets the backend zero out the parent GRN's
      // unload bill on this invoice specifically (e.g. a sibling
      // chunk-invoice already billed it). unloadBill itself is sent too
      // for forward-compat, though createFromGrns() currently only reads
      // includeUnloadBill to decide whether to zero it.
      includeUnloadBill:
        values.includeUnloadBill === undefined
          ? undefined
          : Boolean(values.includeUnloadBill),
      unloadBill: toNumber(values.unloadBill, 0),
      paymentType: values.paymentType || null,
      paymentStatus: values.paymentStatus || "due",
      accountHead: values.accountHead || null,
      paymentHead: values.paymentHead || null,
    };

    if (itemOverrides.length > 0) {
      payload.itemOverrides = itemOverrides;
    }

    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/from-grn`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async verify(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/verify`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async performThreeWayMatch(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/three-way-match`,
    );
    return this.normalizeMatchResult(
      this.unwrapData(response) || response?.data || null,
    );
  }

  async approve(id) {
    try {
      const response = await this.axios.post(
        `${this.baseURL}/api/v2/supplier-invoices/${id}/approve`,
      );
      const sync = response?.data?.sales_sync;
      const invoice = this.unwrapData(response);
      if (sync?.ok !== true || sync?.skipped || !sync?.transaction_id) {
        throw new Error(
          sync?.message ||
            "Ledger confirmation missing; refresh and reconcile before retrying.",
        );
      }
      toast.success(
        `${invoice?.invoiceNo || `Invoice #${id}`} approved — ${sync.message || "Ledger posted"} (Transaction #${sync.transaction_id})`,
        { autoClose: 8000 },
      );
      return { ...this.normalizeRecord(invoice), sales_sync: sync };
    } catch (error) {
      const body = error?.response?.data;
      const message =
        Object.values(body?.errors ?? {})
          .flat()
          .join(" | ") ||
        body?.message ||
        error?.message ||
        "Approval outcome unknown.";
     
      throw error;
    }
  }

  async bulkVerify(ids = []) {
    return this.runBulk("bulk-verify", ids);
  }

  async bulkApprove(ids = []) {
    return this.runBulk("bulk-approve", ids);
  }

  async runBulk(path, ids = []) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${path}`,
      { ids: ids.map(Number) },
    );
    const body = response?.data ?? {};
    return {
      message: body.message || "",
      succeeded: Array.isArray(body.succeeded) ? body.succeeded : [],
      failed: Array.isArray(body.failed) ? body.failed : [],
    };
  }

  async scheduleForPayment(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/schedule-payment`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/cancel`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async refreshSchedule(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/schedule`,
    );
    return this.normalizeSchedule(this.unwrapData(response));
  }

  async getSchedule(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/schedule`,
    );
    return this.normalizeSchedule(this.unwrapData(response));
  }

  async recordPayment(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/record-payment`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async postToAccounting(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/${id}/post-accounting`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async dueInvoices() {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/supplier-invoices/reports/due`,
    );
    return this.normalizeRecords(this.unwrapData(response));
  }

  async overdueInvoices() {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/supplier-invoices/reports/overdue`,
    );
    return this.normalizeRecords(this.unwrapData(response));
  }

  async agingReport() {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/supplier-invoices/reports/aging`,
    );
    return this.unwrapData(response) || response?.data || null;
  }

  async createSummaryPrintRecord(invoiceIds = []) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/supplier-invoices/summary-print-records`,
      {
        invoiceIds,
      },
    );

    return normalizePrintRecord(this.unwrapData(response));
  }
}

export default SupplierInvoiceService;
