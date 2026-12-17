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

class WastageService extends ServiceBase {
  // A wastage can be sourced from several quarantine entries at once
  // (record.quarantineEntryIds). Build a lookup from every referenced
  // entry's own items so each wastage line can be matched back to the
  // entry it actually came from, instead of every line inheriting the
  // single primary reference entry's code.
  buildQuarantineLookup(entries = []) {
    const byId = new Map();
    const byStockId = new Map();
    const byProductId = new Map();

    (entries || []).forEach((entry) => {
      const entryNo = entry?.entryNo || "";
      if (!entryNo) return;

      if (entry?.id != null) {
        byId.set(entry.id, entryNo);
      }

      (entry?.items || []).forEach((entryItem) => {
        const stockId = entryItem?.stockId;
        const productId = entryItem?.productId;

        if (stockId != null && !byStockId.has(stockId)) {
          byStockId.set(stockId, entryNo);
        }
        // productId fallback only holds the first match — it's a last resort
        // for legacy rows with no quarantineEntryId stored, and is unreliable
        // whenever the same product appears in more than one referenced entry.
        if (productId != null && !byProductId.has(productId)) {
          byProductId.set(productId, entryNo);
        }
      });
    });

    return { byId, byStockId, byProductId };
  }

  normalizeItem(item = {}, quarantineLookup = null) {
    const product = normalizeProduct(item);
    const stockId = item?.stockId || item?.stock?.id || null;

    let quarantineCode = item?.quarantineCode || "";
    if (!quarantineCode && quarantineLookup) {
      // Exact match first: the entry this line was actually created from.
      // Only fall back to guessing by stock/product for older rows saved
      // before quarantineEntryId existed on wastage_items.
      quarantineCode =
        (item?.quarantineEntryId != null &&
          quarantineLookup.byId.get(item.quarantineEntryId)) ||
        quarantineLookup.byStockId.get(stockId) ||
        quarantineLookup.byProductId.get(product.id) ||
        "";
    }

    return {
      ...item,
      id: item?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      stockId,
      quarantineEntryId: item?.quarantineEntryId || null,
      quantity: toNumber(item?.quantity, 0),
      returnedQty: toNumber(item?.returnedQty, 0),
      uom: item?.uom || item?.stock?.uom || "",
      unitCost: toNumber(item?.unitCost, 0),
      totalCost: toNumber(item?.totalCost, 0),
      batchNo: item?.batchNo || "",
      remarks: item?.remarks || "",
      quarantineCode,
    };
  }

  normalizeRecord(record = {}) {
    const sector = normalizeSector(record?.sector);
    const referencedQuarantineEntries =
      record?.referencedQuarantineEntries ||
      record?.referenced_quarantine_entries ||
      [];
    const quarantineLookup = this.buildQuarantineLookup(
      referencedQuarantineEntries,
    );
    const items = this.normalizeList(record?.items).map((item) =>
      this.normalizeItem(item, quarantineLookup),
    );
    const firstItem = items[0] || null;
    const totalItems = toNumber(
      record?.totalItems ?? record?.items_count,
      items.length,
    );
    const referenceQuarantineEntry =
      record?.referenceQuarantineEntry ||
      record?.reference_quarantine_entry ||
      null;
    const disposal = record?.disposal || null;
    // A wastage can span several sectors (record.sectorIds); keep the primary first.
    const sectorIds = [
      ...new Set(
        [record?.sectorId, ...(record?.sectorIds || [])]
          .filter(Boolean)
          .map(Number),
      ),
    ];
    const referencedSectors =
      record?.referencedSectors || record?.referenced_sectors || [];
    const referencedSectorNames = referencedSectors
      .map((s) => s?.name)
      .filter(Boolean);
    // Every entry this wastage draws from (not just the single primary
    // referenceId one) — used to list every quarantine code in the Source
    // column instead of just the first.
    const quarantineCodes = referencedQuarantineEntries
      .map((entry) => entry?.entryNo)
      .filter(Boolean);

    return {
      ...record,
      id: record?.id || null,
      code: record?.wastageNo || `Wastage ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      companyName: record?.company?.nameEn || record?.company?.name || "",
      quarantineEntryId:
        record?.quarantineEntryId ||
        (record?.referenceType === "App\\Models\\QuarantineEntry"
          ? record?.referenceId
          : null),
      quarantineCode: referenceQuarantineEntry?.entryNo || "",
      quarantineCodes: quarantineCodes.length
        ? quarantineCodes
        : referenceQuarantineEntry?.entryNo
          ? [referenceQuarantineEntry.entryNo]
          : [],
      disposalId: record?.disposalId || disposal?.id || null,
      disposalCode: disposal?.disposalNo || disposal?.code || "",
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      sectorIds,
      sectorNames: referencedSectorNames.length
        ? referencedSectorNames
        : sector.name
          ? [sector.name]
          : [],
      // StockReturnDestinationPicker in the action modal reads these.
      sourceSectorId: record?.sectorId || sector.id,
      sourceSectorName: sector.name,
      wastageDate: normalizeDate(record?.wastageDate),
      wastageType: record?.wastageType || "other",
      reason: record?.reason || "",
      description: record?.description || "",
      remarks: record?.remarks || "",
      referenceType: record?.referenceType || null,
      referenceId: record?.referenceId || null,
      sourceReference: referenceQuarantineEntry?.sourceReference || "",
      primaryProductName:
        firstItem?.productName ||
        record?.primaryProductName ||
        record?.primary_product_name ||
        "",
      primaryProductSku:
        firstItem?.sku ||
        record?.primaryProductSku ||
        record?.primary_product_sku ||
        "",
      totalItems,
      totalQty: toNumber(
        record?.totalQty,
        items.reduce((sum, item) => sum + item.quantity, 0),
      ),
      totalValue: toNumber(
        record?.totalValue,
        items.reduce((sum, item) => sum + item.totalCost, 0),
      ),
      status: record?.status || "draft",
      reportedByName: normalizeName(record?.creator),
      approvedByName: normalizeName(
        record?.approvedByUser || record?.approved_by_user,
      ),
      approvedAt: normalizeDateTime(record?.approvedAt),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
      canEdit: record?.status === "draft",
      canSubmit: record?.status === "draft" && totalItems > 0,
      canApprove: record?.status === "pending_approval",
      canCancel: ["draft", "pending_approval"].includes(record?.status),
      canCreateDisposal: record?.status === "approved" && !disposal?.id,
      // Before approval only quarantine-sourced wastage can return units (they are still in the
      // quarantine pool); after approval any wastage with units left to return can.
      canReturnToStock:
        (["draft", "pending_approval"].includes(record?.status) &&
          totalItems > 0 &&
          (record?.referenceType === "App\\Models\\QuarantineEntry" ||
            (record?.quarantineEntryIds || []).length > 0)) ||
        (["approved", "pending_disposal"].includes(record?.status) &&
          items.some((item) => item.quantity - item.returnedQty > 0)),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) =>
      this.normalizeRecord(record),
    );
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/wastages${this.buildQuery(params)}`,
    );
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems(
      { ...payload, data: normalized },
      (value) => value,
    );
  }

  async getOne(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/wastages/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/wastages/${id}`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/wastages/${id}`);
  }

  async addItem(wastageId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages/${wastageId}/items`,
      values,
    );
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(wastageId, itemId, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/wastages/${wastageId}/items/${itemId}`,
      values,
    );
    return this.normalizeItem(
      this.unwrapData(response) || { id: itemId, ...values },
    );
  }

  async removeItem(wastageId, itemId) {
    return this.axios.delete(
      `${this.baseURL}/api/v2/wastages/${wastageId}/items/${itemId}`,
    );
  }

  async syncItems(wastageId, nextItems = [], currentItems = []) {
    const currentIds = new Set(
      currentItems.map((item) => item.id).filter(Boolean),
    );
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        stockId: item.stockId ? Number(item.stockId) : null,
        // Without this the backend falls back to the wastage's primary sector for every line.
        sectorId: item.sectorId ? Number(item.sectorId) : null,
        quantity: Number(item.quantity),
        uom: item.uomName || item.uom || null,
        conversionFactor: Number(item.conversionFactor || 1),
        unitCost: Number(item.unitCost || 0),
        batchNo: item.batchNo || null,
        remarks: item.remarks || null,
        quarantineEntryId: item.quarantineEntryId
          ? Number(item.quarantineEntryId)
          : null,
      };

      try {
        if (item.id) {
          await this.updateItem(wastageId, item.id, payload);
        } else {
          await this.addItem(wastageId, payload);
        }
      } catch (error) {
        // Tell the form which line failed so the toast can name it.
        error.wastageLine = {
          index: nextItems.indexOf(item) + 1,
          productName:
            item.productName || item.name || item.product?.productName || "",
          quarantineCode: item.quarantineCode || "",
        };
        throw error;
      }
    }

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(wastageId, item.id);
      }
    }
  }

  async submit(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages/${id}/submit`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async approve(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages/${id}/approve`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async cancel(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages/${id}/cancel`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async createDisposal(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages/${id}/create-disposal`,
    );
    return this.unwrapData(response);
  }

  // payload: { returnDestination, mainSectorId, items: [{ id, returnQty, ... }] } from StockReturnModal
  async returnToStock(id, payload = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/wastages/${id}/return-to-stock`,
      payload,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async getReturnHistory(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/wastages/${id}/return-history`,
    );
    return this.normalizeList(this.unwrapCollection(response)).map((entry) => ({
      ...entry,
      wastageItem: entry?.wastageItem || entry?.wastage_item || null,
      returnSector: entry?.returnSector || entry?.return_sector || null,
      returnedByUser: entry?.returnedByUser || entry?.returned_by_user || null,
    }));
  }
}

export default WastageService;
