import ServiceBase from "./ServiceBase";

class TransportVehicleService extends ServiceBase {
  normalizeVehicle(row = {}) {
    const id = row?.id ?? null;
    const plate = row?.numberPlate || row?.tVehicleNo || "";
    const vehicleNo = row?.tVehicleNo || plate;

    return {
      ...row,
      id,
      tVehicleNo: vehicleNo,
      numberPlate: plate,
      purchaseDate: row?.purchaseDate || null,
      label: row?.label || (id != null ? `${id} — ${plate || vehicleNo}` : plate || vehicleNo),
    };
  }

  normalizeVehicles(rows = []) {
    return (Array.isArray(rows) ? rows : []).map((row) => this.normalizeVehicle(row));
  }

  normalizeCustodyAssignment(row = {}) {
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
      stockCondition: row?.stockCondition || "good",
      assignedQty,
      returnedQty,
      balanceQty,
      status: row?.status || "active",
      uomId: row?.uomId || null,
    };
  }

  async getActiveList() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/transport-vehicles/active`);
    const rows = response?.data?.data || [];
    return this.normalizeVehicles(rows);
  }

  async getMaintenanceHistory(externalId) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/transport-vehicles/${externalId}/maintenance-history`,
    );
    const payload = response?.data || {};
    const maintenanceInfo = payload?.data?.maintenanceInfo || [];

    return {
      success: Boolean(payload?.success ?? true),
      message: payload?.message || "",
      vehicleId: payload?.vehicleId || externalId,
      total: payload?.total ?? maintenanceInfo.length,
      maintenanceInfo: Array.isArray(maintenanceInfo) ? maintenanceInfo : [],
    };
  }

  async ensure(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/transport-vehicles/ensure`,
      values,
    );
    const data = this.unwrapData(response) || {};
    const assignments = (data.custodyAssignments || []).map((row) =>
      this.normalizeCustodyAssignment(row),
    );

    return {
      vehicle: data.vehicle || null,
      hasOpenCustody: Boolean(data.hasOpenCustody),
      custodyAssignments: assignments,
      transport: data.transport || null,
    };
  }
}

export default TransportVehicleService;
