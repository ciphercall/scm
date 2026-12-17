import ServiceBase from "./ServiceBase";

class ProcurementAuditReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const filters = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      ),
    );
    const query = this.buildQuery(filters);
    const url = `${this.baseURL}/api/v2/procurement-audit-reports/${tab}${query}`;
    const res = await this.axios.get(url);
    return res?.data?.data || { rows: [], summary: {}, filters: {} };
  }

  // Full document trail for one PR (not used by the table UI yet)
  async getTrail(prId) {
    const url = `${this.baseURL}/api/v2/procurement-audit-reports/trail/${prId}`;
    const res = await this.axios.get(url);
    return res?.data?.data || null;
  }
}

export default ProcurementAuditReportService;
