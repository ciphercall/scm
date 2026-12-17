import ServiceBase from "./ServiceBase";

class SupplierInvoiceReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const filters = Object.fromEntries(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""),
    );
    const query = this.buildQuery(filters);
    const res = await this.axios.get(`${this.baseURL}/api/v2/supplier-invoice-reports/${tab}${query}`);
    return res?.data?.data || { rows: [], summary: {}, filters: {} };
  }

  // Distinct values for the searchable dropdowns (invoiceNo, poNo, grnNo, vendor).
  async getOptions(field) {
    const res = await this.axios.get(`${this.baseURL}/api/v2/supplier-invoice-reports/options/${field}`);
    return Array.isArray(res?.data?.data) ? res.data.data : [];
  }
}

export default SupplierInvoiceReportService;
