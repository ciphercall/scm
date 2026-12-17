import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, normalizeProduct, normalizeSector, toNumber, unwrapPaginatedItems } from "./ScmBatch12Utils";

const OUTPUT_STATUS = Object.freeze({
  posted: "posted",
  reversed: "reversed",
});

function fallbackLabel(prefix, id) {
  return id ? `${prefix} #${id}` : "-";
}

class ProductionOutputService extends ServiceBase {
  normalizeExtraItem(item = {}) {
    const product = normalizeProduct(item?.product || item);

    return {
      id: item?.id || null,
      productId: item?.productId || product.id,
      productName: product.name !== "-" ? product.name : fallbackLabel("Product", item?.productId || product.id),
      requiredQty: toNumber(item?.requiredQty ?? item?.required_qty, 0),
      issuedQty: toNumber(item?.issuedQty, 0),
      uomName: item?.unit?.name || item?.uom || item?.uomName || "",
      unitCost: toNumber(item?.unitCost, 0),
      totalCost: toNumber(item?.totalCost, 0),
      reason: item?.extraItemReason || item?.extra_item_reason || "",
      addedBy: item?.extraItemAddedByUser?.name || item?.extraItemAddedByUser?.username || "",
      addedAt: normalizeDateTime(item?.created_at || item?.createdAt),
    };
  }

  normalizeRecord(record = {}) {
    const product = normalizeProduct(record?.product || record);
    const sector = normalizeSector(record?.sector);
    const destinationSector = normalizeSector(record?.destinationSector || record?.destination_sector);
    const workOrder = record?.workOrder || record?.work_order || {};
    const goodQty = toNumber(record?.goodQty, toNumber(record?.actualQty, 0));
    const rejectQty = toNumber(record?.rejectQty ?? record?.rejectedQty ?? record?.reject_qty, 0);
    const reworkQty = toNumber(record?.reworkQty, 0);
    const actualQty = toNumber(record?.quantity ?? record?.actualQty, goodQty + rejectQty + reworkQty);
    const scrapQty = toNumber(record?.scrapQty, 0);
    const extraItems = this.normalizeList(workOrder?.items)
      .filter((item) => Boolean(item?.isExtraItem ?? item?.is_extra_item))
      .map((item) => this.normalizeExtraItem(item));

    return {
      ...record,
      id: record?.id || null,
      code: record?.outputNo || `Output ${record?.id || ""}`.trim(),
      companyId: record?.companyId || null,
      workOrderId: record?.workOrderId || workOrder?.id || null,
      workOrderCode: workOrder?.workOrderNo || fallbackLabel("Work Order", record?.workOrderId || workOrder?.id),
      productId: record?.productId || product.id,
      productName: product.name !== "-" ? product.name : fallbackLabel("Product", record?.productId || product.id),
      sectorId: record?.sectorId || sector.id,
      sectorName: sector.name !== "-" ? sector.name : fallbackLabel("Sector", record?.sectorId || sector.id),
      destinationSectorId: record?.destinationSectorId || destinationSector.id,
      destinationSectorName:
        destinationSector.name !== "-"
          ? destinationSector.name
          : fallbackLabel("Destination sector", record?.destinationSectorId || destinationSector.id),
      outputDate: normalizeDate(record?.outputDate || record?.producedAt),
      plannedQty: toNumber(record?.plannedQty || workOrder?.plannedQty, 0),
      actualQty,
      goodQty,
      rejectQty,
      rejectedQty: rejectQty,
      scrapQty,
      reworkQty,
      quantity: actualQty,
      uom: record?.uom || "",
      uomName: record?.uom || record?.unit?.name || "",
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      unitCost: toNumber(record?.unitCost, 0),
      totalCost: toNumber(record?.totalCost, 0),
      remarks: record?.remarks || "",
      status: record?.status || OUTPUT_STATUS.posted,
      isLabourBill: Boolean(record?.isLabourBill),
      labourId: record?.labourId || null,
      labourCost: toNumber(record?.labourCost, 0),
      createdAt: normalizeDateTime(record?.created_at || record?.createdAt),
      updatedAt: normalizeDateTime(record?.updated_at || record?.updatedAt),
      extraItems,
      extraItemsCount: extraItems.length,
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/production-outputs${this.buildQuery(params)}`);
    const payload = response?.data;
    const normalized = this.normalizeRecords(payload?.data || payload);
    return unwrapPaginatedItems({ ...payload, data: normalized }, (value) => value);
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/production-outputs/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  // Weighted average unit cost per product = total cost / total qty
  // (posted only), for the same filters the list uses. Computed server-side so it covers every page.
  async getAverageCost(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/production-outputs/average-cost${this.buildQuery(params)}`,
    );
    const payload = this.unwrapData(response) || {};
    return this.normalizeList(payload?.items).map((item) => ({
      productId: item?.productId || null,
      product: item?.product || null,
      productName: item?.product?.productName || `Product #${item?.productId || ""}`,
      outputsCount: toNumber(item?.outputsCount, 0),
      totalQty: toNumber(item?.totalQty, 0),
      totalCost: toNumber(item?.totalCost, 0),
      avgUnitCost: toNumber(item?.avgUnitCost, 0),
    }));
  }

  async getNextBatchNo(outputDate) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/production-outputs/next-batch-no${this.buildQuery({ outputDate })}`,
    );
    return this.unwrapData(response)?.batchNo || "";
  }

  async create(payload) {
    const normalizedPayload = this.normalizeCreatePayload(payload);
    const response = await this.axios.post(`${this.baseURL}/api/v2/production-outputs`, normalizedPayload);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, payload) {
  const normalizedPayload = this.normalizeCreatePayload(payload);
  const response = await this.axios.post(`${this.baseURL}/api/v2/production-outputs/${id}`, normalizedPayload);
  return this.normalizeRecord(this.unwrapData(response));
}

  async reverse(id, reason = "") {
    const response = await this.axios.post(`${this.baseURL}/api/v2/production-outputs/${id}/reverse`, {
      reason,
    });
    return this.normalizeRecord(this.unwrapData(response));
  }


  async getPostPreview(id) {
  const response = await this.axios.get(
    `${this.baseURL}/api/v2/production-outputs/${id}/post-preview`,
  );
  return this.unwrapData(response);
}

async post(id, payload = {}) {
  const body = payload && typeof payload === "object" ? payload : {};
  const response = await this.axios.post(
    `${this.baseURL}/api/v2/production-outputs/${id}/post`,
    body,
  );
  return this.normalizeRecord(this.unwrapData(response));
}

//   async post(id) {
//   const response = await this.axios.post(
//     `${this.baseURL}/api/v2/production-outputs/${id}/post`,
//   );

//   return this.normalizeRecord(this.unwrapData(response));
// }

async cancel(id, reasonOrPayload = "") {
  const reason =
    typeof reasonOrPayload === "string"
      ? reasonOrPayload
      : (reasonOrPayload?.reason || reasonOrPayload?.remarks || "");
  const response = await this.axios.post(
    `${this.baseURL}/api/v2/production-outputs/${id}/cancel`,
    {
      reason: String(reason || "").trim(),
    },
  );

  return this.normalizeRecord(this.unwrapData(response));
}

  normalizeCreatePayload(payload = {}) {
    const goodQty = toNumber(payload?.goodQty, 0);
    const rejectQty = toNumber(payload?.rejectQty ?? payload?.rejectedQty, 0);
    const reworkQty = toNumber(payload?.reworkQty, 0);
    const isLabourBill = Boolean(payload?.isLabourBill);
    const sectorId = payload?.sectorId != null ? Number(payload.sectorId) : payload?.sectorId;

    return {
      ...payload,
      sectorId,
      destinationSectorId: sectorId,
      rejectQty,
      quantity: toNumber(payload?.quantity, goodQty + rejectQty + reworkQty),
      isLabourBill,
      labourId: isLabourBill && payload?.labourId ? Number(payload.labourId) : null,
      labourCost: isLabourBill ? toNumber(payload?.labourCost, 0) : 0,
    };
  }
}

export default ProductionOutputService;