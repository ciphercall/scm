import ServiceBase from "./ServiceBase";

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined,
    ),
  );
}

class OverallSupplyChainDashboardService extends ServiceBase {
  /**
   * @param {Object} params
   * @param {string} [params.start_date] YYYY-MM-DD
   * @param {string} [params.end_date] YYYY-MM-DD
   * @param {number[]|number} [params.sectorIds]
   * @param {number[]|number} [params.companyIds]
   * @param {number[]|number} [params.vendorIds]
   * @param {number[]|number} [params.productIds]
   * @param {number[]|number} [params.categoryIds]
   */
  async getDashboard(params = {}) {
  const cleaned = cleanParams(params);
  
  Object.keys(cleaned).forEach((key) => {
    if (Array.isArray(cleaned[key])) {
      cleaned[key] = cleaned[key].join(",");
    }
  });

  const response = await this.axios.get(
    `${this.baseURL}/api/v2/dashboards/overall-supply-chain-dashboard${this.buildQuery(cleaned)}`
  );

  return this.unwrapData(response) || response?.data?.data || {};
}
}

export default OverallSupplyChainDashboardService;
