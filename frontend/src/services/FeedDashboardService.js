import ServiceBase from "./ServiceBase";

class FeedDashboardService extends ServiceBase {
  async getFeedOrderSummary({
    sectorId = "",
    productId = "",
    salesPerson = "",
    dealerId = "",
    startDate = "",
    endDate = "",
    page = 1,
    limit = 2000,
  }) {
    try {
      const params = new URLSearchParams();

      if (sectorId) params.append("sectorId", sectorId);
      if (productId) params.append("productId", productId);
      if (salesPerson) params.append("salesPerson", salesPerson);
      if (dealerId) params.append("dealerId", dealerId);
      if (startDate && endDate) {
        params.append("startDate", startDate);
        params.append("endDate", endDate);
      }
      params.append("page", page);
      params.append("limit", limit);

      const url = `${
        this.baseURL
      }/api/v2/feed-order-summary-report?${params.toString()}`;

      const res = await this.axios.get(url);
      //return res?.data?.data || [];
      //return res?.data;
      return res?.data ?? [];
    } catch (error) {
      console.error("Error fetching feed order summary:", error);
      throw error;
    }
  }

  async getChicksOrderSummary({
    sectorId = "",
    pId = "",
    salesPerson = "",
    dealerId = "",
    startDate = "",
    endDate = "",
    page = 1,
    limit = 2000,
  }) {
    try {
      const params = new URLSearchParams();

      if (sectorId) params.append("sectorId", sectorId);
      if (pId) params.append("pId", pId);
      if (salesPerson) params.append("salesPerson", salesPerson);
      if (dealerId) params.append("dealerId", dealerId);
      if (startDate && endDate) {
        params.append("startDate", startDate);
        params.append("endDate", endDate);
      }
      params.append("page", page);
      params.append("limit", limit);

      const url = `${
        this.baseURL
      }/api/v2/chicks-order-summary-report?${params.toString()}`;

      const res = await this.axios.get(url);
      //return res?.data?.data || [];
      //return res?.data;
      return res?.data ?? [];
    } catch (error) {
      console.error("Error fetching chicks order summary:", error);
      throw error;
    }
  }
}
export default FeedDashboardService;
