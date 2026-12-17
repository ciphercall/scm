import ServiceBase from "./ServiceBase";

class ProductReportService extends ServiceBase {
  async getProductCountReport(params = {}) {
    try {
      const {
        groupBy = "category",
        search = "",
        companyId = "",
        sectorId = "",
        categoryId = "",
        brandId = "",
        uomGroupId = "",
        status = "",
        from = "",
        to = "",
      } = params;
      const query = this.buildQuery({
        groupBy,
        search: search || undefined,
        companyId: companyId || undefined,
        sectorId: sectorId || undefined,
        categoryId: categoryId || undefined,
        brandId: brandId || undefined,
        uomGroupId: uomGroupId || undefined,
        status: status || undefined,
        from: from || undefined,
        to: to || undefined,
      });
      const url = `${this.baseURL}/api/v2/reports/product-count${query}`;
      const res = await this.axios.get(url);

      return res?.data?.data || { groupBy, tree: [], grandTotal: { count: 0, baseValue: 0, stockValue: 0 } };
    } catch (err) {
      throw err;
    }
  }

  async getProductStockMovementReport(params = {}) {
    try {
      const { from = "", to = "", search = "", companyId = "", sectorId = "" } = params;
      const query = this.buildQuery({
        from: from || undefined,
        to: to || undefined,
        search: search || undefined,
        companyId: companyId || undefined,
        sectorId: sectorId || undefined,
      });
      const url = `${this.baseURL}/api/v2/reports/product-stock-movement${query}`;
      const res = await this.axios.get(url);

      return res?.data?.data || { from, to, tree: [], grandTotal: {} };
    } catch (err) {
      throw err;
    }
  }
}

export default ProductReportService;
