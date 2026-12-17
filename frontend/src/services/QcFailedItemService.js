import ServiceBase from "./ServiceBase";
import { normalizeDate, normalizeDateTime, toNumber } from "./ScmBatch12Utils";

function normalizeRecord(record = {}) {
  return {
    ...record,
    id: record?.id || null,
    qcInspectionId: record?.qcInspectionId || record?.inspection?.id || null,
    inspectionNo: record?.inspectionNo || record?.inspection?.inspectionNo || "",
    poRef: record?.poRef || record?.purchaseOrder?.poNo || "",
    poId: record?.poId || record?.purchaseOrder?.id || null,
    productId: record?.productId || record?.product?.id || null,
    productName: record?.productName || record?.product?.productName || "",
    productCode: record?.productCode || record?.product?.productId || "",
    vendorId: record?.vendorId || record?.vendor?.id || null,
    vendorName:
      record?.vendorName
      || record?.vendor?.displayName
      || record?.vendor?.display_name
      || "",
    sectorId: record?.sectorId || record?.sector?.id || null,
    sectorName: record?.sectorName || record?.sector?.name || "",
    companyId: record?.companyId || null,
    failedQty: toNumber(record?.failedQty, 0),
    returnedQty: toNumber(record?.returnedQty, 0),
    remainingQty: toNumber(record?.remainingQty, toNumber(record?.failedQty, 0) - toNumber(record?.returnedQty, 0)),
    status: record?.status || "pending",
    batchNo: record?.batchNo || "",
    lotNo: record?.lotNo || "",
    unitCost: toNumber(record?.unitCost, 0),
    recordedAt: normalizeDateTime(record?.recordedAt),
    recordedDate: normalizeDate(record?.recordedAt),
    vendorReturnId: record?.vendorReturnId || record?.vendorReturn?.id || null,
    vendorReturnNo: record?.vendorReturnNo || record?.vendorReturn?.returnNo || "",
    vendorReturnStatus: record?.vendorReturnStatus || record?.vendorReturn?.status || "",
    chunkLog: record?.chunkLog || null,
    inspection: record?.inspection || null,
  };
}

class QcFailedItemService extends ServiceBase {
  normalizeRecords(records = []) {
    return this.normalizeList(records).map((record) => normalizeRecord(record));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-failed-items${this.buildQuery(params)}`,
    );
    const payload = response?.data;
    const items = this.normalizeRecords(payload?.data || []);
    const meta = this.normalizePaginationMeta(payload?.meta || payload?.data?.meta);

    return { items, meta };
  }

  async getSummary(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-failed-items/summary${this.buildQuery(params)}`,
    );
    return this.unwrapData(response)?.data || this.unwrapData(response) || {};
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/qc-failed-items/${id}`);
    return normalizeRecord(this.unwrapData(response));
  }

  async returnToVendor(id, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/qc-failed-items/${id}/return-to-vendor`,
      values,
    );
    const payload = this.unwrapData(response) || {};
    return {
      ...payload,
      qcFailedItem: normalizeRecord(payload?.qcFailedItem || payload?.data?.qcFailedItem),
      vendorReturn: payload?.vendorReturn || payload?.data?.vendorReturn,
    };
  }
}

export default QcFailedItemService;
