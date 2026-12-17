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

class ReplenishmentService extends ServiceBase {
  normalizeRecommendation(record = {}) {
    return {
      ...record,
      id: record?.id || null,
      companyId: toNullableId(record?.companyId),
      productId: toNullableId(record?.productId ?? record?.product?.id),
      productName: record?.product?.productName || record?.product?.name || "-",
      productCode: record?.product?.productId || record?.product?.sku || "-",
      sectorId: toNullableId(record?.sectorId ?? record?.sector?.id),
      sectorName: record?.sector?.name || "All sectors",
      vendorId: toNullableId(record?.vendorId ?? record?.vendor?.id),
      vendorName: record?.vendor?.display_name || record?.vendor?.legal_name || record?.vendor?.name || "-",
      policyId: toNullableId(record?.policyId ?? record?.policy?.id),
      convertedRequestId: toNullableId(record?.convertedRequestId ?? record?.convertedRequest?.id),
      currentAvailableQty: toNumber(record?.currentAvailableQty, 0),
      onOrderQty: toNumber(record?.onOrderQty, 0),
      inTransitQty: toNumber(record?.inTransitQty, 0),
      dailyDemandRate: toNumber(record?.dailyDemandRate, 0),
      stockCoverDays: toNumber(record?.stockCoverDays, 0),
      leadTimeDays: toNumber(record?.leadTimeDays, 0),
      recommendedQty: toNumber(record?.recommendedQty, 0),
      reason: record?.reason || "",
      status: record?.status || "open",
      createdAt: record?.created_at || record?.createdAt || "",
      updatedAt: record?.updated_at || record?.updatedAt || "",
    };
  }

  normalizeRecommendations(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecommendation(record));
  }

  async getRecommendations(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/replenishment/recommendations${this.buildQuery(params)}`);
    return this.normalizeRecommendations(this.unwrapData(response));
  }

  async run(params = {}) {
    const payload = {};

    if (params.companyId) {
      payload.companyId = toNullableId(params.companyId);
    }

    const response = await this.axios.post(`${this.baseURL}/api/v2/replenishment/run`, payload);

    return {
      items: this.normalizeRecommendations(this.unwrapData(response)),
      queued: Boolean(response?.data?.queued),
      message: response?.data?.message || "",
    };
  }

  async convertToRequest(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/replenishment/recommendations/${id}/convert-to-request`,
      {
        sectorId: toNullableId(payload.sectorId),
        departmentId: toNullableId(payload.departmentId),
        projectId: toNullableId(payload.projectId),
        requestType: payload.requestType || undefined,
        priority: payload.priority || undefined,
        requiredDate: payload.requiredDate || undefined,
        reason: payload.reason || undefined,
        justification: payload.justification || undefined,
      }
    );

    return this.unwrapData(response);
  }
}

export default ReplenishmentService;