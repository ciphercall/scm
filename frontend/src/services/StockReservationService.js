import ServiceBase from "./ServiceBase";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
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

function formatLabel(value) {
  return String(value || "unknown")
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .trim();
}

function daysUntil(value) {
  if (!value) {
    return null;
  }

  const target = new Date(`${String(value).slice(0, 10)}T00:00:00`);

  if (Number.isNaN(target.getTime())) {
    return null;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

class StockReservationService extends ServiceBase {
  normalizeRecord(record = {}) {
    const status = record?.status || "unknown";
    const requiredDate = normalizeDate(record?.dates?.required);
    const expiryDate = normalizeDate(record?.dates?.expiry);
    const reservedQty = toNumber(record?.quantities?.reserved, 0);
    const issuedQty = toNumber(record?.quantities?.issued, 0);
    const remainingQty = toNumber(
      record?.quantities?.remaining,
      Math.max(0, reservedQty - issuedQty),
    );
    const isExpired = Boolean(record?.flags?.isExpired);
    const isFulfilled = Boolean(record?.flags?.isFulfilled ?? status === "fulfilled");
    const isCancelled = Boolean(record?.flags?.isCancelled ?? status === "cancelled");
    const displayStatus = isExpired && !isFulfilled && !isCancelled ? "expired" : status;
    const requiredDaysAway = daysUntil(requiredDate);
    const expiryDaysAway = daysUntil(expiryDate);

    return {
      ...record,
      id: record?.id || null,
      stockId: record?.stock?.id || null,
      productId: record?.product?.id || null,
      productName: record?.product?.name || "-",
      sku: record?.product?.sku || "-",
      sectorId: record?.sector?.id || null,
      sectorName: record?.sector?.name || "-",
      documentType: record?.document?.type || "",
      documentTypeLabel: formatLabel(record?.document?.type || "unknown"),
      documentId: record?.document?.id || null,
      documentNo: record?.document?.no || "",
      reservedQty,
      issuedQty,
      remainingQty,
      percentageIssued: toNumber(
        record?.quantities?.percentageIssued,
        reservedQty > 0 ? (issuedQty / reservedQty) * 100 : 0,
      ),
      uom: record?.uom || "",
      batchNo: record?.batch?.batchNo || "",
      lotNo: record?.batch?.lotNo || "",
      reservationDate: normalizeDate(record?.dates?.reservation),
      requiredDate,
      expiryDate,
      status,
      displayStatus,
      isActive: Boolean(record?.flags?.isActive ?? ["active", "partially_issued"].includes(status)),
      isExpired,
      isFulfilled,
      isCancelled,
      isPartiallyIssued: Boolean(record?.flags?.isPartiallyIssued ?? status === "partially_issued"),
      canRelease: Boolean(record?.actions?.canRelease ?? (["active", "partially_issued"].includes(status) && remainingQty > 0)),
      requiredDaysAway,
      expiryDaysAway,
      isDueSoon: requiredDaysAway !== null && requiredDaysAway >= 0 && requiredDaysAway <= 3 && !isCancelled && !isFulfilled,
      isOverdue: requiredDaysAway !== null && requiredDaysAway < 0 && !isCancelled && !isFulfilled,
      isExpiringSoon: expiryDaysAway !== null && expiryDaysAway >= 0 && expiryDaysAway <= 3 && !isCancelled && !isFulfilled,
      remarks: record?.remarks || "",
      createdByName: record?.createdBy?.name || "",
      createdAt: normalizeDateTime(record?.timestamps?.createdAt),
      updatedAt: normalizeDateTime(record?.timestamps?.updatedAt),
      canIssue: ["active", "partially_issued"].includes(record?.status),
      canCancel: record?.status === "active" && issuedQty === 0,
    
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/reservations${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock/reservations/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(stockId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock/${stockId}/reserve`, {
      reservedQty: Number(values.reservedQty),
      documentType: values.documentType,
      documentId: Number(values.documentId),
      documentNo: values.documentNo,
      requiredDate: values.requiredDate || null,
      expiryDate: values.expiryDate || null,
      remarks: values.remarks || null,
    });

    return this.normalizeRecord(this.unwrapData(response));
  }

  // async release(id) {
  //   return this.axios.delete(`${this.baseURL}/api/v2/stock/reservations/${id}`);
  // }

  async release(id, values = {}) {
  const response = await this.axios.delete(
    `${this.baseURL}/api/v2/stock/reservations/${id}`,
    {
      data: {
        additionalOverheadCost: toNumber(
          values.additionalOverheadCost,
          0
        ),
      },
    }
  );

  return this.normalizeRecord(this.unwrapData(response));
}
}

export default StockReservationService;