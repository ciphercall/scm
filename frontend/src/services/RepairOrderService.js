import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, normalizeVendor, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";
import { normalizeReturnHistoryRows } from "@/utils/stockReturnDestinationUtils";

class RepairOrderService extends ServiceBase {
  normalizeOutcomePayload(itemOutcomes = []) {
    if (Array.isArray(itemOutcomes)) {
      return itemOutcomes;
    }

    if (Array.isArray(itemOutcomes?.itemOutcomes)) {
      return itemOutcomes.itemOutcomes;
    }

    if (Array.isArray(itemOutcomes?.items)) {
      return itemOutcomes.items;
    }

    return [];
  }

  normalizeItem(item = {}) {
    const product = normalizeProduct(item);

    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      quarantineItemId: item?.quarantineItemId || null,
      quantity: toNumber(item?.quantity, 0),
      releasedQty: toNumber(item?.releasedQty, 0),
      unitCost: toNumber(item?.unitCost, 0),
      estimatedRepairCost: toNumber(item?.estimatedRepairCost, 0),
      actualRepairCost: toNumber(item?.actualRepairCost, 0),
      repairOutcome: item?.repairOutcome || "pending",
      repairedQty: toNumber(item?.repairedQty, 0),
      failedQty: toNumber(item?.failedQty, 0),
      repairNotes: item?.repairNotes || "",
    });
  }

  normalizeMaterial(material = {}) {
    const product = normalizeProduct(material);

    return withNormalizedUom({
      ...material,
      id: material?.id || null,
      repairOrderItemId: material?.repairOrderItemId || null,
      sectorId: material?.sectorId || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      quantity: toNumber(material?.quantity, 0),
      unitCost: toNumber(material?.unitCost, 0),
      totalCost: toNumber(material?.totalCost, 0),
      status: material?.status || "reserved",
      batchNo: material?.batchNo || "",
      purpose: material?.purpose || "",
      remarks: material?.remarks || "",
    });
  }

  buildMaterialPayload(row = {}) {
    return {
      repairOrderItemId: row.repairOrderItemId ? Number(row.repairOrderItemId) : null,
      sectorId: row.sectorId ? Number(row.sectorId) : null,
      productId: Number(row.productId),
      quantity: Number(row.quantity),
      ...buildUomPayload(row),
      unitCost: Number(row.unitCost || 0),
      batchNo: row.batchNo || null,
      purpose: row.purpose || null,
      remarks: row.remarks || null,
    };
  }

  normalizeRecord(record = {}) {
    const vendor = normalizeVendor(record?.repairVendor);
    const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));
    const materials = this.normalizeList(record?.materials).map((material) => this.normalizeMaterial(material));
    const totalItems = toNumber(record?.totalItems ?? record?.items_count, items.length);

    return {
      ...record,
      id: record?.id || null,
      code: record?.repairNo || `RPR-${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      quarantineEntryId: record?.quarantineEntryId || null,
      quarantineCode: record?.quarantineEntry?.entryNo || "",
      repairDate: normalizeDate(record?.repairDate),
      repairType: record?.repairType || "internal",
      repairVendorId: record?.repairVendorId || vendor.id,
      repairVendorName: vendor.name,
      returnSectorId: record?.returnSectorId || null,
      returnSectorName: record?.returnSector?.name || "-",
      sourceSectorId: record?.quarantineEntry?.sectorId || record?.returnSectorId || null,
      sourceSectorName: record?.quarantineEntry?.sector?.name || record?.returnSector?.name || "-",
      totalItems,
      totalQty: toNumber(record?.totalQty, items.reduce((sum, item) => sum + item.quantity, 0)),
      estimatedCost: toNumber(record?.estimatedCost, 0),
      actualCost: toNumber(record?.actualCost, 0),
      materialCost: toNumber(record?.materialCost, 0),
      estimatedDays: toNumber(record?.estimatedDays, 0),
      description: record?.description || "",
      remarks: record?.remarks || "",
      status: record?.status || "draft",
      approvedByName: normalizeName(record?.approver),
      approvedAt: normalizeDateTime(record?.approvedAt),
      completedByName: normalizeName(record?.completer),
      completedAt: normalizeDateTime(record?.completedAt),
      createdByName: normalizeName(record?.creator),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
      materials,
      stockReturnHistory: normalizeReturnHistoryRows(record?.returnItems),
      canEdit: record?.status === "draft",
      canSubmit: record?.status === "draft" && totalItems > 0,
      canApprove: record?.status === "pending_approval",
      canStartRepair: record?.status === "approved",
      canComplete: record?.status === "in_repair",
      canRelease: record?.status === "in_repair",
      canReturnToStock: record?.status === "completed",
      canCancel: !["returned_to_stock", "failed", "cancelled"].includes(record?.status),
      canManageMaterials: ["draft", "approved", "in_repair"].includes(record?.status),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/repair-orders${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/repair-orders/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createFromQuarantine(quarantineId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/from-quarantine/${quarantineId}`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/repair-orders/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/repair-orders/${id}`);
  }

  async addItem(orderId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${orderId}/items`, values);
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(orderId, itemId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/repair-orders/${orderId}/items/${itemId}`, values);
    return this.normalizeItem(this.unwrapData(response) || { id: itemId, ...values });
  }

  async removeItem(orderId, itemId) {
    return this.axios.delete(`${this.baseURL}/api/v2/repair-orders/${orderId}/items/${itemId}`);
  }

  async syncItems(orderId, nextItems = [], currentItems = []) {
    const currentIds = new Set(currentItems.map((item) => item.id).filter(Boolean));
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        quarantineItemId: item.quarantineItemId ? Number(item.quarantineItemId) : null,
        quantity: Number(item.quantity),
        ...buildUomPayload(item),
        unitCost: Number(item.unitCost || 0),
        estimatedRepairCost: Number(item.estimatedRepairCost || 0),
        batchNo: item.batchNo || null,
        serialNo: item.serialNo || null,
        remarks: item.remarks || null,
      };

      if (item.id) {
        await this.updateItem(orderId, item.id, payload);
      } else {
        await this.addItem(orderId, payload);
      }
    }

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(orderId, item.id);
      }
    }
  }

  // Ids of quarantine entries that still have repairable quantity and fewer than 3 repair orders.
  async getRepairableQuarantineIds({ excludeOrderId } = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/repair-orders/repairable-quarantine${this.buildQuery(excludeOrderId ? { excludeOrderId } : {})}`,
    );
    const ids = this.unwrapData(response)?.ids;
    return Array.isArray(ids) ? ids.map(String) : null;
  }

  async getMaterialStock({ quarantineEntryId, repairOrderId, productIds = [], sectorId } = {}) {
    const params = { productIds: productIds.join(",") };
    if (sectorId) params.sectorId = sectorId;
    if (repairOrderId) params.repairOrderId = repairOrderId;
    else if (quarantineEntryId) params.quarantineEntryId = quarantineEntryId;

    const response = await this.axios.get(`${this.baseURL}/api/v2/repair-orders/material-stock${this.buildQuery(params)}`);
    const payload = this.unwrapData(response) || {};

    return {
      sectorId: payload.sectorId || null,
      sectorName: payload.sectorName || "",
      byProduct: Object.fromEntries(
        this.normalizeList(payload.items).map((row) => [
          String(row.productId),
          {
            availableQty: toNumber(row.availableQty, 0),
            reservedQty: toNumber(row.reservedQty, 0),
            freeQty: toNumber(row.freeQty, 0),
          },
        ]),
      ),
    };
  }

  // Sectors the user may issue repair materials from (backend: GET repair-orders/material-sectors).
  async getMaterialSectors() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/repair-orders/material-sectors`);
    const payload = this.unwrapData(response);
    return this.normalizeList(Array.isArray(payload) ? payload : payload?.data || []);
  }

  async getRepairableItems(quarantineId, { excludeOrderId } = {}) {
    const query = this.buildQuery(excludeOrderId ? { excludeOrderId } : {});
    const response = await this.axios.get(`${this.baseURL}/api/v2/repair-orders/quarantine/${quarantineId}/repairable-items${query}`);
    const payload = this.unwrapData(response) || {};

    return {
      activeRepairCount: toNumber(payload.activeRepairCount, 0),
      maxRepairs: toNumber(payload.maxRepairs, 3),
      canCreate: Boolean(payload.canCreate),
      items: this.normalizeList(payload.items).map((row) => ({
        ...row,
        quarantineItemId: row.quarantineItemId,
        remainingQty: toNumber(row.remainingQty, 0),
        remainingBase: toNumber(row.remainingBase, 0),
        conversionFactor: toNumber(row.conversionFactor, 1) || 1,
      })),
    };
  }

  async addMaterial(orderId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${orderId}/materials`, values);
    return this.normalizeMaterial(this.unwrapData(response));
  }

  async updateMaterial(orderId, materialId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/repair-orders/${orderId}/materials/${materialId}`, values);
    return this.normalizeMaterial(this.unwrapData(response) || { id: materialId, ...values });
  }

  async removeMaterial(orderId, materialId) {
    return this.axios.delete(`${this.baseURL}/api/v2/repair-orders/${orderId}/materials/${materialId}`);
  }

  // Rows that are no longer "reserved" (consumed / cancelled) are locked and never re-sent.
  async syncMaterials(orderId, nextRows = [], currentRows = []) {
    const isOpen = (row) => !row.status || row.status === "reserved";
    const nextIds = new Set(nextRows.map((row) => row.id).filter(Boolean));

    for (const row of nextRows) {
      if (!isOpen(row)) {
        continue;
      }

      const payload = this.buildMaterialPayload(row);

      if (row.id) {
        await this.updateMaterial(orderId, row.id, payload);
      } else {
        await this.addMaterial(orderId, payload);
      }
    }

    for (const row of currentRows) {
      if (row.id && isOpen(row) && !nextIds.has(row.id)) {
        await this.removeMaterial(orderId, row.id);
      }
    }
  }

  async submit(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/submit`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async approve(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/approve`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async startRepair(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/start-repair`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async complete(id, itemOutcomes = []) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/complete`, {
      itemOutcomes: this.normalizeOutcomePayload(itemOutcomes),
    });
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async returnToStock(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/return-to-stock`, payload);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  // Send repaired units back to stock while the order is still in repair; the rest stay in repair.
  async releaseRepaired(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/release-repaired`, payload);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async getReturnHistory(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/repair-orders/${id}/return-history`);
    return normalizeReturnHistoryRows(this.unwrapData(response)?.data || this.unwrapData(response) || []);
  }

  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/repair-orders/${id}/cancel`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }
}

export default RepairOrderService;