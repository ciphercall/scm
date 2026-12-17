import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, normalizeVendor, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";
import { normalizeReturnHistoryRows } from "@/utils/stockReturnDestinationUtils";

class WarrantyService extends ServiceBase {
  normalizeWarranty(record = {}) {
    const product = normalizeProduct(record?.product);
    const vendor = normalizeVendor(record?.vendor);

    return {
      ...record,
      id: record?.id || null,
      code: record?.serialNo || record?.assetTag || `Warranty ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      productId: record?.productId || product.id,
      productName: product.name,
      vendorId: record?.vendorId || vendor.id,
      vendorName: vendor.name,
      warrantyStartDate: normalizeDate(record?.warrantyStartDate),
      warrantyEndDate: normalizeDate(record?.warrantyEndDate),
      warrantyMonths: toNumber(record?.warrantyMonths, 0),
      warrantyType: record?.warrantyType || "manufacturer",
      status: record?.status || "active",
      remarks: record?.remarks || "",
    };
  }

  normalizeClaim(record = {}) {
    const warranty = this.normalizeWarranty(record?.warranty || {});

    return {
      ...record,
      id: record?.id || null,
      code: record?.claimNo || `Claim ${record?.id || ""}`.trim(),
      warrantyId: record?.warrantyId || warranty.id,
      warrantyCode: warranty.code,
      productId: warranty.productId,
      productName: warranty.productName,
      vendorId: warranty.vendorId,
      vendorName: warranty.vendorName,
      claimDate: normalizeDate(record?.claimDate),
      issueOccurredDate: normalizeDate(record?.issueOccurredDate),
      issueTitle: record?.issueTitle || "",
      issueDescription: record?.issueDescription || "",
      claimType: record?.claimType || "repair",
      claimAmount: toNumber(record?.claimAmount, 0),
      approvedAmount: toNumber(record?.approvedAmount, 0),
      resolution: record?.resolution || "",
      resolutionDetails: record?.resolutionDetails || "",
      vendorTicketNo: record?.vendorTicketNo || "",
      vendorRemarks: record?.vendorRemarks || "",
      remarks: record?.remarks || "",
      status: record?.status || "draft",
      createdByName: normalizeName(record?.creator),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      canEdit: record?.status === "draft",
      canSubmit: record?.status === "draft",
      canAcknowledge: record?.status === "submitted",
      canStartProcessing: record?.status === "acknowledged",
      canComplete: ["acknowledged", "in_process"].includes(record?.status),
      canReject: record?.status !== "completed" && record?.status !== "rejected" && record?.status !== "cancelled",
      canCancel: record?.status !== "completed" && record?.status !== "cancelled",
      items: this.normalizeList(record?.items),
      stockReturnHistory: normalizeReturnHistoryRows(record?.returnItems),
      sourceSectorId: record?.items?.[0]?.stock?.sectorId || record?.items?.[0]?.stock?.sector?.id || null,
      sourceSectorName: record?.items?.[0]?.stock?.sector?.name || "-",
      companyId: record?.companyId || record?.warranty?.companyId || null,
    };
  }

  normalizeClaims(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeClaim(record));
  }

  normalizeWarranties(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeWarranty(record));
  }

  async getWarranties(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/warranties${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeWarranties(payload?.data || payload);
    return {
      items: normalized,
      meta: payload?.meta || { total: normalized.length },
    };
  }

  async getWarranty(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/warranties/${id}`);
    return this.normalizeWarranty(this.unwrapData(response));
  }

  async createWarranty(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranties`, values);
    return this.normalizeWarranty(this.unwrapData(response));
  }

  async updateWarranty(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/warranties/${id}`, values);
    return this.normalizeWarranty(this.unwrapData(response));
  }

  async voidWarranty(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranties/${id}/void`, values);
    return this.normalizeWarranty(this.unwrapData(response));
  }

  async transferWarranty(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranties/${id}/transfer`, values);
    return this.normalizeWarranty(this.unwrapData(response) || { id, ...values, status: "transferred" });
  }

  async getProducts() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/products/selector?status=approved&limit=500`);
    const raw = this.normalizeList(this.unwrapData(response));
    return raw.map((p) => ({
      id: p.id,
      name: p.label || p.productName || p.name || `Product ${p.id}`,
      companyId: p.companyId || null,
    }));
  }

  async getVendors() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/vendors/selector?approval_status=approved&status=active&limit=500`);
    const raw = this.normalizeList(this.unwrapData(response));
    return raw.map((v) => {
      const vendorName = v.displayName || v.display_name || v.legal_name || v.name || v.vendorName || `Vendor ${v.id}`;
      const vendorNo = v.vendorNo || v.vendor_code || v.vendorCode || "";
      const category = v.vendorCategory || v.vendor_category || v.category || "";

      return {
        id: v.id,
        name: [vendorName, vendorNo, category].filter(Boolean).join(" | "),
        vendorName,
        vendorNo,
        category,
      };
    });
  }

  async getClaims(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/warranty-claims${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeClaims(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getClaim(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/warranty-claims/${id}`);
    return this.normalizeClaim(this.unwrapData(response));
  }

  async createClaim(warrantyId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranties/${warrantyId}/claims`, values);
    return this.normalizeClaim(this.unwrapData(response));
  }

  async updateClaim(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/warranty-claims/${id}`, values);
    return this.normalizeClaim(this.unwrapData(response) || { id, ...values });
  }

  async submitClaim(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranty-claims/${id}/submit`);
    return this.normalizeClaim(this.unwrapData(response) || { id });
  }

  async acknowledgeClaim(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranty-claims/${id}/acknowledge`, values);
    return this.normalizeClaim(this.unwrapData(response) || { id, ...values });
  }

  async startProcessingClaim(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranty-claims/${id}/start-processing`);
    return this.normalizeClaim(this.unwrapData(response) || { id });
  }

  async completeClaim(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranty-claims/${id}/complete`, values);
    return this.normalizeClaim(this.unwrapData(response) || { id, ...values });
  }

  async rejectClaim(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranty-claims/${id}/reject`, values);
    return this.normalizeClaim(this.unwrapData(response) || { id, ...values });
  }

  async cancelClaim(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/warranty-claims/${id}/cancel`, values);
    return this.normalizeClaim(this.unwrapData(response) || { id, ...values, status: "cancelled" });
  }
}

export default WarrantyService;