import { toast } from "react-toastify"; // use the same toast library as the rest of the app
import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";
import { normalizeDate, normalizeDateTime, normalizeName, normalizeProduct, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

// Tells the user what happened on the sales (Accounts) side when a sale is confirmed.
function notifySalesSync(sync) {
  if (!sync || typeof sync !== "object") return;
  const message = sync.message || "";

  if (sync.skipped) {
    if (message) toast.info(message);
    return;
  }

  if (sync.ok) {
    toast.success(message || "Wastage dealer ledger updated on Accounts.");
    return;
  }

  toast.warning(
    `Sale confirmed, but the wastage dealer ledger was NOT posted: ${message || "unknown error"}. It will be retried automatically.`,
  );
}

class ScrapSaleService extends ServiceBase {
  normalizeItem(item = {}) {
    const product = normalizeProduct(item);

    return withNormalizedUom({
      ...item,
      id: item?.id || null,
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      quantity: toNumber(item?.quantity, 0),
      unitPrice: toNumber(item?.unitPrice, 0),
      totalPrice: toNumber(item?.totalPrice, item?.totalAmount),
      remarks: item?.remarks || "",
    });
  }

  normalizeBuyer(buyer = {}) {
    if (!buyer) return { id: null, name: "-" };
    return {
      id: buyer?.id || null,
      name: buyer?.buyerName || buyer?.name || "-",
      contactPerson: buyer?.contactPerson || buyer?.contact || "",
      phone: buyer?.phone || buyer?.buyerContact || "",
      email: buyer?.email || "",
      status: buyer?.status || "",
    };
  }

 normalizeRecord(record = {}) {
  // 1. Get the base normalized buyer object
  const buyer = this.normalizeBuyer(record?.buyer || record?.scrapBuyer);

  // 2. Resolve the buyer name cleanly checking both relation & raw string fields
  const resolvedBuyerName = (buyer && buyer.name !== '-') 
    ? buyer.name 
    : (record?.buyerName || record?.scrapBuyerName || "-");

  // 3. Resolve the buyer contact phone
  const resolvedBuyerPhone = (buyer && buyer.phone)
    ? buyer.phone
    : (record?.buyerContact || record?.scrapBuyerContact || "");

   const items = this.normalizeList(record?.items).map((item) => this.normalizeItem(item));
    const totalItems = toNumber(record?.totalItems ?? record?.items_count, items.length);

    return {
      ...record,
      id: record?.id || null,
      code: record?.saleNo || `SCR-${record?.id || ""}`.trim(),
      saleNo: record?.saleNo || `SCR-${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      companyName: record?.company?.nameEn || record?.company?.name || "-",
      quarantineEntryId: record?.quarantineEntryId || null,
      quarantineCode: record?.quarantineEntry?.entryNo || "",
      // StockReturnDestinationPicker (action modal / return modal) reads these.
      sourceSectorId: record?.quarantineEntry?.sectorId || null,
      sourceSectorName: record?.quarantineEntry?.sector?.nameEn || record?.quarantineEntry?.sector?.name || "",
      disposalId: record?.disposalId || null,
      saleDate: normalizeDate(record?.saleDate),
      buyer,
      scrapBuyerId: record?.scrapBuyerId || record?.buyerId || buyer.id,
      wastageDealerId: record?.wastageDealerId || null,
      wastageDealerCode: record?.wastageDealerCode || "",
      // buyerName: record?.buyerName || (buyer.id ? buyer.name : ""),
      // buyerContact: record?.buyerContact || buyer.phone || buyer.contactPerson || buyer.email || "",
      buyerName: resolvedBuyerName,
    buyerContact: resolvedBuyerPhone,
    saleTotalAmount: toNumber(record?.saleTotalAmount, toNumber(record?.totalAmount, items.reduce((s, i) => s + i.totalPrice, 0))),

    // Overwrite the sub-object so components reading record.buyer.name don't get "-"
    buyer: {
      ...buyer,
      name: resolvedBuyerName,
      phone: resolvedBuyerPhone,
    },
      
      buyerPhone: buyer.phone,
      totalItems,
      totalQty: toNumber(record?.totalQty, items.reduce((sum, item) => sum + item.quantity, 0)),
      totalAmount: toNumber(record?.totalAmount, items.reduce((sum, item) => sum + item.totalPrice, 0)),
      receivedAmount: toNumber(record?.receivedAmount, 0),
      pendingAmount: toNumber(record?.pendingAmount, 0),
      paymentStatus: record?.paymentStatus || "pending",
      description: record?.description || "",
      remarks: record?.remarks || "",
      status: record?.status || "draft",
      createdByName: normalizeName(record?.creator),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      items,
      // Scrap units on the linked quarantine entries that this sale is not selling (can go back to stock).
      returnableItems: this.normalizeList(record?.returnableItems),
      // Units already sent back to stock (sum of return history). Drives the "Returned" tag.
      returnedQty: toNumber(record?.returnedQty, 0),
      canEdit: record?.status === "draft",
      canSubmit: record?.status === "draft" && totalItems > 0,
      canConfirm: record?.status === "draft" && totalItems > 0,
      canMarkDelivered: record?.status === "confirmed",
      canRecordPayment: ["confirmed", "delivered"].includes(record?.status),
      canReturnToStock:
        ["draft", "confirmed"].includes(record?.status) &&
        totalItems > 0 &&
        (!Array.isArray(record?.returnableItems) || record.returnableItems.length > 0),
      canCancel: !["paid", "cancelled", "returned", "returned_to_stock", "delivered"].includes(record?.status),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/scrap-sales${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/scrap-sales/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createFromQuarantine(quarantineId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/from-quarantine/${quarantineId}`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/scrap-sales/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/scrap-sales/${id}`);
  }

  async addItem(saleId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${saleId}/items`, values);
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(saleId, itemId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/scrap-sales/${saleId}/items/${itemId}`, values);
    return this.normalizeItem(this.unwrapData(response) || { id: itemId, ...values });
  }

  async removeItem(saleId, itemId) {
    return this.axios.delete(`${this.baseURL}/api/v2/scrap-sales/${saleId}/items/${itemId}`);
  }

  async syncItems(saleId, nextItems = [], currentItems = []) {
    const currentIds = new Set(currentItems.map((item) => item.id).filter(Boolean));
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        quantity: Number(item.quantity),
        ...buildUomPayload(item),
        unitPrice: Number(item.unitPrice || 0),
        batchNo: item.batchNo || null,
        remarks: item.remarks || null,
      };

      if (item.id) {
        await this.updateItem(saleId, item.id, payload);
      } else {
        await this.addItem(saleId, payload);
      }
    }

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(saleId, item.id);
      }
    }
  }

  async confirm(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${id}/confirm`);
    const record = this.unwrapData(response) || { id };
    notifySalesSync(record?.sales_sync ?? response?.data?.sales_sync);
    return this.normalizeRecord(record);
  }

  async markDelivered(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${id}/mark-delivered`);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async recordPayment(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${id}/record-payment`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  // Returns the units this sale is NOT selling (quarantine scrap qty - sale qty) to stock.
  // payload: { returnDestination, mainSectorId, items?: [{ quarantineItemId, returnQty, ... }] }
  // Omit items to return everything returnable (what the action modal sends); see record.returnableItems.
  async returnToStock(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${id}/return-to-stock`, payload);
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  async getReturnHistory(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/scrap-sales/${id}/return-history`);
    return this.normalizeList(this.unwrapCollection(response));
  }

  // Just cancel: quarantined units stay in quarantine.
  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${id}/cancel`, {
      returnToSource: false,
    });
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  // Cancel and send the scrap units back to their source sector's stock.
  async cancelAndReturn(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-sales/${id}/cancel`, {
      returnToSource: true,
    });
    return this.normalizeRecord(this.unwrapData(response) || { id });
  }

  // Scrap Buyers
  async getBuyers(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/scrap-buyers/selector${this.buildQuery(params)}`,
    );
    return this.normalizeList(response?.data?.data || []).map((buyer) =>
      this.normalizeBuyer(buyer),
    );
  }

  async createBuyer(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/scrap-buyers`, values);
    return this.unwrapData(response);
  }

  async updateBuyer(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/scrap-buyers/${id}`, values);
    return this.unwrapData(response);
  }
}

export default ScrapSaleService;