import ServiceBase from './ServiceBase';
export default class InventoryAuditReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const filters = Object.fromEntries(Object.entries(params).filter(([,v]) => v !== '' && v !== null && v !== undefined));
    const res = await this.axios.get(`${this.baseURL}/api/v2/inventory-audit-reports/${tab}${this.buildQuery(filters)}`);
    const payload = res?.data?.data;
    if (!payload || !Array.isArray(payload.rows)) throw new Error('Invalid inventory report response');
    return payload;
  }
}
