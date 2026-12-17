import ServiceBase from "./ServiceBase";

class FinancialAuditReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const query = this.buildQuery({
      companyId: params.companyId || undefined,
      vendorId: params.vendorId || undefined,
      productId: params.productId || undefined,
      sectorId: params.sectorId || undefined,
      asOfDate: params.asOfDate || undefined,
      fromDate: params.fromDate || undefined,
      toDate: params.toDate || undefined,
      status: params.status || undefined,
      documentType: params.documentType || undefined,
      noteType: params.noteType || undefined,
    });
    const url = `${this.baseURL}/api/v2/financial-audit-reports/${tab}${query}`;
    const res = await this.axios.get(url);
    return res?.data?.data || { rows: [], summary: {}, filters: {} };
  }
}

export default FinancialAuditReportService;
