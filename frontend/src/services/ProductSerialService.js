import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function normalizeProduct(record = {}) {
  const product = record?.product || {};

  return {
    id: record?.productId || product?.id || null,
    name: product?.name || product?.productName || record?.productName || "-",
    sku: product?.sku || product?.productId || record?.sku || "-",
  };
}

function normalizeSector(record = {}) {
  const sector = record?.sector || {};

  return {
    id: record?.sectorId || sector?.id || null,
    name: sector?.name || record?.sectorName || "-",
  };
}

/**
 * Read client for the per-serial registry (GET /api/v2/product-serials and
 * /api/v2/products/{id}/serials). Rows are maintained server-side by every
 * serial-touching flow — this service only queries them.
 */
class ProductSerialService extends ServiceBase {
  normalizeRecord(record = {}) {
    const product = normalizeProduct(record);
    const sector = normalizeSector(record);

    return {
      ...record,
      id: record?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      sectorId: sector.id,
      sectorName: sector.name,
      serialNo: record?.serialNo || "",
      status: record?.status || "unknown",
      isTerminal: Boolean(record?.isTerminal),
      stockId: toNumber(record?.stockId, 0) || null,
      stockCondition: record?.stockCondition || "good",
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      createdAt: record?.createdAt || "",
      updatedAt: record?.updatedAt || "",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/product-serials${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getByProduct(productId, params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/products/${productId}/serials${this.buildQuery(params)}`,
    );
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }
}

export default new ProductSerialService();
