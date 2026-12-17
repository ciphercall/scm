// ─────────────────────────────────────────────────────────────────────────────
// inventory-dashboard/ProductCategoryLookupService.js
//
// NOTE: I don't have visibility into your real product-category endpoint, so
// this guesses `/api/v2/product-categories`. If that 404s, the Category
// dropdown just stays empty (it's called in a try/catch, so it never breaks
// the dashboard) — swap `this.endpoint` below for your actual route.
// ─────────────────────────────────────────────────────────────────────────────
import ServiceBase from "@/services/ServiceBase";

class ProductCategoryLookupService extends ServiceBase {
  endpoint = "/api/v2/product-categories";

  async getAll() {
    const response = await this.axios.get(`${this.baseURL}${this.endpoint}`);
    const data = this.unwrapData(response) || response?.data?.data || response?.data || [];
    return Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  }
}

export default ProductCategoryLookupService;
