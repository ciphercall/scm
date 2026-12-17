import ServiceBase from "./ServiceBase";

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined,
    ),
  );
}

class QuarantineDashboardService extends ServiceBase {
  /**
   * @param {Object} params
   * @param {string} [params.startDate] YYYY-MM-DD
   * @param {string} [params.endDate] YYYY-MM-DD
   * @param {number[]} [params.pointIds]  quarantine sector/point IDs
   * @param {number[]} [params.productIds]
   * @param {string[]} [params.quarantineStatus]
   */
  async getDashboard(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboards/quarantine-wastage-dashboard${this.buildQuery(
        cleanParams(params),
      )}`,
    );

    // Unlike QcReceivingDashboardService (which lists rows), this endpoint
    // returns a single report object — not a list — so no normalizeList().
    return this.unwrapData(response) || response?.data?.data || {};
  }
}

export default QuarantineDashboardService;
