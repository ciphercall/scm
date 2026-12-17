import ServiceBase from "./ServiceBase";

// Strip empty/undefined values so the query string stays clean and the
// controller's `$request->filled(...)` checks behave predictably.
function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v !== "" && v !== null && v !== undefined),
  );
}

class ProcurementReportService extends ServiceBase {
  async getPrPoCycle(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/procurement-reports/pr-po-cycle${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(this.unwrapData(response) || response?.data?.data || []);
  }

  async getQuotationComparison(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/procurement-reports/quotation-comparison${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(this.unwrapData(response) || response?.data?.data || []);
  }

  async getOutstandingPo(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/procurement-reports/outstanding-po${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(this.unwrapData(response) || response?.data?.data || []);
  }

  async getPrAging(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/procurement-reports/pr-aging${this.buildQuery(cleanParams(params))}`,
    );
    return this.normalizeList(this.unwrapData(response) || response?.data?.data || []);
  }

  async getFilterOptions(report, field, search = "") {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/procurement-reports/${report}/filter-options${this.buildQuery(
        cleanParams({ field, search }),
      )}`,
    );
    return this.normalizeList(this.unwrapData(response) || response?.data?.data || []);
  }

}

export default ProcurementReportService;
