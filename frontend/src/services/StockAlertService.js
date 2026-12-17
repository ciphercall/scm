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

function deriveSnoozeState(record = {}) {
  if (record?.flags?.isSnoozed) {
    return "snoozed";
  }

  return "active";
}

function formatLabel(value, fallback = "unknown") {
  return String(value || fallback)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildAlertCode(id) {
  return `SAL-${String(id || 0).padStart(6, "0")}`;
}

function normalizeHistoryEntry(entry = {}) {
  return {
    id: entry?.id || null,
    startDate: normalizeDate(entry?.startDate),
    reviewDate: normalizeDate(entry?.reviewDate),
    endDate: normalizeDate(entry?.endDate),
    reason: entry?.reason || "",
    status: entry?.status || "unknown",
    timelineState: entry?.timelineState || entry?.status || "unknown",
    snoozedByName: entry?.snoozedBy?.name || "",
    endedByName: entry?.endedBy?.name || "",
    endedAt: normalizeDateTime(entry?.endedAt),
    createdAt: normalizeDateTime(entry?.createdAt),
    updatedAt: normalizeDateTime(entry?.updatedAt),
  };
}

class StockAlertService extends ServiceBase {
  normalizeRecord(record = {}) {
    const alertId = record?.id || null;

    return {
      ...record,
      id: alertId,
      alertCode: buildAlertCode(alertId),
      productId: record?.product?.id || null,
      productName: record?.product?.name || "-",
      sku: record?.product?.sku || "-",
      sectorId: record?.sector?.id || null,
      sectorName: record?.sector?.name || "-",
      type: record?.alert?.type || "",
      typeLabel: record?.alert?.typeLabel || formatLabel(record?.alert?.type),
      severity: record?.alert?.severity || "info",
      severityLabel: formatLabel(record?.alert?.severity, "info"),
      message: record?.alert?.message || "",
      currentQty: toNumber(record?.quantities?.current, 0),
      thresholdQty: toNumber(record?.quantities?.threshold, 0),
      reorderQty: toNumber(record?.quantities?.reorder, 0),
      expiryDate: normalizeDate(record?.expiry?.date),
      daysToExpiry: toNumber(record?.expiry?.daysToExpiry, 0),
      status: record?.status || "unknown",
      displayStatus: formatLabel(record?.status),
      isActive: Boolean(record?.flags?.isActive),
      isAcknowledged: Boolean(record?.flags?.isAcknowledged),
      isResolved: Boolean(record?.flags?.isResolved),
      isSnoozed: Boolean(record?.flags?.isSnoozed),
      canAcknowledge: Boolean(record?.actions?.canAcknowledge ?? record?.flags?.isActive),
      canResolve: Boolean(record?.actions?.canResolve ?? record?.flags?.isActive ?? record?.flags?.isAcknowledged),
      canSnooze: Boolean(record?.actions?.canSnooze ?? (record?.alert?.type === "low_stock" && record?.flags?.isActive)),
      canReEnable: Boolean(record?.actions?.canReEnable ?? (record?.alert?.type === "low_stock" && record?.flags?.isSnoozed)),
      snoozeState: deriveSnoozeState(record),
      snoozedUntil: normalizeDateTime(record?.snooze?.until),
      reviewDate: normalizeDate(record?.snooze?.until),
      snoozeReason: record?.snooze?.reason || "",
      snoozedByName: record?.snooze?.by?.name || "",
      acknowledgedByName: record?.acknowledgement?.by?.name || "",
      acknowledgedAt: normalizeDateTime(record?.acknowledgement?.at),
      resolvedByName: record?.resolution?.by?.name || "",
      resolvedAt: normalizeDateTime(record?.resolution?.at),
      history: this.normalizeList(record?.history).map((entry) => normalizeHistoryEntry(entry)),
      createdAt: normalizeDateTime(record?.timestamps?.createdAt),
      updatedAt: normalizeDateTime(record?.timestamps?.updatedAt),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-alerts${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getSnoozed(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-alerts/snoozed${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getSummary() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-alerts/summary`);
    return this.unwrapData(response) || {};
  }

  async get(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/stock-alerts/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async generate() {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-alerts/generate`);

    return {
      data: this.unwrapData(response),
      queued: Boolean(response?.data?.queued),
      message: response?.data?.message || "",
    };
  }

  async acknowledge(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-alerts/${id}/acknowledge`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async resolve(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-alerts/${id}/resolve`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async snooze(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-alerts/${id}/snooze`, {
      reason: payload.reason,
      startDate: payload.startDate || null,
      reviewDate: payload.reviewDate || null,
      endDate: payload.endDate || payload.reviewDate || null,
    });

    return this.normalizeRecord(this.unwrapData(response));
  }

  async reEnable(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/stock-alerts/${id}/re-enable`);
    return this.normalizeRecord(this.unwrapData(response));
  }
}

export default StockAlertService;