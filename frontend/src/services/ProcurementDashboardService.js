import ServiceBase from "./ServiceBase";

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined,
    ),
  );
}

class ProcurementDashboardService extends ServiceBase {
  async getDashboard(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboards/procurement-dashboard${this.buildQuery(
        cleanParams(params),
      )}`,
    );

    return this.unwrapData(response) || response?.data?.data || {};
  }
}

export default ProcurementDashboardService;