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
    bomIds: Array.isArray(params.bomIds)
      ? params.bomIds.join(",")
      : params.bomIds,
    workOrderIds: Array.isArray(params.workOrderIds)
      ? params.workOrderIds.join(",")
      : params.workOrderIds,
    companyIds: Array.isArray(params.companyIds)
      ? params.companyIds.join(",")
      : params.companyIds,
    userIds: Array.isArray(params.userIds)
      ? params.userIds.join(",")
      : params.userIds,
  };
}

class ProductionDashboardService extends ServiceBase {
  /**
   * @param {Object} params
   * @param {string} [params.start_date] YYYY-MM-DD
   * @param {string} [params.end_date] YYYY-MM-DD
   * @param {number[]|number} [params.sectorIds]
   * @param {number[]|number} [params.productIds]
   * @param {number[]|number} [params.bomIds]
   * @param {number[]|number} [params.workOrderIds]
   * @param {number[]|number} [params.companyIds]
   * @param {number[]|number} [params.userIds]
   * @param {string|string[]} [params.workOrderStatus]
   * @param {string|string[]} [params.outputStatus]
   * @param {string|string[]} [params.qcStatus]
   * @param {string|string[]} [params.productionType]
   * @param {string|string[]} [params.priority]
   */
  async getDashboard(params = {}) {
    const query = serializeArrayParams(cleanParams(params));

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/dashboards/production-dashboard${this.buildQuery(
        query,
      )}`,
    );

    return this.unwrapData(response) || response?.data?.data || {};
  }
}

export default ProductionDashboardService;
