import ServiceBase from "./ServiceBase";

function queryString(filters = {}) {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value === null || value === undefined || value === "") return;
    if (Array.isArray(value)) {
      value.filter(x => x !== null && x !== undefined && x !== "").forEach(x => query.append(`${key}[]`, String(x)));
    } else query.append(key, typeof value === "boolean" ? (value ? "1" : "0") : String(value));
  });
  return query.toString() ? `?${query.toString()}` : "";
}
export default class TransferReceiveReportService extends ServiceBase {
  async fetchTab(tab, filters = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/transfer-receive-reports/${tab}${queryString(filters)}`);
    return response.data?.data || [];
  }
  transfers(filters) { return this.fetchTab("transfers", filters); }
  receives(filters) { return this.fetchTab("receives", filters); }
  reconciliation(filters) { return this.fetchTab("reconciliation", filters); }
  summary(filters) { return this.fetchTab("summary", filters); }
  transfer_labour(filters) { return this.fetchTab("transfer-labour", filters); }
  receive_labour(filters) { return this.fetchTab("receive-labour", filters); }
  async options() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/transfer-receive-reports/options`);
    return response.data;
  }
}
