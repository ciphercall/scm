import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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

function vendorName(vendor = {}) {
  return vendor?.display_name || vendor?.legal_name || vendor?.vendor_code || vendor?.tradeName || vendor?.id || "-";
}

function productName(product = {}) {
  return product?.productName || product?.name || product?.productCode || product?.id || "-";
}

class RfqService extends ServiceBase {
  normalizeVendor(record = {}) {
    const vendor = record.vendor || {};

    return {
      ...record,
      id: vendor?.id || record?.vendorId || null,
      vendorId: vendor?.id || record?.vendorId || null,
      vendor,
      name: vendorName(vendor),
      status: record?.status || "invited",
      invitedAt: record?.invitedAt || "",
      respondedAt: record?.respondedAt || "",
      sentAt: record?.sentAt || "",
      viewedAt: record?.viewedAt || "",
      invitationExpiresAt: record?.invitationExpiresAt || "",
      emailSentTo: record?.emailSentTo || "",
      emailSentAt: record?.emailSentAt || "",
      vendorCategory: vendor?.vendor_category || vendor?.category || "local",
      vendorType: vendor?.vendor_type || vendor?.type || "reseller",
    };
  }

  normalizeItem(item = {}) {
    return withNormalizedUom({
      ...item,
      quantity: toNumber(item.quantity, 0),
      productName: productName(item.product),
      specifications: item.specifications || item.specs || "",
    });
  }

  normalizeQuotation(quotation = {}) {
    return {
      ...quotation,
      code: quotation?.quotationNo || "",
      vendorName: vendorName(quotation?.vendor),
      totalAmount: toNumber(quotation?.totalAmount ?? quotation?.grandTotal, 0),
      validUntil: normalizeDate(quotation?.validUntil),
      date: normalizeDate(quotation?.quotationDate),
    };
  }

  normalizeItemPreview(item = {}) {
    return {
      ...item,
      productId: item?.productId || item?.productCode || "",
      productName: item?.productName || item?.label || "",
    };
  }

  normalizeRecord(record = {}) {
    const vendors = this.normalizeList(record?.vendors || record?.rfqVendors).map((entry) => this.normalizeVendor(entry));
    const quotations = this.normalizeList(record?.quotations).map((entry) => this.normalizeQuotation(entry));

    return {
      ...record,
      code: record?.rfqNo || "",
      date: normalizeDate(record?.issueDate),
      deadline: normalizeDate(record?.dueDate),
      validityDate: normalizeDate(record?.validityDate),
      sourcePR: record?.purchaseRequisition?.prNo || "",
      estimatedTotal: toNumber(record?.estimatedTotal ?? record?.totalAmount, 0),
      itemsCount: toNumber(record?.itemsCount ?? record?.items_count ?? record?.items?.length, 0),
      vendorsCount: toNumber(record?.vendorsCount ?? record?.rfq_vendors_count ?? vendors.length, 0),
      quotationsCount: toNumber(record?.quotationsCount ?? record?.quotations_count ?? quotations.length, 0),
      targetVendorCategory: record?.targetVendorCategory || "all",
      targetVendorType: record?.targetVendorType || "all",
      vendorsInvited: toNumber(record?.vendorsInvited ?? vendors.length, 0),
      responsesReceived: toNumber(record?.quotationsReceived ?? quotations.length, 0),
      invitedVendors: vendors.map((entry) => entry.vendorId).filter(Boolean),
      invitedVendorNames: vendors.map((entry) => entry.name),
      itemPreview: this.normalizeList(record?.itemPreview).map((item) => this.normalizeItemPreview(item)),
      itemPreviewOverflow: toNumber(record?.itemPreviewOverflow, 0),
      vendors,
      items: this.normalizeList(record?.items).map((entry) => this.normalizeItem(entry)),
      quotations,
      createdAt: record?.createdAt || record?.created_at || "",
      updatedAt: record?.updatedAt || record?.updated_at || "",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  normalizeSummary(summary = {}) {
    const totalMatchingRows = toNumber(summary.totalMatchingRows, 0);
    const totalEstimatedAmount = toNumber(summary.totalEstimatedAmount, 0);
    const overdueCount = toNumber(summary.overdueCount, 0);

    return {
      totalMatchingRows,
      totalEstimatedAmount,
      overdueCount,
      statusCounts: summary?.statusCounts || {},
      vendorResponseCounts: summary?.vendorResponseCounts || {},
      recentRfqs: this.normalizeRecords(summary?.recentRfqs || []),
    };
  }

  normalizeApprovedSectors(sectors = []) {
    return this.normalizeList(sectors).filter((sector) => {
      const status = String(
        sector?.status ?? sector?.approval_status ?? sector?.approvalStatus ?? "",
      ).toLowerCase();

      // If the sector record doesn't carry a status at all, don't hide it —
      // only sectors explicitly marked as something other than "approved"
      // get filtered out.
      return !status || status === "approved";
    });
  }

  normalizeWorkspaceFilters(filters = {}) {
    return {
      companies: this.normalizeList(filters?.companies),
      sectors: this.normalizeApprovedSectors(filters?.sectors),
      categories: this.normalizeList(filters?.categories),
      subCategories: this.normalizeList(filters?.subCategories),
      products: this.normalizeList(filters?.products),
    };
  }

  normalizeRfqBriefWorkspace(workspace = {}) {
    return {
      filters: this.normalizeWorkspaceFilters(workspace?.filters),
    };
  }

  normalizeWorkspace(workspace = {}) {
    return {
      requestBrief: this.normalizeRfqBriefWorkspace(workspace?.requestBrief || {}),
      filters: this.normalizeWorkspaceFilters(workspace?.filters),
      summary: this.normalizeSummary(workspace?.summary || {}),
    };
  }

  normalizeSuggestedVendors(vendors = []) {
    return this.normalizeList(vendors).map((vendor) => ({
      ...vendor,
      id: toNullableId(vendor?.id),
      name: vendorName(vendor),
      vendorCategory: vendor?.vendor_category || vendor?.category || "local",
      vendorType: vendor?.vendor_type || vendor?.type || "reseller",
    }));
  }

  buildItemPayload(item = {}) {
    return {
      productId: toNullableId(item.productId),
      prItemId: toNullableId(item.prItemId),
      quantity: toNumber(item.quantity, 0),
      ...buildUomPayload(item),
      estimatedPrice: toNumber(item.estimatedPrice, 0),
      specifications: item.specifications || null,
      remarks: item.remarks || null,
    };
  }

  buildPayload(values = {}, items = []) {
    return {
      rfqNo: values.rfqNo || null,
      prId: toNullableId(values.prId),
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      title: values.title || "",
      description: values.description || null,
      issueDate: values.issueDate,
      dueDate: values.dueDate,
      validityDate: values.validityDate || null,
      currency: values.currency || "BDT",
      termsConditions: values.termsConditions || [],
      deliveryTerms: values.deliveryTerms || [],
      paymentTerms: values.paymentTerms || [],
      instructions: values.instructions || null,
      targetVendorCategory: values.targetVendorCategory || "all",
      targetVendorType: values.targetVendorType || "all",
      vendorIds: (values.vendorIds || []).map((entry) => toNullableId(entry)).filter(Boolean),
      items: (items || [])
        .filter((entry) => entry?.productId && Number(entry?.quantity) > 0)
        .map((entry) => this.buildItemPayload(entry)),
    };
  }

  // ================= api/v2 Methods =================

  async getAll(params = {}) {
    const url = `${this.baseURL}/api/v2/rfqs${this.buildQuery(params)}`;
    try {
      const response = await this.axios.get(url);
      const payload = response?.data;
      return {
        items: this.normalizeRecords(payload?.data || payload),
        meta: this.normalizePaginationMeta(payload?.meta || {}),
        summary: this.normalizeSummary(payload?.summary || {}),
      };
    } catch (error) {
      throw error;
    }
  }

  async getWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/rfqs/workspace${this.buildQuery(params)}`;
    try {
      const response = await this.axios.get(url);
      return this.normalizeWorkspace(this.unwrapData(response) || {});
    } catch (error) {
      if (error?.response?.status === 404) {
        const limit = Number(params?.limit) || 250;
        const [sectorsRes, categoriesRes, subCategoriesRes, rfqRes] = await Promise.all([
          this.axios.get(`${this.baseURL}/api/v2/sectors/selector${this.buildQuery({ limit })}`),
          this.axios.get(`${this.baseURL}/api/v2/categories/selector${this.buildQuery({ limit })}`),
          this.axios.get(`${this.baseURL}/api/v2/sub-categories/selector${this.buildQuery({ limit })}`),
          this.axios.get(`${this.baseURL}/api/v2/rfq${this.buildQuery({ page: 1, limit })}`),
        ]);
        const rfqPayload = this.unwrapData(rfqRes);
        const rfqList = this.normalizeList(rfqPayload);
        return {
          requestBrief: { filters: { companies: [], sectors: [], categories: [], subCategories: [], products: [] } },
          filters: {
            companies: [],
            sectors: this.normalizeApprovedSectors(this.unwrapData(sectorsRes)),
            categories: this.normalizeList(this.unwrapData(categoriesRes)),
            subCategories: this.normalizeList(this.unwrapData(subCategoriesRes)),
            products: rfqList.map((entry) => ({
              id: entry?.id,
              rfqId: entry?.rfqNo || entry?.code || entry?.id,
              rfqName: entry?.title || entry?.rfqNo || entry?.code || `RFQ ${entry?.id || ""}`.trim(),
              label: entry?.rfqNo || entry?.code || String(entry?.id || ""),
            })),
          },
          summary: this.normalizeSummary({}),
        };
      }
      throw error;
    }
  }

  async getRfqBriefWorkspace(params = {}) {
    const workspace = await this.getWorkspace(params);
    return workspace?.requestBrief || this.normalizeRfqBriefWorkspace({});
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getSummary(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/summary${this.buildQuery(params)}`);
    return this.normalizeSummary(this.unwrapData(response) || {});
  }

  async getSuggestedVendors(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/${id}/suggested-vendors`);
    return this.normalizeSuggestedVendors(response?.data?.data || []);
  }

  async create(values, items = []) {
    const payload = this.buildPayload(values, items);
    const url = payload.prId ? `${this.baseURL}/api/v2/rfqs/from-pr` : `${this.baseURL}/api/v2/rfqs`;
    const response = await this.axios.post(url, payload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values, items = []) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/rfqs/${id}`, this.buildPayload(values, items));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async delete(id) {
    await this.axios.delete(`${this.baseURL}/api/v2/rfqs/${id}`);
    return { id };
  }

  async addVendors(id, vendorIds = []) {
    await this.axios.post(`${this.baseURL}/api/v2/rfqs/${id}/vendors`, { vendorIds });
    return { message: 'Vendors added successfully' };
  }

  async removeVendor(id, vendorId) {
    await this.axios.delete(`${this.baseURL}/api/v2/rfqs/${id}/vendors/${vendorId}`);
    return { message: 'Vendor removed successfully' };
  }

  async send(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/rfqs/${id}/send`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async sendToVendor(id, vendorId) {
    await this.axios.post(`${this.baseURL}/api/v2/rfqs/${id}/send/${vendorId}`);
    return { message: 'RFQ sent to vendor' };
  }

  async close(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/rfqs/${id}/close`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/rfqs/${id}/cancel`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getAnalytics(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/analytics${this.buildQuery(params)}`);
    return this.unwrapData(response) || [];
  }

  async getOverdue() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/rfqs/overdue`);
    return this.unwrapData(response) || [];
  }
}

export default RfqService;