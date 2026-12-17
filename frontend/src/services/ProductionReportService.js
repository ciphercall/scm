import ServiceBase from "./ServiceBase";

class ProductionReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const filters = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      ),
    );
    const query = this.buildQuery(filters);
    const url = `${this.baseURL}/api/v2/production-reports/${tab}${query}`;
    const res = await this.axios.get(url);
    return res?.data?.data || { rows: [], summary: {}, filters: {} };
  }
}

export default ProductionReportService;
