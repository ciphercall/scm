import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, normalizeSector, normalizeVendor, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

class VendorReturnService extends ServiceBase {
  resolveCanClose(record = {}) {
    const status = record?.status;
    const expectedResolution = record?.expectedResolution;

    if (expectedResolution === "replacement") {
      return status === "replacement_received";
    }

    if (expectedResolution === "credit_note") {
      return status === "credit_received";
    }

    return [
      "credit_received",
      "replacement_received",
      "received_by_vendor",
    ].includes(status);
  }

  normalizeItem(item = {}) {
    const product = normalizeProduct(item);

    return {
      ...item,
      id: item?.id || null,
      productId: product.id,
      productName: product.name,
      quantity: toNumber(item?.quantity, 0),
      unitPrice: toNumber(item?.unitPrice, 0),
      totalValue: toNumber(
        item?.totalValue,
        toNumber(item?.quantity, 0) * toNumber(item?.unitPrice, 0),
      ),
      batchNo: item?.batchNo || "",
      lotNo: item?.lotNo || "",
      defectDescription: item?.defectDescription || "",
    };
  }

  normalizeRecord(record = {}) {
    const vendor = normalizeVendor(record?.vendor);
    const sector = normalizeSector(record?.sector);
    const items = this.normalizeList(record?.items).map((item) =>
      this.normalizeItem(item),
    );
    const grnItems = this.normalizeList(record?.grn?.items).map((item) => ({
      ...item,
      productId: item?.productId || item?.product?.id || null,
      quantity: toNumber(item?.acceptedQty, item?.receivedQty),
      unitPrice: toNumber(item?.unitPrice, 0),
      batchNo: item?.batchNo || "",
      lotNo: item?.lotNo || "",
    }));

    return {
      ...record,
      id: record?.id || null,
      code: record?.returnNo || `Vendor Return ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name,
      vendorId: record?.vendorId || vendor.id,
      vendorName: vendor.name,
      grnId: record?.grnId || null,
      grn: record?.grn || null,
      grnItems,
      returnDate: normalizeDate(record?.returnDate),
      returnReason: record?.returnReason || "other",
      expectedResolution: record?.expectedResolution || "",
      actualResolution: record?.actualResolution || "",
      replacementReceiveDestination:
        record?.replacementReceiveDestination || "",
      replacementMainSectorId: record?.replacementMainSectorId || null,
      replacementMainSectorName:
        record?.replacementMainSector?.name ||
        record?.replacementMainSector?.salesPointName ||
        "",
      description: record?.description || "",
      remarks: record?.remarks || "",
      shipmentMethod: record?.shipmentMethod || "",
      trackingNo: record?.trackingNo || "",
      totalItems: toNumber(record?.totalItems, items.length),
      totalQty: toNumber(
        record?.totalQty,
        items.reduce((sum, item) => sum + item.quantity, 0),
      ),
      totalValue: toNumber(
        record?.totalValue,
        items.reduce((sum, item) => sum + item.totalValue, 0),
      ),
      status: record?.status || "draft",
      createdByName: normalizeName(record?.creator),
      approvedByName: normalizeName(record?.approvedByUser),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
      canEdit: record?.status === "draft",
      canSubmit:
        record?.status === "draft" &&
        (items.length > 0 ||
          toNumber(record?.totalItems, 0) > 0 ||
          toNumber(record?.totalQty, 0) > 0),
      canApprove: record?.status === "pending_approval",
      canShip:
        record?.status === "approved" || record?.status === "pending_pickup",
      canMarkReceived: record?.status === "shipped",
      canLinkCreditNote:
        record?.expectedResolution === "credit_note" &&
        ["shipped", "received_by_vendor"].includes(record?.status),
      canReceiveReplacement:
        record?.expectedResolution === "replacement" &&
        ["shipped", "received_by_vendor"].includes(record?.status),
      canClose: this.resolveCanClose(record),
      canCancel: ![
        "shipped",
        "received_by_vendor",
        "credit_received",
        "replacement_received",
        "closed",
        "cancelled",
      ].includes(record?.status),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) =>
      this.normalizeRecord(record),
    );
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/vendor-returns${this.buildQuery(params)}`,
    );
    const payload = response?.data;
    const normalized = this.normalizeRecords(
      payload?.data?.data || payload?.data || payload,
    );
    return unwrapPaginatedItems(
      { ...payload?.data, data: normalized },
      (value) => value,
    );
  }

  async getOne(id) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/vendor-returns/${id}`,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/vendor-returns/${id}`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async addItem(returnId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${returnId}/items`,
      values,
    );
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(returnId, itemId, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/vendor-returns/${returnId}/items/${itemId}`,
      values,
    );
    return this.normalizeItem(
      this.unwrapData(response) || { id: itemId, ...values },
    );
  }

  async removeItem(returnId, itemId) {
    return this.axios.delete(
      `${this.baseURL}/api/v2/vendor-returns/${returnId}/items/${itemId}`,
    );
  }

  async syncItems(returnId, nextItems = [], currentItems = []) {
    const currentIds = new Set(
      currentItems.map((item) => item.id).filter(Boolean),
    );
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice || 0),
        batchNo: item.batchNo || null,
        lotNo: item.lotNo || null,
        defectDescription: item.defectDescription || null,
      };

      if (item.id) {
        await this.updateItem(returnId, item.id, payload);
      } else {
        await this.addItem(returnId, payload);
      }
    }

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(returnId, item.id);
      }
    }
  }

  async searchSource(payload) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/search-source`,
      payload,
    );

    return response.data.data;
  }

  async submit(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/submit`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async approve(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/approve`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async ship(id, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/ship`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async cancel(id, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/cancel`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async markReceivedByVendor(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/received-by-vendor`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async receiveReplacement(id, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/receive-replacement`,
      values,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async close(id) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${id}/close`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async linkCreditNote(returnId, creditNoteId) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/${returnId}/link-credit-note/${creditNoteId}`,
    );
    return this.normalizeRecord(this.unwrapData(response) || { id: returnId });
  }

  async getStockAvailability(payload) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/vendor-returns/stock-availability`,
      payload,
    );
    return response?.data?.data || [];
  }
}

export default VendorReturnService;