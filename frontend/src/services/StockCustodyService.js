import ServiceBase from "./ServiceBase";
import {
  normalizeDate,
  normalizeDateTime,
  normalizeName,
  normalizeProduct,
  normalizeSector,
  toNumber,
  unwrapPaginatedItems,
} from "./ScmBatch12Utils";

class StockCustodyService extends ServiceBase {
  normalizeRecord(record = {}) {
    const product = normalizeProduct(record);
    const sector = normalizeSector(record?.sector);
    const assignedQty = toNumber(record?.assignedQty, 0);
    const returnedQty = toNumber(record?.returnedQty, 0);

    return {
      ...record,
      id: record?.id || null,
      companyId: record?.companyId || null,
      // Legacy "user"/"custody" types display as employee under the
      // two-condition model (used stock is always custody-backed).
      custodyType: ["user", "custody"].includes(record?.custodyType)
        ? "employee"
        : record?.custodyType || "employee",
      custodyHolderId: record?.custodyHolderId || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      stockId: record?.stockId || null,
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      serialNo: record?.serialNo || "",
      assignedQty,
      returnedQty,
      balanceQty: Math.max(0, assignedQty - returnedQty),
      unitCost: toNumber(record?.unitCost, 0),
      bookValue: toNumber(record?.bookValue, 0),
      stockCondition: record?.stockCondition || "used",
      status: record?.status || "active",
      assignedAt: normalizeDateTime(record?.assignedAt),
      expectedReturnAt: normalizeDate(record?.expectedReturnAt),
      returnedAt: normalizeDateTime(record?.returnedAt),
      assignedByName: normalizeName(record?.assignedByUser || record?.assigned_by_user),
      remarks: record?.remarks || "",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/stock-custody${this.buildQuery(params)}`,
    );
    const payload = response?.data?.data || response?.data || {};
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-custody/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async assign(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-custody/assign`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/stock-custody/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  /**
   * POST /api/v2/stock-custody/{id}/return
   * `values.returnPool` selects where the returned quantity lands:
   * 'available' (default — restocks as good issuable stock) or
   * 'quarantine' (damaged returns go to the good+quarantine pool).
   */
  async returnQty(id, values = {}) {
    const { returnPool, ...rest } = values || {};
    const payload = { ...rest };
    if (returnPool === "available" || returnPool === "quarantine") {
      payload.returnPool = returnPool;
    }
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock-custody/${id}/return`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async transfer(id, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/stock-custody/${id}/transfer`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async getUserStockSummary(userId) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/users/${userId}/stock-summary`,
    );
    const payload = this.unwrapData(response) || {};

    return {
      userId: payload?.userId || userId,
      activeCount: toNumber(payload?.activeCount, 0),
      totalAssignedQty: toNumber(payload?.totalAssignedQty, 0),
      items: this.normalizeRecords(payload?.items || []),
    };
  }


async getUserFilterOptions(params = {}) {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-custody/user-options${this.buildQuery(params)}`,
  );
  const d = this.unwrapData(response) || {};
  return {
    users: d.users || [],
    products: d.products || [],
    categories: d.categories || [],
  };
}

async getUserConsumptionSummary(params = {}) {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-custody/user-summary${this.buildQuery(params)}`,
  );
  const payload = response?.data?.data || {};
  const items = (payload?.data || []).map((row) => ({
    ...row,
    consumedQty: toNumber(row.consumedQty, 0),
    returnedQty: toNumber(row.returnedQty, 0),
    balanceQty: toNumber(row.balanceQty, 0),
    consumedValue: toNumber(row.consumedValue, 0),
    balanceValue: toNumber(row.balanceValue, 0),
  }));
  const s = response?.data?.summary || {};
  return {
    ...unwrapPaginatedItems({ ...payload, data: items }, (value) => value),
    summary: {
      totalConsumedQty: toNumber(s.totalConsumedQty, 0),
      totalReturnedQty: toNumber(s.totalReturnedQty, 0),
      totalBalanceQty: toNumber(s.totalBalanceQty, 0),
      totalConsumedValue: toNumber(s.totalConsumedValue, 0),
      totalBalanceValue: toNumber(s.totalBalanceValue, 0),
    },
  };
}

  async getVehicleOptions() {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-custody/vehicle-options`,
  );
  return this.unwrapData(response) || [];
}

async getVehicleProductOptions() {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-custody/vehicle-product-options`,
  );
  return this.unwrapData(response) || [];
}

async getVehicleCategoryOptions() {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-custody/vehicle-category-options`,
  );
  return this.unwrapData(response) || [];
}

async getVehicleSummary(params = {}) {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-custody/vehicle-summary${this.buildQuery(params)}`,
  );
  const payload = response?.data?.data || {};
  const items = (payload?.data || []).map((row) => ({
    ...row,
    consumedQty: toNumber(row.consumedQty, 0),
    returnedQty: toNumber(row.returnedQty, 0),
    balanceQty: toNumber(row.balanceQty, 0),
    consumedValue: toNumber(row.consumedValue, 0),
    balanceValue: toNumber(row.balanceValue, 0),
  }));
  const s = response?.data?.summary || {};
  return {
    ...unwrapPaginatedItems({ ...payload, data: items }, (value) => value),
    summary: {
      totalConsumedQty: toNumber(s.totalConsumedQty, 0),
      totalReturnedQty: toNumber(s.totalReturnedQty, 0),
      totalBalanceQty: toNumber(s.totalBalanceQty, 0),
      totalConsumedValue: toNumber(s.totalConsumedValue, 0),
      totalBalanceValue: toNumber(s.totalBalanceValue, 0),
    },
  };
}



}

export default StockCustodyService;
