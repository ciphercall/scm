import ServiceBase from "./ServiceBase";
import { normalizeProduct, normalizeSector, toNumber } from "./ScmBatch12Utils";
import StockService from "./StockService";

class SectorStockService extends ServiceBase {
  constructor() {
    super();
    this.stockService = new StockService();
  }

  normalizeOverview(payload = {}) {
    const sector = normalizeSector(payload?.sector);

    return {
      sector,
      totalQty: toNumber(payload?.totalQty, 0),
      totalValue: toNumber(payload?.totalValue, 0),
      goodQty: toNumber(payload?.goodQty, 0),
      usedQty: toNumber(payload?.usedQty, 0),
      inCustodyQty: toNumber(payload?.inCustodyQty, 0),
      quarantineQty: toNumber(payload?.quarantineQty, 0),
      inRepairQty: toNumber(payload?.inRepairQty, 0),
      warrantyHoldQty: toNumber(payload?.warrantyHoldQty, 0),
      custodyOutQty: toNumber(payload?.custodyOutQty, 0),
      lowStockCount: toNumber(payload?.lowStockCount, 0),
    };
  }

  normalizePolicy(record = {}) {
    const product = normalizeProduct(record?.product);

    return {
      ...record,
      id: record?.id || null,
      sectorId: record?.sectorId || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      minQty: record?.minQty ?? record?.minQuantity ?? null,
      maxQty: record?.maxQty ?? null,
      reorderLevel: record?.reorderLevel ?? product.reorderLevel ?? null,
      safetyStock: record?.safetyStock ?? null,
      isActive: Boolean(record?.isActive ?? true),
      remarks: record?.remarks || "",
    };
  }

  normalizeMovement(record = {}) {
    const product = normalizeProduct(record);

    return {
      ...record,
      id: record?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      transactionType: record?.transactionType || "",
      referenceNo: record?.referenceNo || "",
      inQty: toNumber(record?.inQty, 0),
      outQty: toNumber(record?.outQty, 0),
      transactionDate: record?.transactionDate
        ? String(record.transactionDate).slice(0, 10)
        : "",
    };
  }

  async getOverview(sectorId) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/sector-stock/${sectorId}/overview`,
    );
    return this.normalizeOverview(this.unwrapData(response) || {});
  }

  async getProducts(sectorId, params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/sector-stock/${sectorId}/products${this.buildQuery(params)}`,
    );
    const payload = response?.data || {};
    // Raw audit timestamps, kept verbatim so print payloads can render them.
    const items = this.stockService
      .normalizeCurrentSnapshotRecords(payload?.data || [])
      .map((row) => ({
        ...row,
        createdAt:
          row?.createdAt ?? row?.created_at ?? row?.timestamps?.createdAt ?? null,
        updatedAt:
          row?.updatedAt ?? row?.updated_at ?? row?.timestamps?.updatedAt ?? null,
      }));

    return {
      items,
      meta: this.normalizePaginationMeta(payload?.meta || {}),
      summary: this.stockService.normalizeCurrentSnapshotSummary(payload?.summary || {}),
    };
  }

  async getPolicies(sectorId) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/sector-stock/${sectorId}/policies`,
    );
    return this.normalizeList(this.unwrapCollection(response)).map((entry) =>
      this.normalizePolicy(entry),
    );
  }

  async savePolicy(sectorId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/sector-stock/${sectorId}/policies`,
      values,
    );
    return this.normalizePolicy(this.unwrapData(response));
  }

  async updatePolicy(policyId, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/sector-stock/policies/${policyId}`,
      values,
    );
    return this.normalizePolicy(this.unwrapData(response));
  }

  async getMovements(sectorId, params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/sector-stock/${sectorId}/movements${this.buildQuery(params)}`,
    );
    return this.normalizeList(this.unwrapCollection(response)).map((entry) =>
      this.normalizeMovement(entry),
    );
  }

  async adjust(sectorId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/sector-stock/${sectorId}/adjust`,
      values,
    );
    return this.unwrapData(response);
  }
}

export default SectorStockService;
