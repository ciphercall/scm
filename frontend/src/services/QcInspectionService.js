import ServiceBase from "./ServiceBase";
import { withNormalizedUom } from "@/utils/uomUtils";

// qc_inspections.result is auto-derived by the backend from challan / passed /
// failed qty and moisture-fungus deductions.
export const QC_RESULT_LABELS = {
  pending: "Pending",
  fully_pass: "Fully Pass",
  partial_pass: "Partial Pass",
  pass_with_deduct: "Pass with Deduct",
  pass_with_reject: "Pass with Reject",
  // legacy values (existing rows / waive)
  passed: "Passed",
  partial: "Partial",
  failed: "Failed",
  waived: "Waived",
};

export const qcResultLabel = (result) =>
  QC_RESULT_LABELS[result] || result || "Pending";

function toNumber(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toNullableId(value) {
  if (value === "" || value === null || typeof value === "undefined") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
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

function normalizeChunkLog(entry = {}) {
  const rawParams = Array.isArray(entry?.parameterResults) ? entry.parameterResults : [];
  return {
    ...entry,
    id: entry?.id || null,
    challanNo: entry?.challanNo || "",
    lotNo: entry?.lotNo || "",
    batchNo: entry?.batchNo || "",
    serialNo: entry?.serialNo || "",
    expiryDate: normalizeDate(entry?.expiryDate),
    passedQtyDelta: toNumber(entry?.passedQtyDelta, 0),
    failedQtyDelta: toNumber(entry?.failedQtyDelta, 0),
    passedQtyTotal: toNumber(entry?.passedQtyTotal, 0),
    failedQtyTotal: toNumber(entry?.failedQtyTotal, 0),
    parameterResults: rawParams,
    remarks: entry?.remarks || "",
    recordedBy: entry?.recordedBy || entry?.recordedByUser?.id || null,
    recordedByName:
      entry?.recordedByName
      || entry?.recordedByUser?.name
      || entry?.recordedByUser?.username
      || entry?.recordedByUser?.email
      || "",
    recordedAt: normalizeDateTime(entry?.recordedAt || entry?.created_at),
  };
}

function normalizePrintRecord(record = {}) {
  return {
    ...record,
    id: record?.id || null,
    documentType: record?.documentType || "",
    documentLabel: record?.documentLabel || "",
    documentId: record?.documentId || null,
    documentNumber: record?.documentNumber || "",
    companyId: record?.companyId || null,
    verificationCode: record?.verificationCode || "",
    barcodeValue: record?.barcodeValue || record?.verificationCode || "",
    barcodeFormat: record?.barcodeFormat || "code128",
    printedAt: record?.printedAt || "",
    printedById: record?.printedById || null,
    printedByName: record?.printedByName || "",
    snapshot: record?.snapshot || {},
    meta: record?.meta || {},
  };
}

function productName(product = {}) {
  return product?.productName || product?.name || product?.productCode || product?.id || "-";
}

function userName(user = {}) {
  return user?.name || user?.fullName || user?.username || user?.id || "-";
}

function warningTone(status) {
  if (status === "resolved" || status === "accepted_with_note" || status === "auto_cleared") {
    return "accepted";
  }

  if (status === "overridden") {
    return "override";
  }

  if (status === "escalated") {
    return "escalate";
  }

  if (status === "rejected") {
    return "rejected";
  }

  return "info";
}

function warningNeedsAttention(status) {
  const normalized = status || "open";
  return ["open", "escalated", "rejected"].includes(normalized);
}

// Drops incomplete rows (no deductionType chosen yet) and clears whichever
// qty field doesn't apply to the chosen type, mirroring the backend's own
// normalizeDeductions(). Accepts the array shape; also tolerates a lone
// legacy {deductionType, ...} object just in case a caller still passes one.
function normalizeDeductionsForSubmit(deductions) {
  const list = Array.isArray(deductions)
    ? deductions
    : deductions && typeof deductions === "object"
      ? [deductions]
      : [];

  return list
    .filter((entry) => entry?.deductionType === "flat" || entry?.deductionType === "percentage")
    .map((entry) => ({
      deductionType: entry.deductionType,
      deductionQtyFlat: entry.deductionType === "flat" ? (entry.deductionQtyFlat === "" ? null : entry.deductionQtyFlat ?? null) : null,
      deductionQtyPercentage: entry.deductionType === "percentage" ? (entry.deductionQtyPercentage === "" ? null : entry.deductionQtyPercentage ?? null) : null,
      source: entry?.source ?? null,
    }));
}

class QcInspectionService extends ServiceBase {
  normalizeDetail(detail = {}) {
    const minimum = detail?.minValue;
    const maximum = detail?.maxValue;
    const specification = detail?.specification || [minimum, maximum].filter((entry) => entry !== null && typeof entry !== "undefined" && entry !== "").join(" - ");
    const tolerance = [minimum, maximum].filter((entry) => entry !== null && typeof entry !== "undefined" && entry !== "").join(" to ");
    const isWarning = detail?.actualValue !== null && typeof detail?.actualValue !== "undefined" && detail?.actualValue !== "" && detail?.isPassed === false;

    return {
      ...detail,
      id: detail?.id || null,
      parameterId: detail?.parameterId || detail?.parameter?.id || null,
      name: detail?.parameterName || detail?.parameter?.parameterName || detail?.parameter?.name || "Parameter",
      target: specification || "—",
      specification: specification || "—",
      tolerance: tolerance || detail?.unit || "—",
      unit: detail?.unit || "",
      actual: detail?.actualValue === null || typeof detail?.actualValue === "undefined" ? "" : String(detail.actualValue),
      actualValue: detail?.actualValue === null || typeof detail?.actualValue === "undefined" ? "" : String(detail.actualValue),
      minValue: minimum,
      maxValue: maximum,
      isPassed: Boolean(detail?.isPassed),
      result: isWarning ? "warning" : "pass",
      warning: isWarning,
      remarks: detail?.remarks || "",
    moisture: detail?.moisture === null || typeof detail?.moisture === "undefined" ? "" : String(detail.moisture),
    fungus: detail?.fungus === null || typeof detail?.fungus === "undefined" ? "" : String(detail.fungus),
    packagesQty: detail?.packagesQty === null || typeof detail?.packagesQty === "undefined" ? "" : String(detail.packagesQty),
    packagesWeight: detail?.packagesWeight === null || typeof detail?.packagesWeight === "undefined" ? "" : String(detail.packagesWeight),
    image: detail?.image || "",
    // `deductions` is now a list of {deductionType, deductionQtyFlat,
    // deductionQtyPercentage, source} entries against this one row. The
    // `source` field discriminates auto-managed deductions ("moisture",
    // "fungus", "packaging") from manual entries so the index page can label
    // each row without guessing. Falls back to wrapping an old single-deduction
    // shape into a one-entry array so records saved before this change still render.
    deductions: Array.isArray(detail?.deductions)
      ? detail.deductions.map((entry) => ({
          deductionType: entry?.deductionType || "",
          deductionQtyFlat: entry?.deductionQtyFlat ?? null,
          deductionQtyPercentage: entry?.deductionQtyPercentage ?? null,
          source: entry?.source ?? null,
        }))
      : detail?.deductionType
        ? [
            {
              deductionType: detail.deductionType,
              deductionQtyFlat: detail?.deductionQtyFlat ?? null,
              deductionQtyPercentage: detail?.deductionQtyPercentage ?? null,
              source: detail?.source ?? null,
            },
          ]
        : [],
  };
}

  normalizeWarningLog(entry = {}) {
    return {
      ...entry,
      id: entry?.id || null,
      inspectionId: entry?.inspectionId || null,
      inspectionDetailId: entry?.inspectionDetailId || null,
      parameter: entry?.inspectionDetail?.parameterName || entry?.inspection_detail?.parameterName || entry?.inspectionDetailId || "Warning",
      action: entry?.resolutionStatus || "open",
      actionLabel: entry?.resolutionStatus ? String(entry.resolutionStatus).replaceAll("_", " ") : "open",
      tone: warningTone(entry?.resolutionStatus),
      note: entry?.resolutionNote || entry?.warningMessage || entry?.message || "",
      by: userName(entry?.resolver || entry?.resolvedByUser || entry?.resolved_by_user || {}),
      date: normalizeDateTime(entry?.resolvedAt || entry?.resolved_at || entry?.created_at),
      resolutionStatus: entry?.resolutionStatus || "open",
      warningType: entry?.warningType || "",
      actualValue: entry?.actualValue ?? "",
      expectedRange: entry?.expectedRange || "",
      isOpen: !entry?.resolutionStatus || entry?.resolutionStatus === "open",
      needsAttention: warningNeedsAttention(entry?.resolutionStatus),
    };
  }

  normalizeRecord(record = {}) {
    const details = this.normalizeList(record?.details).map((detail) => this.normalizeDetail(detail));
    const sampleQty = toNumber(record?.sampleQty, 0);
    const receivedQty = toNumber(record?.receivedQty, 0);
    const inspectionScopeQty = sampleQty || receivedQty;
    const result = record?.result || "pending";
    let passedQty = toNumber(record?.passedQty, 0);
    let failedQty = toNumber(record?.failedQty, 0);

    if (inspectionScopeQty > 0 && passedQty === 0 && failedQty === 0) {
      if (result === "passed" || result === "fully_pass" || result === "pass_with_deduct") {
        passedQty = inspectionScopeQty;
      } else if (result === "failed") {
        failedQty = inspectionScopeQty;
      }
    }

    const totalChecked = inspectionScopeQty;
    const passRate = totalChecked > 0 ? Math.round((passedQty / totalChecked) * 100) : toNumber(record?.overallScore, 0);
    const warningCount = toNumber(
      record?.warningCount ?? record?.openWarningCount ?? record?.warning_logs_count ?? record?.relatedCounts?.warnings,
      details.filter((detail) => detail.warning).length,
    );
    const inspectedQty = record?.inspectedQty !== null && typeof record?.inspectedQty !== "undefined"
      ? toNumber(record.inspectedQty, passedQty + failedQty)
      : passedQty + failedQty;
    const progressPercent = record?.progressPercent !== null && typeof record?.progressPercent !== "undefined"
      ? toNumber(record.progressPercent, 0)
      : receivedQty > 0
        ? Math.min(100, Math.round((inspectedQty / receivedQty) * 100))
        : 0;

    const chunkLogs = Array.isArray(record?.chunkLogs)
      ? this.normalizeList(record.chunkLogs).map((entry) => normalizeChunkLog(entry))
      : [];

    return withNormalizedUom({
      ...record,
      id: record?.id || null,
      code: record?.inspectionNo || record?.code || "",
      inspectionNo: record?.inspectionNo || record?.code || "",
      challanNo: record?.challanNo || "",
      batchNo: record?.batchNo || "",
      lotNo: record?.lotNo || "",
      expiryDate: normalizeDate(record?.expiryDate),
      warrantyDays: record?.warrantyDays ?? record?.purchaseOrderItem?.warrantyDays ?? null,
      chunkLogs,
      poId: record?.poId || record?.purchaseOrder?.id || null,
      poItemId: record?.poItemId || record?.purchaseOrderItem?.id || null,
      poRef: record?.poRef || record?.purchaseOrder?.poNo || "",
      grnId: record?.grnId || record?.grn?.id || null,
      grnItemId: record?.grnItemId || record?.grnItem?.id || null,
      grnRef: record?.grnRef || record?.grn?.grnNo || record?.grn?.code || "",
      productId: record?.productId || record?.product?.id || record?.grnItem?.productId || null,
      hasSerialTracking: Boolean(record?.hasSerialTracking ?? record?.product?.hasSerialTracking),
      productName: record?.productName || productName(record?.product || record?.grnItem?.product || {}),
      companyId: record?.companyId || record?.company?.id || null,
      companyName: record?.companyName || record?.company?.nameEn || record?.company?.name || "",
      sectorId: record?.sectorId || record?.sector?.id || null,
      sectorName: record?.sectorName || record?.sector?.name || "",
      date: normalizeDate(record?.inspectedAt || record?.created_at),
      inspectedAt: normalizeDateTime(record?.inspectedAt),
      approvedAt: normalizeDateTime(record?.approvedAt),
      inspector: record?.inspectedBy || record?.inspector || null,
      inspectorName: userName(record?.inspectedBy || record?.inspector || {}),
      approverName: userName(record?.approvedBy || record?.approver || {}),
      status: record?.status || "pending",
      result,
      receivedQty,
      sampleQty,
      passedQty,
      failedQty,
      pendingQty: toNumber(record?.pendingQty, Math.max(receivedQty - inspectedQty, 0)),
      inspectedQty,
      progressPercent,
      totalChecked,
      passRate,
      overallScore: toNumber(record?.overallScore, 0),
      remarks: record?.remarks || "",
      resultSummary: record?.resultSummary || "",
      failureReason: record?.failureReason || "",
      failedItemsDisposition: record?.failedItemsDisposition || "",
      detailsCount: toNumber(record?.detailsCount ?? record?.details_count, details.length),
      warningCount,
      parameters: details,
      details,
      items: [
        {
          productName: productName(record?.product || record?.grnItem?.product || {}),
          checkedQty: totalChecked,
          passedQty,
          failedQty: toNumber(record?.failedQty, 0),
          defectType: record?.failedItemsDisposition || "",
        },
      ],
      warningAuditTrail: this.normalizeList(record?.warningLogs).map((entry) => this.normalizeWarningLog(entry)),
    });
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  buildCreatePayload(values = {}) {
    return {
      poId: toNullableId(values.poId),
      poItemId: toNullableId(values.poItemId),
      grnId: toNullableId(values.grnId),
      grnItemId: toNullableId(values.grnItemId),
      productId: toNullableId(values.productId),
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      receivedQty: toNumber(values.receivedQty, 0),
      challanQty: toNumber(values.challanQty, 0),
      sampleQty: toNumber(values.sampleQty, 0),
      createdBy: toNullableId(values.createdBy),
    };
  }

  buildUpdatePayload(values = {}) {
    return {
      remarks: values.remarks || null,
      assignedTo: toNullableId(values.assignedTo),
    };
  }

  buildRecordResultsPayload(values = {}) {
    const payload = {
      remarks: values.remarks || null,
      details: (values.details || [])
        .filter((detail) => detail?.parameterId)
        .map((detail) => ({
          id: toNullableId(detail.id),
          parameterId: toNullableId(detail.parameterId),
          parameterName: detail.parameterName || detail.name || "Parameter",
          unit: detail.unit || null,
          actualValue: detail.actualValue === "" || typeof detail.actualValue === "undefined" ? null : String(detail.actualValue),
          remarks: detail.remarks || null,
        moisture: detail.moisture === "" ? null : detail.moisture,
        fungus: detail.fungus === "" ? null : detail.fungus,
        packagesQty: detail.packagesQty === "" ? null : detail.packagesQty,
        packagesWeight: detail.packagesWeight === "" ? null : detail.packagesWeight,
        image: detail.image || null,
        deductions: normalizeDeductionsForSubmit(detail.deductions),
      })),
  };

    if (values.passedQty !== null && typeof values.passedQty !== "undefined" && values.passedQty !== "") {
      payload.passedQty = toNumber(values.passedQty, 0);
    }

    if (values.failedQty !== null && typeof values.failedQty !== "undefined" && values.failedQty !== "") {
      payload.failedQty = toNumber(values.failedQty, 0);
    }

    if (typeof values.markComplete === "boolean") {
      payload.markComplete = values.markComplete;
    }

    if (values.result) {
      payload.result = values.result;
    }

    if (typeof values.challanNo === "string" && values.challanNo.trim() !== "") {
      payload.challanNo = values.challanNo.trim();
    }

    if (typeof values.serialNo === "string" && values.serialNo.trim() !== "") {
      payload.serialNo = values.serialNo.trim();
    }

    // Serial-tracked products: ask the backend to generate the serial numbers instead of typing them.
    if (values.serialAuto) {
      payload.serialAuto = true;
    }

    if (values.expiryDate) {
      payload.expiryDate = values.expiryDate;
    }

    return payload;
  }

  // Builds the payload for a single line inside a bulk chunk submission.
  // sectorId is included so the backend can store the correct delivery sector
  // on both the QcInspection row and the resulting GRN/stock entries.
  buildBulkLinePayload(line = {}) {
    const entry = {
      poItemId: toNullableId(line.poItemId),
      serialNo: line.serialNo || null,
      serialAuto: Boolean(line.serialAuto),
      expiryDate: line.expiryDate || null,
      details: (line.details || [])
  .filter((detail) => detail?.parameterId)
  .map((detail) => ({
    id: toNullableId(detail.id),
    parameterId: toNullableId(detail.parameterId),
    parameterName: detail.parameterName || detail.name || "Parameter",
    unit: detail.unit || null,
    actualValue:
      detail.actualValue === "" || typeof detail.actualValue === "undefined"
        ? null
        : String(detail.actualValue),
    remarks: detail.remarks || null,
    // Raw material fields
    moisture: detail.moisture === "" ? null : detail.moisture ?? null,
    fungus: detail.fungus === "" ? null : detail.fungus ?? null,
    packagesQty: detail.packagesQty === "" ? null : detail.packagesQty ?? null,
    packagesWeight: detail.packagesWeight === "" ? null : detail.packagesWeight ?? null,
    image: detail.image || null,
    deductions: normalizeDeductionsForSubmit(detail.deductions),
  })),    };

    // Per-line delivery sector — the user-selected sector from the form.
    // Must be forwarded so createInspectionFromPoItem and recordResults
    // store the correct sectorId instead of the PO header sector.
    if (line.sectorId !== null && typeof line.sectorId !== "undefined" && line.sectorId !== "") {
      entry.sectorId = toNumber(line.sectorId, 0) || undefined;
    }

    if (line.passedQty !== null && typeof line.passedQty !== "undefined" && line.passedQty !== "") {
      entry.passedQty = toNumber(line.passedQty, 0);
    }
    if (line.challanQty !== null && typeof line.challanQty !== "undefined" && line.challanQty !== "") {
  entry.challanQty = toNumber(line.challanQty, 0);
}

    // sampleQty carries the "Challan Qty" input — without this the value was
    // silently dropped before POST.
    if (line.sampleQty !== null && typeof line.sampleQty !== "undefined" && line.sampleQty !== "") {
      entry.sampleQty = toNumber(line.sampleQty, 0);
    }

    if (line.failedQty !== null && typeof line.failedQty !== "undefined" && line.failedQty !== "") {
      entry.failedQty = toNumber(line.failedQty, 0);
    }

    if (typeof line.markComplete === "boolean") {
      entry.markComplete = line.markComplete;
    }

    if (line.result) {
      entry.result = line.result;
    }

    if (typeof line.remarks === "string" && line.remarks.trim() !== "") {
      entry.remarks = line.remarks.trim();
    }

    // batchNo: if provided and non-empty, send it so backend reuses it (same-batch mode).
    // If absent/empty, backend auto-generates a fresh batch for this chunk.
    // When newBatchPerChunk is set the backend must always mint a fresh
    // number, so a batchNo must never be sent for that line.
    if (!line.newBatchPerChunk && typeof line.batchNo === "string" && line.batchNo.trim() !== "") {
      entry.batchNo = line.batchNo.trim();
    }

    // newBatchPerChunk: explicitly forwarded so the backend service can also
    // apply the same logic server-side if needed.
    if (typeof line.newBatchPerChunk === "boolean") {
      entry.newBatchPerChunk = line.newBatchPerChunk;
    }

    return entry;
  }

  // Builds the top-level bulk payload.
  // sectorId at the top level is the shared delivery sector for this entire chunk
  // (all lines go to the same sector in one submission). The backend reads it as
  // a fallback when a per-line sectorId is absent.
  buildBulkCreatePayload(values = {}) {
    const payload = {
      lines: Array.isArray(values.lines)
        ? values.lines.map((line) => this.buildBulkLinePayload(line))
        : [],
    };

    // Top-level delivery sector — shared across all lines in this chunk.
    if (values.sectorId !== null && typeof values.sectorId !== "undefined" && values.sectorId !== "") {
      payload.sectorId = toNumber(values.sectorId, 0) || undefined;
    }

    if (typeof values.challanNo === "string" && values.challanNo.trim() !== "") {
      payload.challanNo = values.challanNo.trim();
    }

    if (typeof values.remarks === "string" && values.remarks.trim() !== "") {
      payload.remarks = values.remarks.trim();
    }

    const sectorId = toNullableId(values.sectorId);
    if (sectorId !== null) {
      payload.sectorId = sectorId;
    }

    return payload;
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/qc-inspections${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getPending() {
    const response = await this.axios.get(`${this.baseURL}/api/v2/qc-inspections/pending`);
    return this.normalizeRecords(this.unwrapData(response));
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/qc-inspections/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections`, this.buildCreatePayload(values));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createForPo(poId) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/po/${poId}`);
    return this.normalizeRecords(this.unwrapData(response));
  }

  async bulkCreateFromPo(poId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/qc-inspections/po/${poId}/bulk`,
      this.buildBulkCreatePayload(values),
    );
    const records = this.normalizeRecords(this.unwrapData(response));
    // Duplicate-serial resolutions ride on the envelope as a top-level
    // sibling of `data`; attach them to the returned list so the form can
    // surface them (collectSerialResolutions reads `list.resolutions`).
    const resolutions = response?.data?.resolutions;
    if (Array.isArray(resolutions) && resolutions.length > 0) {
      records.resolutions = resolutions;
    }
    return records;
  }

  async getByPo(poId) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/qc-inspections/po/${poId}`);
    return this.normalizeRecords(this.unwrapData(response));
  }

  async getEligiblePos(params = {}) {
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-inspections/eligible-pos${this.buildQuery(params)}`,
    );
    const payload = this.unwrapData(response) ?? [];
    return Array.isArray(payload) ? payload : payload?.data || [];
  }

  async getTrackingPreview({ poId, challanNo, sectorId, poItemIds = [] } = {}) {
    const params = new URLSearchParams();
    params.set("poId", String(poId));
    if (challanNo) {
      params.set("challanNo", challanNo);
    }
    if (sectorId !== undefined && sectorId !== null && sectorId !== "") {
      params.set("sectorId", String(sectorId));
    }
    (poItemIds || []).forEach((id) => {
      params.append("poItemIds[]", String(id));
    });
    const response = await this.axios.get(
      `${this.baseURL}/api/v2/qc-inspections/tracking-preview?${params.toString()}`,
    );
    const data = this.unwrapData(response) || {};
    return {
      lotNo: data.lotNo || "",
      lines: Array.isArray(data.lines) ? data.lines : [],
    };
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/qc-inspections/${id}`, this.buildUpdatePayload(values));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async updateChunk(inspectionId, chunkId, values = {}) {
    const response = await this.axios.put(
      `${this.baseURL}/api/v2/qc-inspections/${inspectionId}/chunks/${chunkId}`,
      values,
    );
    return normalizeChunkLog(this.unwrapData(response) || {});
  }

  async start(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/${id}/start`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async recordResults(id, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/${id}/record-results`, this.buildRecordResultsPayload(values));
    return this.normalizeRecord(this.unwrapData(response));
  }

  async complete(id, result, options = {}) {
    const payload = result && typeof result === "object" && !Array.isArray(result)
      ? result
      : {
          result,
          ...options,
        };

    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/${id}/complete`, {
      result: payload.result,
      overrideWarnings: Boolean(payload.overrideWarnings),
      resolutionNote: payload.resolutionNote || null,
    });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async receive(id) {
  const response = await this.axios.post(
    `${this.baseURL}/api/v2/qc-inspections/${id}/receive`
  );

  return this.normalizeRecord(this.unwrapData(response));
}

  async getWarnings(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/qc-inspections/${id}/warnings`);
    return this.normalizeList(this.unwrapCollection(response)).map((entry) => this.normalizeWarningLog(entry));
  }

  async resolveWarning(id, payload = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/${id}/warnings/${id}/resolve`, payload);
    return this.normalizeWarningLog(this.unwrapData(response));
  }

  async acceptWarning(id, payload = {}) {
    return this.resolveWarning(id, {
      resolutionStatus: "accepted_with_note",
      resolutionNote: payload.resolutionNote,
    });
  }

  async escalateWarning(id, payload = {}) {
    return this.resolveWarning(id, {
      resolutionStatus: "escalated",
      resolutionNote: payload.resolutionNote,
    });
  }

  async rejectWarning(id, payload = {}) {
    return this.resolveWarning(id, {
      resolutionStatus: "rejected",
      resolutionNote: payload.resolutionNote,
    });
  }

  async overrideWarning(id, payload = {}) {
    return this.resolveWarning(id, {
      resolutionStatus: "overridden",
      resolutionNote: payload.resolutionNote,
    });
  }

  async waive(id, reason) {
    const payload = reason && typeof reason === "object" && !Array.isArray(reason)
      ? reason
      : { reason };

    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/${id}/waive`, {
      reason: payload.reason || payload.remarks || "",
    });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async cancel(id) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/${id}/cancel`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async createSummaryPrintRecord(inspectionIds = []) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/qc-inspections/summary-print-records`, {
      inspectionIds,
    });

    return normalizePrintRecord(this.unwrapData(response));
  }
}

export default QcInspectionService;