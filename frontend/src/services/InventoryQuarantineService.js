import ServiceBase from "./ServiceBase";

class InventoryQuarantineService extends ServiceBase {
  async getReport(params = {}) {
    const query = this.buildQuery({
      startDate: params.startDate || undefined,
      endDate: params.endDate || undefined,

      pointIds: params.pointIds || undefined,
      productIds: params.productIds || undefined,

      quarantineStatus:
        params.quarantineStatus || undefined,
    });

    const url = `${this.baseURL}/api/v2/quarantine-dashboard${query}`;

    const res = await this.axios.get(url);

    return (
      res?.data?.data || {
        filters: {},
        summary: {},
        cards: [],
        chart: [],
        table: [],
        breakdown: {
          productWise: [],
        },
        data: [],
      }
    );
  }
}

export default InventoryQuarantineService;