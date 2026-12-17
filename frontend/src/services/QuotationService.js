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
  return vendor?.displayName || vendor?.display_name || vendor?.legalName || vendor?.legal_name || vendor?.vendorCode || vendor?.vendor_code || vendor?.tradeName || vendor?.id || "-";
}

function productName(product = {}) {
  return product?.productName || product?.name || product?.productCode || product?.id || "-";
}

class QuotationService extends ServiceBase {
  normalizeItem(item = {}) {
    const quantity = toNumber(item?.quantity, 0);
    const unitPrice = toNumber(item?.unitPrice, 0);

    return {
      ...item,
      rfqItemId: item?.rfqItemId ?? null,
      prItemId: item?.prItemId ?? null,
      productId: item?.productId || item?.product?.id || null,
      quantity,
      unitPrice,
      discount: toNumber(item?.discount, 0),
      discountPercent: toNumber(item?.discountPercent, 0),
      taxRate: toNumber(item?.taxRate, 0),
      taxAmount: toNumber(item?.taxAmount, 0),
      leadTimeDays: toNumber(item?.leadTimeDays, 0),
      amount: toNumber(item?.amount, quantity * unitPrice),
      productName: productName(item?.product),
      warrantyDays: toNumber(item?.warrantyDays, 0),
      warrantyTerms: item?.warrantyTerms || "",
      isAwarded: item?.isAwarded !== false,
      awardedQty:
        item?.awardedQty === null || typeof item?.awardedQty === "undefined"
          ? null
          : toNumber(item.awardedQty, 0),
      prItem: item?.prItem || null,
    };
  }

  normalizeQuotation(record = {}) {
    return {
      ...record,
      purchaseRequisition: record?.purchaseRequisition || null,
      rfqId: record?.rfqId || record?.rfq?.id || null,
      prId: record?.prId || record?.purchaseRequisition?.id || null,
      vendorId: record?.vendorId || record?.vendor?.id || null,
      rfqVendorId: record?.rfqVendorId || null,
      code: record?.quotationNo || "",
      vendorQuotationNo: record?.vendorQuotationNo || "",
      rfqRef: record?.rfq?.rfqNo || record?.rfqCode || "",
      prRef: record?.purchaseRequisition?.prNo || "",
      rfqCode: record?.rfq?.rfqNo || record?.rfqCode || "",
      vendorName: vendorName(record?.vendor),
      date: normalizeDate(record?.quotationDate),
      validUntil: normalizeDate(record?.validUntil),
      deliveryDays: toNumber(record?.deliveryDays, 0),
      itemsCount: toNumber(record?.itemsCount ?? record?.items_count ?? record?.items?.length, 0),
      totalAmount: toNumber(record?.totalAmount ?? record?.grandTotal, 0),
      subtotal: toNumber(record?.subtotal, 0),
      taxAmount: toNumber(record?.taxAmount, 0),
      discountAmount: toNumber(record?.discountAmount, 0),
      discountPercent: toNumber(record?.discountPercent, 0),
      freightCharges: toNumber(record?.freightCharges, 0),
      otherCharges: toNumber(record?.otherCharges, 0),
      currency: record?.currency || "BDT",
      leadTimeDays: toNumber(record?.deliveryDays, 0),
      expectedDeliveryDate: normalizeDate(record?.expectedDeliveryDate),
      notes: record?.remarks || record?.evaluationRemarks || "",
      paymentTerms: record?.paymentTerms || "",
      paymentTermDays: toNumber(record?.paymentTermDays, 0),
      deliveryTerms: record?.deliveryTerms || "",
      warrantyMonths: toNumber(record?.warrantyMonths, 0),
      warrantyTerms: record?.warrantyTerms || "",
      submissionSource: record?.submissionSource || "internal",
      captureSource: record?.captureSource || "rfq",
      submittedByName: record?.submittedByName || "",
      submittedByEmail: record?.submittedByEmail || "",
      evaluationRemarks: record?.evaluationRemarks || "",
      items: this.normalizeList(record?.items).map((entry) => this.normalizeItem(entry)),
      createdAt: record?.createdAt || record?.created_at || "",
      updatedAt: record?.updatedAt || record?.updated_at || "",
    };
  }

  normalizePortal(payload = {}) {
    const rfq = payload?.rfq || {};

    return {
      invitation: {
        ...(payload?.invitation || {}),
        expiresAt: payload?.invitation?.expiresAt || payload?.invitation?.invitationExpiresAt || "",
        serverTime: payload?.invitation?.serverTime || "",
      },
      vendor: payload?.vendor || {},
      rfq: {
        ...rfq,
        items: this.normalizeList(rfq?.items).map((item) =>
          withNormalizedUom({
            ...item,
            productId: item?.product?.id || item?.productId || null,
            productName: productName(item?.product),
            quantity: toNumber(item?.quantity, 0),
            estimatedPrice: toNumber(item?.estimatedPrice, 0),
          }),
        ),
      },
      quotation: payload?.quotation ? this.normalizeQuotation(payload.quotation) : null,
    };
  }

  buildItemPayload(item = {}) {
    return {
      rfqItemId: toNullableId(item.rfqItemId),
      prItemId: toNullableId(item.prItemId),
      productId: toNullableId(item.productId),
      quantity: toNumber(item.quantity, 0),
      ...buildUomPayload(item),
      unitPrice: toNumber(item.unitPrice, 0),
      discount: toNumber(item.discount, 0),
      discountPercent: toNumber(item.discountPercent, 0),
      taxRate: toNumber(item.taxRate, 0),
      leadTimeDays: toNumber(item.leadTimeDays, 0),
      brand: item.brand || null,
      origin: item.origin || null,
       warrantyDays:
    item.warrantyDays === ""
      ? null
      : toNumber(item.warrantyDays, 0),

  warrantyTerms:
    item.warrantyTerms || null,

      specifications: item.specifications || null,
      remarks: item.remarks || null,
    };
  }

  buildPayload(values = {}, items = []) {
    return {
      rfqId: toNullableId(values.rfqId),
      vendorId: toNullableId(values.vendorId),
      quotationDate: values.quotationDate,
      validUntil: values.validUntil,
      deliveryDays: toNumber(values.deliveryDays, 0),
      currency: values.currency || "BDT",
      paymentTerms: values.paymentTerms || null,
      paymentTermDays: values.paymentTermDays === "" ? null : toNumber(values.paymentTermDays, 0),
      deliveryTerms: values.deliveryTerms || null,
      remarks: values.remarks || null,
      items: (items || [])
        .filter((item) => item?.rfqItemId && item?.productId && Number(item?.quantity) > 0)
        .map((item) => this.buildItemPayload(item)),
    };
  }

  buildPhonePrPayload(values = {}, items = []) {
    const payload = {
      prId: toNullableId(values.prId),
      vendorId: toNullableId(values.vendorId),
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      quotationDate: values.quotationDate,
      validUntil: values.validUntil,
      deliveryDays: toNumber(values.deliveryDays, 0),
      currency: values.currency || "BDT",
      paymentTerms: values.paymentTerms || null,
      paymentTermDays: values.paymentTermDays === "" ? null : toNumber(values.paymentTermDays, 0),
      deliveryTerms: values.deliveryTerms || null,
      remarks: values.remarks || null,
      items: (items || [])
        .filter((item) => item?.prItemId && item?.productId && Number(item?.quantity) > 0)
        .map((item) => this.buildItemPayload(item)),
    };
    if (values.quotationGroupId) {
      payload.quotationGroupId = values.quotationGroupId;
    }
    return payload;
  }

  buildPublicPayload(values = {}, items = []) {
    return {
      quotationDate: values.quotationDate || null,
      validUntil: values.validUntil || null,
      deliveryDays: values.deliveryDays === "" ? null : toNumber(values.deliveryDays, 0),
      currency: values.currency || "BDT",
      freightCharges: values.freightCharges === "" ? null : toNumber(values.freightCharges, 0),
      otherCharges: values.otherCharges === "" ? null : toNumber(values.otherCharges, 0),
      discountPercent: values.discountPercent === "" ? null : toNumber(values.discountPercent, 0),
      paymentTerms: values.paymentTerms || null,
      paymentTermDays: values.paymentTermDays === "" ? null : toNumber(values.paymentTermDays, 0),
      deliveryTerms: values.deliveryTerms || null,
      warrantyMonths: values.warrantyMonths === "" ? null : toNumber(values.warrantyMonths, 0),
      warrantyTerms: values.warrantyTerms || null,
      remarks: values.remarks || null,
      submittedByName: values.submittedByName || null,
      submittedByEmail: values.submittedByEmail || null,
      items: (items || [])
        .filter((item) => item?.rfqItemId && item?.productId && Number(item?.quantity) > 0)
        .map((item) => this.buildItemPayload(item)),
    };
  }

  normalizeQuotations(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeQuotation(entry));
  }

  normalizeComparison(record = {}) {
    return {
      ...record,
      id: record?.id,
      vendorId: record?.vendorId || null,
      quotationNo: record?.quotationNo || "",
      vendorName: record?.vendor || "-",
      priceScore: toNumber(record?.priceScore, 0),
      deliveryScore: toNumber(record?.deliveryScore, 0),
      qualityScore: toNumber(record?.qualityScore, 0),
      vendorRatingScore: toNumber(record?.vendorRatingScore, 0),
      historicalProductScore: record?.historicalProductScore === null || record?.historicalProductScore === undefined ? null : toNumber(record?.historicalProductScore, 0),
      qualityScoreSource: record?.qualityScoreSource || "vendor_rating",
      totalScore: toNumber(record?.totalScore, 0),
      rank: toNumber(record?.rank, 0),
    };
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/quotations${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeQuotations(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
      summary: payload?.summary ?? null,
    };
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/quotations/${id}`);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async create(values, items = []) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations`, this.buildPayload(values, items));
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async update(id, values, items = []) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/quotations/${id}`, this.buildPayload(values, items));
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async createPhonePr(values, items = []) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/phone-pr`, this.buildPhonePrPayload(values, items));
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async updatePhonePr(id, values, items = []) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/quotations/${id}/phone-pr`, this.buildPhonePrPayload(values, items));
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async submitPhonePr(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/phone-pr/submit`, payload);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async approvePhonePr(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/phone-pr/approve`, payload);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async approvePhonePrBatch(payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/quotations/phone-pr/batch-approve`,
      payload,
    );
    const data = this.unwrapData(response);
    const list = Array.isArray(data) ? data : data?.data || [];
    return this.normalizeQuotations(list);
  }

  async submitAllPhonePr(payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/quotations/phone-pr/submit-all`,
      payload,
    );
    const data = this.unwrapData(response);
    const list = Array.isArray(data) ? data : data?.data || [];
    return this.normalizeQuotations(list);
  }

  async rejectPhonePr(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/phone-pr/reject`, payload);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async getByRfq(rfqId) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/${rfqId}/quotations`);
    return this.normalizeQuotations(this.unwrapData(response));
  }

  async compare(rfqId) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/${rfqId}/compare`);
    return this.normalizeList(this.unwrapData(response)).map((entry) => this.normalizeComparison(entry));
  }

  async select(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/select`, payload);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async reject(id, payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/reject`, payload);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async cancel(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/cancel`, payload);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async submit(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/quotations/${id}/submit`);
    return this.normalizeQuotation(this.unwrapData(response));
  }

  async getPublicPortal(token) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendor-quotation-portal/${token}`);
    return this.normalizePortal(this.unwrapData(response));
  }

  async submitPublicPortal(token, values, items = []) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-quotation-portal/${token}`,
      this.buildPublicPayload(values, items),
    );

    return this.normalizeQuotation(this.unwrapData(response));
  }
}

export default QuotationService;