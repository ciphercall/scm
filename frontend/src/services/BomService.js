import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

function fallbackLabel(prefix, id) {
  return id ? `${prefix} #${id}` : "-";
}

class BomService extends ServiceBase {
  // "feed" | "other" | undefined. Only instances made via BomService.forScope()
  // are scoped; plain `new BomService()` (Work Order etc.) still sees every BOM.
  scope = undefined;

  static forScope(scope) {
    const instance = new BomService();
    instance.scope = scope;
    return instance;
  }

  withScope(params = {}) {
    if (!this.scope) return params;
    if (typeof FormData !== "undefined" && params instanceof FormData) {
      params.set("scope", this.scope);
      return params;
    }
    return { ...params, scope: this.scope };
  }

  normalizeItem(item = {}) {
    const product = normalizeProduct(item?.product || item);

    return {
      ...item,
      id: item?.id || null,
      productId: item?.productId || product.id,
      productName: product.name !== "-" ? product.name : fallbackLabel("Product", item?.productId || product.id),
      quantity: toNumber(item?.quantity, 0),
      quantityWithScrap: toNumber(item?.quantityWithScrap, 0),
      scrapPercent: toNumber(item?.scrapPercent, 0),
      unitCost: toNumber(item?.unitCost, 0),
      totalCost: toNumber(item?.totalCost, 0),
      uom: item?.uom || "",
      sequence: toNumber(item?.sequence, 0),
      operationStep: item?.operationStep || "",
      remarks: item?.remarks || "",
    };
  }

  normalizeRecord(record = {}) {
    // Finished-good only — never fall back to the BOM row (bom.name would become productName).
    const product = normalizeProduct(record?.product);
    const nestedProduct = record?.product || {};
    const explicitProductName =
      (typeof record?.productName === "string" && record.productName.trim()) ||
      (typeof nestedProduct?.productName === "string" && nestedProduct.productName.trim()) ||
      "";
    const productCode =
      nestedProduct?.productId ||
      record?.productCode ||
      record?.sku ||
      (product.sku !== "-" ? product.sku : "") ||
      "";
    const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));

    return {
      ...record,
      id: record?.id || null,
      code: record?.bomNo || `BOM ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      productId: record?.productId || product.id,
      productName:
        explicitProductName ||
        (product.name !== "-" ? product.name : "") ||
        fallbackLabel("Product", record?.productId || product.id),
      productCode,
      sku: productCode,
      name: record?.name || "",
      description: record?.description || "",
      outputQty: toNumber(record?.outputQty, 0),
      outputUom: record?.outputUom || "",
      version: record?.version || "1.0",
      bomType: record?.bomType || "manufacturing",
      bomCategory: record?.bomCategory || "",
      bomAdvisor: record?.bomAdvisor || "",
      expectedYield: toNumber(record?.expectedYield, 0),
      scrapRate: toNumber(record?.scrapRate, 0),
      materialCost: toNumber(record?.materialCost, 0),
      laborCost: toNumber(record?.laborCost, 0),
      overheadCost: toNumber(record?.overheadCost, 0),
      totalCost: toNumber(record?.totalCost, 0),
      effectiveFrom: normalizeDate(record?.effectiveFrom),
      effectiveTo: normalizeDate(record?.effectiveTo),
      status: record?.status || "draft",
      remarks: record?.remarks || "",
      createdByName: normalizeName(record?.creator),
      approvedByName: normalizeName(record?.approver),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      // bomAdvisor: "<name> - v<version> - <create date>" for lists/print;
      // prefer the value computed server-side (Bom::displayName) and fall
      // back to building it locally if that's missing.
      displayName:
        record?.displayName ||
        [record?.name, record?.version ? `v${record.version}` : "", normalizeDate(record?.created_at || record?.createdAt)]
          .filter(Boolean)
          .join(" - "),
      perUnitCost: toNumber(
        record?.perUnitCost,
        toNumber(record?.outputQty, 0) > 0 ? toNumber(record?.totalCost, 0) / toNumber(record?.outputQty, 1) : 0,
      ),
      items,
      componentCount: items.length,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/boms${this.buildQuery(this.withScope(params))}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  // Lightweight selector for BOM dropdowns; avoids per-row item hydration
  async getSelector(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/boms/selector${this.buildQuery(this.withScope(params))}`);
    const payload = response?.data;
    const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
    return list.map((row) => ({
      id: row?.id,
      bomNo: row?.bomNo || "",
      name: row?.name || "",
      productId: row?.productId || null,
      productName: row?.productName || "",
      productCode: row?.productCode || row?.sku || "",
      sku: row?.productCode || row?.sku || "",
      categoryName: row?.categoryName || "",
      subCategoryName: row?.subCategoryName || "",
      version: row?.version || "",
      outputUom: row?.outputUom || "",
      outputQty: row?.outputQty || 0,
      bomType: row?.bomType || "manufacturing",
      bomCategory: row?.bomCategory || "",
      status: row?.status || "draft",
      companyId: row?.companyId || null,
    }));
  }

  // bomAdvisor: prior formulation + BOM history for a finished good.
  async getAdvisor(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/boms/advisor${this.buildQuery(params)}`);
    const payload = this.unwrapData(response) ?? response?.data ?? {};
    return {
      hasPreviousBom: Boolean(payload?.hasPreviousBom),
      previousBom: payload?.previousBom ? this.normalizeRecord(payload.previousBom) : null,
      history: this.normalizeRecords(payload?.history || []),
      nextVersion: payload?.nextVersion || "1.0",
    };
  }

  // Stock of BOM materials in one sector (stock filter on the BOM form — view only, never saved).
  // Resolves to a { [productId]: quantity } map; materials with no stock row are simply absent.
  async getSectorStock({ sectorId, companyId, productIds } = {}) {
    const ids = Array.isArray(productIds) ? productIds.join(",") : String(productIds || "");
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/boms/sector-stock${this.buildQuery({ sectorId, companyId, productIds: ids })}`,
    );
    const payload = this.unwrapData(response) ?? response?.data?.data ?? {};
    return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {};
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/boms/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms`, this.withScope(payload));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${id}`, this.withScope(payload));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async addItem(bomId, payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${bomId}/items`, payload);
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(bomId, itemId, payload) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${bomId}/items/${itemId}`, payload);
    return this.normalizeItem(this.unwrapData(response));
  }

  async removeItem(bomId, itemId) {
    const response = await this.axios.delete(`${this.baseURL}/api/v2/boms/${bomId}/items/${itemId}`);
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  async submit(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${id}/submit`);
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  async approve(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${id}/approve`);
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  async activate(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${id}/activate`);
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  async deactivate(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/boms/${id}/deactivate`);
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  async delete(id) {
    const response = await this.axios.delete(`${this.baseURL}/api/v2/boms/${id}`);
    return this.unwrapData(response) ?? response?.data ?? null;
  }

  getErrorMessage(error, fallback = "Request failed") {
    const validationErrors = error?.response?.data?.errors;
    const entries = validationErrors && typeof validationErrors === "object" ? Object.entries(validationErrors) : [];

    if (entries.length) {
      const details = entries.slice(0, 3).map(([key, messages]) => {
        const first = Array.isArray(messages) ? messages[0] : messages;
        return `${key}: ${first ?? ""}`;
      });
      return `Validation failed — ${details.join("; ")}${entries.length > 3 ? "; …" : ""}`;
    }

    return super.getErrorMessage(error, fallback);
  }
}

export default BomService;