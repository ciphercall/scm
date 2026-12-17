import ServiceBase from "./ServiceBase";
import { normalizeProduct, normalizeSector, toNumber } from "./ScmBatch12Utils";

class StockAlertConfigurationService extends ServiceBase {
  normalizeRecord(record = {}) {
    const product = normalizeProduct(record?.product);
    const sector = normalizeSector(record?.sector);

    return {
      ...record,
      id: record?.id || null,
      companyId: record?.companyId ?? record?.company?.id ?? null,
      companyName: record?.company?.nameEn || record?.company?.nameBn || record?.company?.name || "",
      sectorId: sector.id || record?.sectorId || null,
      sectorName: sector.name || record?.sector?.salesPointName || "",
      productId: product.id || record?.productId || null,
      productName: product.name || "",
      sku: product.sku || "",
      minQty: record?.minQty ?? null,
      maxQty: record?.maxQty ?? null,
      reorderLevel: record?.reorderLevel ?? null,
      safetyStock: record?.safetyStock ?? null,
      isActive: Boolean(record?.isActive ?? true),
      remarks: record?.remarks || "",
      updatedByName: record?.updatedByUser?.name || "",
      updatedAt: record?.updated_at || record?.updatedAt || null,
    };
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-alert-configurations${this.buildQuery(params)}`,
    );
    const payload = response?.data || {};
    const items = this.normalizeList(payload?.data || []).map((row) =>
      this.normalizeRecord(row),
    );

    return {
      items,
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getSummary(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-alert-configurations/summary${this.buildQuery(params)}`,
    );
    const data = this.unwrapData(response) || {};

    return {
      total: toNumber(data.total, 0),
      active: toNumber(data.active, 0),
      inactive: toNumber(data.inactive, 0),
      lowStock: toNumber(data.lowStock, 0),
    };
  }

  async get(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-alert-configurations/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response) || {});
  }

  async create(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock-alert-configurations`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || {});
  }

  async update(id, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/stock-alert-configurations/${id}`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || {});
  }

  async deactivate(id) {
    const response = await this.axios.delete(
      `${this.baseURL}/api/v2/stock-alert-configurations/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response) || {});
  }

  /**
   * @returns {{ configured: number[], missing: number[] }}
   */
  async check({ sectorId, productIds = [] } = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock-alert-configurations/check`,
      {
        sectorId: Number(sectorId),
        productIds: (productIds || []).map((id) => Number(id)).filter(Boolean),
      },
    );
    const data = this.unwrapData(response) || {};

    return {
      configured: (data.configured || []).map((id) => Number(id)),
      missing: (data.missing || []).map((id) => Number(id)),
    };
  }
}

export default StockAlertConfigurationService;
