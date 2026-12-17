import ServiceBase from "./ServiceBase";

class VendorPerformanceReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const filters = {};
    for (const key of [
      "companyId",
      "vendorId",
      "productId",
      "categoryId",
      "status",
      "fromDate",
      "toDate",
      "grade",
      "performance",
      "expiringDays",
      "otifStatus",
      "responseStatus",
    ]) {
      const raw = params[key];
      const value =
        raw && typeof raw === "object" ? (raw.value ?? raw.id) : raw;
      if (value !== undefined && value !== null && value !== "")
        filters[key] = value;
    }
    const query = this.buildQuery(filters);
    const res = await this.axios.get(
      `${this.baseURL}/api/v2/vendor-performance-reports/${tab}${query}`,
    );
    const body = res?.data;
    if (body?.success === false)
      throw new Error(body.message || "Vendor report failed.");
    const payload = body?.data ?? body;
    if (!Array.isArray(payload?.rows))
      throw new Error("Invalid vendor report API response.");
    return {
      ...payload,
      summary: payload.summary ?? { rowCount: payload.rows.length },
      filters: payload.filters ?? filters,
    };
  }
}

export default VendorPerformanceReportService;
