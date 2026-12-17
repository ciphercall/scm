import ServiceBase from "./ServiceBase";

class StockReturnDestinationService extends ServiceBase {
  async getMeta({ sourceSectorId }) {
    const params = new URLSearchParams();

    if (sourceSectorId) {
      params.append("sourceSectorId", String(sourceSectorId));
    }

    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-return-destinations/meta?${params.toString()}`
    );

    return this.unwrapData(response)?.data || this.unwrapData(response) || {};
  }
}

export default StockReturnDestinationService;