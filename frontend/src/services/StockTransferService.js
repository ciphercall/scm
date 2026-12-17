import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readFirst(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && value !== "") {
      return value;
    }
  }

  return null;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function normalizeDateTime(value) {
  if (!value) {
    return "";
  }

  return String(value).replace("T", " ").slice(0, 19);
}

function normalizeName(value, fallback = "-") {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }

  const firstName = value?.first_name || value?.firstName || "";
  const lastName = value?.last_name || value?.lastName || "";
  const fullName = `${firstName} ${lastName}`.trim();

  return value?.name || value?.full_name || fullName || value?.email || fallback;
}

function normalizeProduct(item = {}) {
  const product = readFirst(item?.product, item?.productInfo);

  if (typeof product === "string") {
    return {
      id: readFirst(item?.productId, item?.product_id),
      name: product,
      sku: readFirst(item?.sku, item?.productSku, "-"),
    };
  }

  const productRecord = product || {};

  return {
    id: readFirst(item?.productId, item?.product_id, productRecord?.id),
    name: readFirst(
      productRecord?.productName,
      productRecord?.name,
      item?.productName,
      item?.product_name,
      "-",
    ),
    sku: readFirst(
      productRecord?.productId,
      productRecord?.sku,
      item?.sku,
      item?.productSku,
      "-",
    ),
  };
}

function normalizeSector(value, fallbackKey = "name") {
  if (!value) {
    return { id: null, companyId: null, name: "-", code: "" };
  }

  if (typeof value === "string" || typeof value === "number") {
    return { id: null, companyId: null, name: String(value), code: "" };
  }

  return {
    id: readFirst(value?.id, value?.sectorId, value?.sector_id),
    companyId: readFirst(value?.companyId, value?.company_id, value?.company?.id),
    name: readFirst(
      value?.[fallbackKey],
      value?.name,
      value?.salesPointName,
      value?.sales_point_name,
      value?.code,
      "-",
    ),
    code: readFirst(value?.code, value?.sectorCode, value?.salesPointCode, ""),
  };
}

function sumItems(items, key) {
  return items.reduce((total, item) => total + toNumber(item?.[key], 0), 0);
}

function preferDerivedMetric(rawValue, derivedValue, hasItems) {
  if (!hasItems) {
    return rawValue;
  }

  if (derivedValue > 0) {
    return derivedValue;
  }

  return rawValue;
}

function deriveItemStatus(item, requestedQty, dispatchedQty, receivedQty) {
  if (item?.status) {
    return item.status;
  }

  if (receivedQty >= dispatchedQty && dispatchedQty > 0) {
    return "received";
  }

  if (receivedQty > 0) {
    return "partially_received";
  }

  if (dispatchedQty > 0) {
    return "dispatched";
  }

  if (requestedQty > 0) {
    return "pending";
  }

  return "draft";
}

const STATUS_PROGRESS = {
  draft: 10,
  pending_approval: 25,
  approved: 45,
  in_transit: 70,
  partially_received: 82,
  received: 94,
  completed: 100,
  cancelled: 0,
};

class StockTransferService extends ServiceBase {
  normalizeItem(item = {}) {
    const product = normalizeProduct(item);
    const requestedQty = toNumber(readFirst(item?.requestedQty, item?.requested_qty, item?.qty), 0);
    const dispatchedQty = toNumber(readFirst(item?.dispatchedQty, item?.dispatched_qty), requestedQty);
    const receivedQty = toNumber(readFirst(item?.receivedQty, item?.received_qty), 0);
    const unitCost = toNumber(readFirst(item?.unitCost, item?.unit_cost), 0);
    const status = deriveItemStatus(item, requestedQty, dispatchedQty, receivedQty);

    return withNormalizedUom({
      ...item,
      id: readFirst(item?.id),
      stockId: readFirst(item?.stockId, item?.stock_id),
      productId: product.id,
      productName: product.name,
      sku: product.sku,
      requestItemId: readFirst(item?.requestItemId, item?.request_item_id),
      
      // MODIFICATION: Normalize quarantine item reference
      quarantineItemId: readFirst(item?.quarantineItemId, item?.quarantine_item_id),
      
      requestedQty,
      dispatchedQty,
      receivedQty,
      varianceQty: toNumber(readFirst(item?.varianceQty, item?.variance_qty, item?.variance), dispatchedQty - receivedQty),
      remainingQty: Math.max(requestedQty - receivedQty, 0),
      shortQty: Math.max(requestedQty - receivedQty, 0),
      batchNo: readFirst(item?.batchNo, item?.batch_no, ""),
      lotNo: readFirst(item?.lotNo, item?.lot_no, ""),
      serialNo: readFirst(item?.serialNo, item?.serial_no, ""),
      transferFor: readFirst(item?.transferFor, item?.transfer_for, ""),
      stockCondition: readFirst(item?.stockCondition, item?.stock_condition, "good"),
      expiryDate: normalizeDate(readFirst(item?.expiryDate, item?.expiry_date)),
      status,
      unitCost,
      totalCost: toNumber(readFirst(item?.totalCost, item?.total_cost), unitCost * dispatchedQty),
    });
  }

  normalizeRecord(record = {}) {
    const fromSector = normalizeSector(readFirst(record?.fromSector, record?.from_sector));
    const toSector = normalizeSector(readFirst(record?.toSector, record?.to_sector));
    const requester = readFirst(record?.requester, record?.requestedBy, record?.requested_by);
    const approver = readFirst(record?.approver, record?.approvedBy, record?.approved_by);
    const dispatcher = readFirst(record?.dispatcher, record?.dispatchedBy, record?.dispatched_by);
    const receiver = readFirst(record?.receiver, record?.receivedBy, record?.received_by);
    const creator = readFirst(record?.creator, record?.createdBy, record?.created_by);
    const company = readFirst(record?.company, record?.companyInfo);
    const items = this.normalizeList(readFirst(record?.items, record?.transferItems, record?.transfer_items, [])).map((item) => this.normalizeItem(item));
    const hasItems = items.length > 0;
    const derivedTotalItems = items.length;
    const derivedRequestedQtyTotal = sumItems(items, "requestedQty");
    const derivedDispatchedQtyTotal = sumItems(items, "dispatchedQty");
    const derivedReceivedQtyTotal = sumItems(items, "receivedQty");
    const varianceQtyTotal = sumItems(items, "varianceQty");
    const totalItems = preferDerivedMetric(
      toNumber(readFirst(record?.totalItems, record?.total_items, record?.totals?.items), 0),
      derivedTotalItems,
      hasItems,
    );
    const requestedQtyTotal = preferDerivedMetric(
      toNumber(readFirst(record?.requestedQtyTotal, record?.requested_qty_total, record?.totalQty, record?.total_qty, record?.totals?.qty), 0),
      derivedRequestedQtyTotal,
      hasItems,
    );
    const dispatchedQtyTotal = preferDerivedMetric(
      toNumber(readFirst(record?.dispatchedQtyTotal, record?.dispatched_qty_total, record?.totals?.dispatchedQty, record?.totals?.dispatched_qty), 0),
      derivedDispatchedQtyTotal,
      hasItems,
    );
    const receivedQtyTotal = preferDerivedMetric(
      toNumber(readFirst(record?.receivedQtyTotal, record?.received_qty_total, record?.totals?.receivedQty, record?.totals?.received_qty), 0),
      derivedReceivedQtyTotal,
      hasItems,
    );
    const totalQty = preferDerivedMetric(
      toNumber(readFirst(record?.totalQty, record?.total_qty, record?.totals?.qty), requestedQtyTotal),
      derivedRequestedQtyTotal,
      hasItems,
    );
    const totalValue = preferDerivedMetric(
      toNumber(readFirst(record?.totalValue, record?.total_value, record?.totals?.value), 0),
      sumItems(items, "totalCost"),
      hasItems,
    );
    const completedItemsCount = items.filter((item) => item.requestedQty > 0 && item.receivedQty >= item.requestedQty).length;
    const partiallyReceivedItemsCount = items.filter((item) => item.receivedQty > 0 && item.receivedQty < item.requestedQty).length;
    const pendingReceiptItemsCount = items.filter((item) => item.receivedQty < item.requestedQty).length;
    const dispatchedItemsCount = items.filter((item) => item.dispatchedQty > 0).length;
    const status = readFirst(record?.status, "draft");
    const receiptProgressPercent = totalQty > 0
      ? Math.round(Math.min(receivedQtyTotal / totalQty, 1) * 100)
      : 0;
    const dispatchProgressPercent = totalQty > 0
      ? Math.round(Math.min(dispatchedQtyTotal / totalQty, 1) * 100)
      : 0;
    const progressPercent = status === "completed"
      ? 100
      : status === "received"
        ? 94
        : status === "partially_received"
          ? Math.max(STATUS_PROGRESS.partially_received, receiptProgressPercent)
          : status === "in_transit"
            ? Math.max(STATUS_PROGRESS.in_transit, dispatchProgressPercent)
            : STATUS_PROGRESS[status] || 0;

    return {
      ...record,
      id: readFirst(record?.id),
      code: readFirst(record?.transferNo, record?.transfer_no, record?.code, `Transfer ${record?.id || ""}`.trim()),
      transferNo: readFirst(record?.transferNo, record?.transfer_no, record?.code, ""),
      companyId: readFirst(record?.companyId, record?.company_id, company?.id, fromSector.companyId, toSector.companyId),
      companyName: normalizeName(
        typeof company === "string" ? company : readFirst(record?.companyName, record?.company_name, company?.nameEn, company?.name_en, company?.name),
        "",
      ),
      fromSectorId: readFirst(record?.fromSectorId, record?.from_sector_id, fromSector.id),
      fromSectorName: fromSector.name,
      fromSectorCode: fromSector.code,
      toSectorId: readFirst(record?.toSectorId, record?.to_sector_id, toSector.id),
      toSectorName: toSector.name,
      toSectorCode: toSector.code,
      routeLabel: `${fromSector.name || "Source"} to ${toSector.name || "Destination"}`,
      transferDate: normalizeDate(readFirst(record?.transferDate, record?.transfer_date)),
      expectedArrivalDate: normalizeDate(readFirst(record?.expectedArrivalDate, record?.expected_arrival_date)),
      actualArrivalDate: normalizeDate(readFirst(record?.actualArrivalDate, record?.actual_arrival_date)),
      transferType: readFirst(record?.transferType, record?.transfer_type, "sector_to_sector"),
      transferReason: readFirst(record?.transferReason, record?.transfer_reason, ""),
      remarks: readFirst(record?.remarks, record?.notes, ""),
      vehicleNo: readFirst(record?.vehicleNo, record?.vehicle_no, ""),
      driverName: readFirst(record?.driverName, record?.driver_name, ""),
      loadBy: readFirst(record?.loadBy, record?.load_by),

      loaderName: normalizeName(
        readFirst(record?.loader, record?.loadByUser),
        normalizeName(
          readFirst(record?.loaderName, record?.loader_name),
          "-"
        )
      ),

      labourBill: toNumber(
        readFirst(record?.labourBill, record?.labour_bill),
        0
      ),

      labourGroupId: readFirst(
        record?.labourGroupId,
        record?.labour_group_id
      ),

      labourGroupName: normalizeName(
        readFirst(record?.labourGroup),
        normalizeName(
          readFirst(
            record?.labourGroupName,
            record?.labour_group_name
          ),
          "-"
        )
      ),

      transportType: readFirst(
        record?.transportType,
        record?.transport_type,
        ""
      ),

      accountHeadId: readFirst(
        record?.accountHeadId,
        record?.account_head_id
      ),

      accountHeadName: normalizeName(
        readFirst(record?.accountHead),
        normalizeName(
          readFirst(
            record?.accountHeadName,
            record?.account_head_name
          ),
          "-"
        )
      ),

      requestId: readFirst(
        record?.requestId,
        record?.request_id
      ),

      requestNo: readFirst(
        record?.requestNo,
        record?.request_no,
        record?.productRequest?.requestNo,
        "-"
      ),

      // MODIFICATION: Normalize quarantine parent record fields
      quarantineId: readFirst(
        record?.quarantineId,
        record?.quarantine_id
      ),

      quarantineNo: readFirst(
        record?.quarantineNo,
        record?.quarantine_no,
        record?.quarantine?.quarantineNo,
        "-"
      ),
      
      requestedById: readFirst(
        record?.requestedById,
        record?.requested_by,
        requester?.id,
        typeof record?.requestedBy === "number" ? record?.requestedBy : null,
      ),
      requestedByName: normalizeName(requester, normalizeName(readFirst(record?.requestedByName, record?.requested_by_name), "-")),
      approvedByName: normalizeName(approver, normalizeName(readFirst(record?.approvedByName, record?.approved_by_name), "-")),
      dispatchedByName: normalizeName(dispatcher, normalizeName(readFirst(record?.dispatchedByName, record?.dispatched_by_name), "-")),
      receivedByName: normalizeName(receiver, normalizeName(readFirst(record?.receivedByName, record?.received_by_name), "-")),
      createdByName: normalizeName(creator, normalizeName(readFirst(record?.createdByName, record?.created_by_name, record?.audit?.createdBy), "-")),
      totalItems,
      totalQty,
      totalValue,
      requestedQtyTotal,
      dispatchedQtyTotal,
      receivedQtyTotal,
      varianceQtyTotal,
      pendingQtyTotal: Math.max(requestedQtyTotal - receivedQtyTotal, 0),
      completedItemsCount,
      partiallyReceivedItemsCount,
      pendingReceiptItemsCount,
      dispatchedItemsCount,
      receiptProgressPercent,
      dispatchProgressPercent,
      progressPercent,
      status,
      statusLabel: String(status).replace(/_/g, " "),
      createdAt: normalizeDateTime(readFirst(record?.created_at, record?.createdAt)),
      updatedAt: normalizeDateTime(readFirst(record?.updated_at, record?.updatedAt)),
      approvedAt: normalizeDateTime(readFirst(record?.approvedAt, record?.approved_at)),
      dispatchedAt: normalizeDateTime(readFirst(record?.dispatchedAt, record?.dispatched_at)),
      receivedAt: normalizeDateTime(readFirst(record?.receivedAt, record?.received_at)),
      items,
      canEdit: ["draft", "pending_approval"].includes(status),
      canSubmit: status === "draft",
      canApprove: status === "pending_approval",
      canReject: status === "pending_approval",
      canDispatch: status === "approved",
      canReceive: ["in_transit", "partially_received"].includes(status),
      canComplete: ["received", "partially_received"].includes(status),
      canCancel: ["draft", "pending_approval", "approved", "in_transit"].includes(status),
      canDelete: status === "draft",
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-transfers${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta, payload),
    };
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-transfers/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-transfers`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/stock-transfers/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/stock-transfers/${id}`);
  }

  async addItem(transferId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${transferId}/items`, values);
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(transferId, itemId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/stock-transfers/${transferId}/items/${itemId}`, values);
    return this.normalizeItem(this.unwrapData(response) || { id: itemId, ...values });
  }

  async removeItem(transferId, itemId) {
    return this.axios.delete(`${this.baseURL}/api/v2/stock-transfers/${transferId}/items/${itemId}`);
  }

  async syncItems(transferId, nextItems = [], currentItems = []) {
    const currentIds = new Set(
      currentItems.map((item) => item.id).filter(Boolean)
    );

    const nextIds = new Set(
      nextItems.map((item) => item.id).filter(Boolean)
    );

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        requestedQty: Number(item.requestedQty),

        ...(item.requestItemId ? { requestItemId: Number(item.requestItemId) } : {}),

        // MODIFICATION: Pass along your new item foreign reference to sync endpoints safely
        quarantineItemId: item.quarantineItemId
          ? Number(item.quarantineItemId)
          : null,

        ...buildUomPayload(item),

        // Batch / lot identity captured from the source-stock snapshot so
        // the destination receipt can show where the stock came from.
        stockId: item.stockId ? Number(item.stockId) : null,
        batchNo: item.batchNo || null,
        lotNo: item.lotNo || null,
        serialNo: item.serialNo || null,
        transferFor: item.transferFor?.trim() || null,
        // Dispatch source is always good stock — used stock is custody-backed
        // and can never be transferred.
        stockCondition: "good",
        expiryDate: item.expiryDate || null,
      };

      if (item.id) {
        await this.updateItem(transferId, item.id, payload);
      } else {
        await this.addItem(transferId, payload);
      }
    }

    for (const item of currentItems) {
      if (
        item.id &&
        currentIds.has(item.id) &&
        !nextIds.has(item.id)
      ) {
        await this.removeItem(transferId, item.id);
      }
    }
  }

  async submit(id) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${id}/submit`);
  }

  async approve(id) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${id}/approve`);
  }

  async reject(id, reason) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${id}/reject`, { reason });
  }

  async dispatch(id, values = {}) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${id}/dispatch`, {
      vehicleNo: values.vehicleNo || null,
      driverName: values.driverName || null,
    });
  }

  async receive(id, payloadOrItems = []) {
    const items = Array.isArray(payloadOrItems)
      ? payloadOrItems
      : Array.isArray(payloadOrItems?.itemsReceived)
        ? payloadOrItems.itemsReceived
        : [];

    return this.axios.post(
      `${this.baseURL}/api/v2/stock-transfers/${id}/receive`,
      {
        itemsReceived: items.map((item) => ({
          id: Number(item.id ?? item.itemId),
          qty: Number(
            item.qty ??
            item.receivedQty ??
            item.dispatchedQty ??
            item.requestedQty ??
            0
          ),
        })),
      }
    );
  }

  async complete(id) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${id}/complete`);
  }

  async cancel(id) {
    return this.axios.post(`${this.baseURL}/api/v2/stock-transfers/${id}/cancel`);
  }

  async getPrintUrl(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-transfers/${id}/print`);
    return this.unwrapData(response)?.print_url || response?.data?.print_url || "";
  }

 async getReservedStock({ fromSectorId, excludeTransferId = null }) {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-transfers/reserved-stock`,
    { params: { fromSectorId, ...(excludeTransferId ? { excludeTransferId } : {}) } },
  );
  return response?.data?.data || [];
}

 async getPreviousTransfers({ fromSectorId, toSectorId, productIds = [], excludeTransferId = null }) {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/stock-transfers/previous-transfers`,
    {
      params: {
        fromSectorId,   // NEW
        toSectorId,
        productIds,
        ...(excludeTransferId ? { excludeTransferId } : {}),
      },
    },
  );

  return response?.data?.data || [];
}
}

export default StockTransferService;