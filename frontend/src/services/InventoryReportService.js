import ServiceBase from "./ServiceBase";

class InventoryReportService extends ServiceBase {
  async getReport(tab, params = {}) {
    const query = this.buildQuery({
      companyId: params.companyId || undefined,
      sectorId: params.sectorId || undefined,
      productId: params.productId || undefined,
      categoryId: params.categoryId || undefined,
      unitId: params.unitId || undefined,
      vendorId: params.vendorId || undefined,
      departmentId: params.departmentId || undefined,
      fromSectorId: params.fromSectorId || undefined,
      toSectorId: params.toSectorId || undefined,
      transferStatus: params.transferStatus || undefined,
      varianceStatus: params.varianceStatus || undefined,
      cycleCountId: params.cycleCountId || undefined,
      asOfDate: params.asOfDate || undefined,
      fromDate: params.fromDate || undefined,
      toDate: params.toDate || undefined,
    });
    const url = `${this.baseURL}/api/v2/inventory-reports/${tab}${query}`;
    const res = await this.axios.get(url);
    return res?.data?.data || { rows: [], summary: {}, filters: {} };
  }
}

export default InventoryReportService;
