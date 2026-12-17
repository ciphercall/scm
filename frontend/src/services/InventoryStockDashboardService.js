import ServiceBase from "./ServiceBase";

function cleanParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, v]) => v !== "" && v !== null && v !== undefined,
    ),
  );
}

function serializeArrayParams(params = {}) {
  return {
    ...params,
    sectorIds: Array.isArray(params.sectorIds)
      ? params.sectorIds.join(",")
      : params.sectorIds,
    productIds: Array.isArray(params.productIds)
      ? params.productIds.join(",")
      : params.productIds,
    companyIds: Array.isArray(params.companyIds)
      ? params.companyIds.join(",")
      : params.companyIds,
    vehicleIds: Array.isArray(params.vehicleIds)
      ? params.vehicleIds.join(",")
      : params.vehicleIds,
    userIds: Array.isArray(params.userIds)
      ? params.userIds.join(",")
      : params.userIds,
  };
}

class InventoryStockDashboardService extends ServiceBase {
  /**
   * @param {Object} params
   * @param {string} [params.start_date] YYYY-MM-DD
   * @param {string} [params.end_date] YYYY-MM-DD
   * @param {number[]|number} [params.sectorIds]
   * @param {number[]|number} [params.productIds]
   * @param {number[]|number} [params.companyIds]
   * @param {number[]|number} [params.vehicleIds]
   * @param {number[]|number} [params.userIds]
   * @param {number} [params.expiryWithinDays]
   */
  async getDashboard(params = {}) {
    const query = serializeArrayParams(cleanParams(params));

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboards/inventory-stock-dashboard${this.buildQuery(
        query,
      )}`,
    );

    return this.unwrapData(response) || response?.data?.data || {};
  }
}

export default InventoryStockDashboardService;