import ServiceBase from "./ServiceBase";

class QuarantineEntityService extends ServiceBase {
  normalizeAssignment(row = {}) {
    const assignedQty = Number(row?.assignedQty || 0);
    const returnedQty = Number(row?.returnedQty || 0);
    const balanceQty = Number(
      row?.balanceQty != null ? row.balanceQty : Math.max(0, assignedQty - returnedQty),
    );

    return {
      ...row,
      id: row?.id || null,
      productId: row?.productId || null,
      productName: row?.productName || "",
      sku: row?.sku || "",
      stockId: row?.stockId || null,
      sectorId: row?.sectorId || null,
      batchNo: row?.batchNo || "",
      lotNo: row?.lotNo || "",
      serialNo: row?.serialNo || "",
      unitCost: Number(row?.unitCost || 0),
      stockCondition: row?.stockCondition || "used",
      assignedQty,
      returnedQty,
      balanceQty,
      status: row?.status || "active",
      uomId: row?.uomId || null,
    };
  }

  async ensure(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/quarantine-entities/ensure`,
      values,
    );
    const data = this.unwrapData(response) || {};
    const assignments = (data.custodyAssignments || []).map((row) =>
      this.normalizeAssignment(row),
    );

    return {
      ...data,
      custodyAssignments: assignments,
      hasOpenCustody: Boolean(data.hasOpenCustody),
    };
  }

  async getCustody(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/quarantine-entities/custody${this.buildQuery(params)}`,
    );
    const data = this.unwrapData(response) || {};
    const items = (data.items || []).map((row) => this.normalizeAssignment(row));
    return {
      items,
      groupedByProduct: data.groupedByProduct || [],
      hasOpenCustody: Boolean(data.hasOpenCustody),
      hasProductCustody: data.hasProductCustody,
      hasPriorCustody: Boolean(data.hasPriorCustody),
      openCustodySectorIds: data.openCustodySectorIds || [],
      openCustodySectorNames: data.openCustodySectorNames || [],
    };
  }

  async recordStock(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/quarantine-entities/record-stock`,
      values,
    );
    return this.normalizeAssignment(this.unwrapData(response) || {});
  }
}

export default QuarantineEntityService;
