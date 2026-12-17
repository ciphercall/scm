import ServiceBase from "@/services/ServiceBase";

class DashboardHubService extends ServiceBase {
  async getMeta() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/dashboard-hub/meta`);
    return this.unwrapData(response) || { tabs: [], presets: [], defaultRange: {} };
  }

  buildRangeQuery(range = {}) {
    const params = new URLSearchParams();
    if (range.startDate) params.set("start_date", range.startDate);
    if (range.endDate) params.set("end_date", range.endDate);
    if (range.companyId) params.set("company_id", range.companyId);
    if (range.sectorId) params.set("sector_id", range.sectorId);
    const query = params.toString();
    return query ? `?${query}` : "";
  }

  async getSummaryCards(tab, range) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboard-hub/${tab}/summary-cards${this.buildRangeQuery(range)}`,
    );
    return this.unwrapData(response) || { cards: [] };
  }

  async getChart(tab, chartKey, range) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboard-hub/${tab}/charts/${chartKey}${this.buildRangeQuery(range)}`,
    );
    return this.unwrapData(response) || { chartType: "bar", series: [] };
  }

  async getTable(tab, tableKey, range) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboard-hub/${tab}/tables/${tableKey}${this.buildRangeQuery(range)}`,
    );
    return this.unwrapData(response) || { columns: [], rows: [] };
  }
}

export default DashboardHubService;
