import ServiceBase from "./ServiceBase";

class PurchaseOrderReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const filters = Object.fromEntries(
      Object.entries(params).filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      ),
    );
    const query = this.buildQuery(filters);
    const url = `${this.baseURL}/api/v2/purchase-order-reports/${tab}${query}`;
    const res = await this.axios.get(url);
    return res?.data?.data || { rows: [], summary: {}, filters: {} };
  }

  // Distinct values for the searchable filter dropdowns (poNo, prNo, requestNo, grnNo, invoiceNo, vendor, concern).
  async getOptions(field) {
    const res = await this.axios.get(`${this.baseURL}/api/v2/purchase-order-reports/options/${field}`);
    return Array.isArray(res?.data?.data) ? res.data.data : [];
  }
}

export default PurchaseOrderReportService;
