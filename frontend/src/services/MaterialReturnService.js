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

function cleanId(value) {
  return value === "null" || value === undefined ? null : value;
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

function normalizeEntity(value, fallback = "-") {
  if (!value) {
    return { id: null, name: fallback, code: "" };
  }

  if (typeof value === "string" || typeof value === "number") {
    return { id: null, name: String(value), code: "" };
  }

  return {
    id: readFirst(value?.id, value?.sectorId, value?.sector_id, value?.projectId, value?.project_id),
    name: readFirst(
      value?.name,
      value?.projectName,
      value?.project_name,
      value?.salesPointName,
      value?.sales_point_name,
      value?.code,
      fallback,
    ),
    code: readFirst(value?.projectCode, value?.project_code, value?.code, ""),
  };
}

function normalizeIssue(value) {
  if (!value) {
    return { id: null, code: "", name: "-", status: "" };
  }

  if (typeof value === "string" || typeof value === "number") {
    return {
      id: null,
      code: String(value),
      name: String(value),
      status: "",
    };
  }

  const code = readFirst(value?.issueNo, value?.issue_no, value?.code, `Issue ${value?.id || ""}`.trim());

  return {
    id: readFirst(value?.id, value?.issueId, value?.issue_id),
    code,
    name: readFirst(value?.issueNo, value?.issue_no, value?.code, value?.name, code, "-"),
    status: readFirst(value?.status, ""),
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

function deriveItemStatus(item, recordStatus, acceptedQty, rejectedQty, pendingInspectionQty) {
  if (item?.status) {
    return item.status;
  }

  if (pendingInspectionQty > 0) {
    if (["pending_inspection", "inspected"].includes(recordStatus)) {
      return recordStatus;
    }

    return "draft";
  }

  if (acceptedQty > 0 && rejectedQty > 0) {
    return "partially_accepted";
  }

  if (acceptedQty > 0) {
    return "accepted";
  }

  if (rejectedQty > 0) {
    return "rejected";
  }

  return recordStatus || "draft";
}

const STATUS_PROGRESS = {
  draft: 10,
  pending_inspection: 40,
  inspected: 68,
  accepted: 86,
  partially_accepted: 82,
  completed: 100,
  rejected: 18,
  cancelled: 0,
};

class MaterialReturnService extends ServiceBase {
  normalizeItem(item = {}, recordStatus = "draft") {
    const product = normalizeProduct(item);
    const returnedQty = toNumber(readFirst(item?.returnedQty, item?.returned_qty, item?.qty), 0);
    const acceptedQty = toNumber(readFirst(item?.acceptedQty, item?.accepted_qty), 0);
    const rejectedQty = toNumber(readFirst(item?.rejectedQty, item?.rejected_qty), 0);
    const pendingInspectionQty = Math.max(returnedQty - acceptedQty - rejectedQty, 0);
    const totalCost = toNumber(
      readFirst(item?.totalCost, item?.total_cost),
      toNumber(readFirst(item?.unitCost, item?.unit_cost), 0) * returnedQty,
    );

    return withNormalizedUom({
      ...item,
      id: cleanId(readFirst(item?.id)),
      issueItemId: cleanId(readFirst(item?.issueItemId, item?.issue_item_id)),
      productId: cleanId(product.id),
      productName: product.name,
      sku: product.sku,
      returnedQty,
      acceptedQty,
      rejectedQty,
      pendingInspectionQty,
      unitCost: toNumber(readFirst(item?.unitCost, item?.unit_cost), 0),
      totalCost,
      condition: readFirst(item?.condition, "good"),
      batchNo: readFirst(item?.batchNo, item?.batch_no, ""),
      lotNo: readFirst(item?.lotNo, item?.lot_no, ""),
      serialNo: readFirst(item?.serialNo, item?.serial_no, ""),
      inspectionRemarks: readFirst(item?.inspectionRemarks, item?.inspection_remarks, ""),
      remarks: readFirst(item?.remarks, ""),
      status: deriveItemStatus(item, recordStatus, acceptedQty, rejectedQty, pendingInspectionQty),
    });
  }

  normalizeRecord(record = {}) {
    const status = readFirst(record?.status, "draft");
    const company = readFirst(record?.company, record?.companyInfo);
    const sector = normalizeEntity(readFirst(record?.sector, record?.sectorInfo), "-");
    const department = normalizeEntity(readFirst(record?.department, record?.departmentInfo), "-");
    const project = normalizeEntity(readFirst(record?.project, record?.projectInfo), "-");
    const issue = normalizeIssue(readFirst(record?.originalIssue, record?.original_issue, record?.issue));
    const returnedBy = readFirst(
      record?.returner,
      record?.returnedByUser,
      typeof record?.returnedBy === "object" ? record?.returnedBy : null,
      record?.returned_by,
    );
    const inspectedBy = readFirst(
      record?.inspectedByUser,
      record?.inspected_by_user,
      typeof record?.inspectedBy === "object" ? record?.inspectedBy : null,
      record?.inspected_by,
    );
    const acceptedBy = readFirst(
      record?.acceptedByUser,
      record?.accepted_by_user,
      typeof record?.acceptedBy === "object" ? record?.acceptedBy : null,
      record?.accepted_by,
    );
    const creator = readFirst(
      record?.creator,
      record?.createdByUser,
      typeof record?.createdBy === "object" ? record?.createdBy : null,
      record?.created_by,
    );
    const items = this.normalizeList(readFirst(record?.items, record?.returnItems, record?.return_items, []))
      .map((item) => this.normalizeItem(item, status));
    const hasItems = items.length > 0;
    const derivedTotalItems = items.length;
    const derivedReturnedQtyTotal = sumItems(items, "returnedQty");
    const derivedAcceptedQtyTotal = sumItems(items, "acceptedQty");
    const derivedRejectedQtyTotal = sumItems(items, "rejectedQty");
    const derivedPendingInspectionQtyTotal = sumItems(items, "pendingInspectionQty");
    const rawTotalItems = toNumber(
      readFirst(record?.itemsCount, record?.items_count, record?.totalItems, record?.total_items, record?.totals?.items),
      0,
    );
    const totalItems = preferDerivedMetric(rawTotalItems, derivedTotalItems, hasItems);
    const totalReturnedQty = preferDerivedMetric(
      toNumber(
        readFirst(
          record?.totalReturnedQty,
          record?.returnedQtyTotal,
          record?.returned_qty_total,
          record?.totalQty,
          record?.total_qty,
          record?.totals?.qty,
        ),
        0,
      ),
      derivedReturnedQtyTotal,
      hasItems,
    );
    const totalAcceptedQty = preferDerivedMetric(
      toNumber(
        readFirst(
          record?.totalAcceptedQty,
          record?.acceptedQtyTotal,
          record?.accepted_qty_total,
          record?.totals?.acceptedQty,
          record?.totals?.accepted_qty,
        ),
        0,
      ),
      derivedAcceptedQtyTotal,
      hasItems,
    );
    const totalRejectedQty = preferDerivedMetric(
      toNumber(
        readFirst(
          record?.totalRejectedQty,
          record?.rejectedQtyTotal,
          record?.rejected_qty_total,
          record?.totals?.rejectedQty,
          record?.totals?.rejected_qty,
        ),
        0,
      ),
      derivedRejectedQtyTotal,
      hasItems,
    );
    const totalPendingInspectionQty = Math.max(
      preferDerivedMetric(
        toNumber(
          readFirst(
            record?.totalPendingInspectionQty,
            record?.pendingInspectionQtyTotal,
            record?.pending_inspection_qty_total,
          ),
          0,
        ),
        derivedPendingInspectionQtyTotal,
        hasItems,
      ) || (totalReturnedQty - totalAcceptedQty - totalRejectedQty),
      0,
    );
    const totalValue = preferDerivedMetric(
      toNumber(readFirst(record?.totalValue, record?.total_value, record?.total_cost_total, record?.totals?.value), 0),
      sumItems(items, "totalCost"),
      hasItems,
    );
    const acceptedItemsCount = items.filter((item) => item.acceptedQty > 0).length;
    const rejectedItemsCount = items.filter((item) => item.rejectedQty > 0).length;
    const pendingInspectionItemsCount = items.filter((item) => item.pendingInspectionQty > 0).length;
    const inspectionBaseQty = Math.max(totalReturnedQty, 0);
    const inspectionProgressPercent = inspectionBaseQty > 0
      ? Math.round(Math.min((totalAcceptedQty + totalRejectedQty) / inspectionBaseQty, 1) * 100)
      : 0;
    const acceptanceProgressPercent = inspectionBaseQty > 0
      ? Math.round(Math.min(totalAcceptedQty / inspectionBaseQty, 1) * 100)
      : 0;
    const progressPercent = status === "completed"
      ? 100
      : ["accepted", "partially_accepted"].includes(status)
        ? Math.max(STATUS_PROGRESS[status] || 0, acceptanceProgressPercent)
        : status === "inspected"
          ? Math.max(STATUS_PROGRESS.inspected, inspectionProgressPercent)
          : status === "pending_inspection"
            ? Math.max(STATUS_PROGRESS.pending_inspection, inspectionProgressPercent)
            : STATUS_PROGRESS[status] || 0;

    return {
      ...record,
      id: cleanId(readFirst(record?.id)),
      code: readFirst(record?.returnNo, record?.return_no, record?.code, `Return ${record?.id || ""}`.trim()),
      returnNo: readFirst(record?.returnNo, record?.return_no, record?.code, ""),
      companyId: cleanId(readFirst(record?.companyId, record?.company_id, company?.id)),
      companyName: normalizeName(
        typeof company === "string"
          ? company
          : readFirst(record?.companyName, record?.company_name, company?.nameEn, company?.name_en, company?.name),
        "",
      ),
      sectorId: cleanId(readFirst(record?.sectorId, record?.sector_id, sector.id)),
      sectorName: sector.name,
      sectorCode: sector.code,
      departmentId: cleanId(readFirst(record?.departmentId, record?.department_id, department.id)),
      departmentName: department.name,
      departmentCode: department.code,
      projectId: cleanId(readFirst(record?.projectId, record?.project_id, project.id)),
      projectName: project.name,
      projectCode: project.code,
      issueId: cleanId(readFirst(record?.issueId, record?.issue_id, issue.id)),
      issueReference: readFirst(record?.issueReference, issue.code, issue.name, ""),
      issueStatus: issue.status,
      returnDate: normalizeDate(readFirst(record?.returnDate, record?.return_date)),
      returnType: readFirst(record?.returnType, record?.return_type, "excess_return"),
      returnReason: readFirst(record?.returnReason, record?.return_reason, ""),
      returnedById: cleanId(readFirst(
        record?.returnedById,
        record?.returned_by,
        returnedBy?.id,
        typeof record?.returnedBy === "number" || typeof record?.returnedBy === "string" ? record?.returnedBy : null,
      )),
      returnedByName: normalizeName(returnedBy, normalizeName(readFirst(record?.returnedByName, record?.returned_by_name), "-")),
      inspectedByName: normalizeName(inspectedBy, normalizeName(readFirst(record?.inspectedByName, record?.inspected_by_name), "-")),
      acceptedByName: normalizeName(acceptedBy, normalizeName(readFirst(record?.acceptedByName, record?.accepted_by_name), "-")),
      createdByName: normalizeName(creator, normalizeName(readFirst(record?.createdByName, record?.created_by_name), "-")),
      totalItems,
      totalReturnedQty,
      totalAcceptedQty,
      totalRejectedQty,
      totalPendingInspectionQty,
      totalValue,
      acceptedItemsCount,
      rejectedItemsCount,
      pendingInspectionItemsCount,
      inspectionProgressPercent,
      acceptanceProgressPercent,
      progressPercent,
      remarks: readFirst(record?.remarks, ""),
      status,
      statusLabel: String(status).replace(/_/g, " "),
      createdAt: normalizeDateTime(readFirst(record?.created_at, record?.createdAt)),
      updatedAt: normalizeDateTime(readFirst(record?.updated_at, record?.updatedAt)),
      inspectedAt: normalizeDateTime(readFirst(record?.inspectedAt, record?.inspected_at)),
      acceptedAt: normalizeDateTime(readFirst(record?.acceptedAt, record?.accepted_at)),
      items,
      canEdit: ["draft", "pending_inspection"].includes(status),
      canSubmit: status === "draft",
      canInspect: status === "pending_inspection",
      canAccept: status === "inspected",
      canReject: ["pending_inspection", "inspected"].includes(status),
      canComplete: ["accepted", "partially_accepted"].includes(status),
      canCancel: ["draft", "pending_inspection", "inspected", "rejected"].includes(status),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-returns${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta, payload),
    };
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-returns/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/material-returns`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/material-returns/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/material-returns/${id}`);
  }

  async getSerialOptions(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-returns/serial-options`, { params });
    return response?.data || { hasSerialTracking: false, data: [] };
  }

  async addItem(returnId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/material-returns/${returnId}/items`, {
      returnId: Number(returnId),
      ...values,
    });
    return this.normalizeItem(this.unwrapData(response));
  }

  async updateItem(returnId, itemId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/material-returns/${returnId}/items/${itemId}`, values);
    return this.normalizeItem(this.unwrapData(response) || { id: itemId, ...values });
  }

  async removeItem(returnId, itemId) {
    return this.axios.delete(`${this.baseURL}/api/v2/material-returns/${returnId}/items/${itemId}`);
  }

  async syncItems(returnId, nextItems = [], currentItems = []) {
    if (!returnId || returnId === "null") {
      throw new Error("Invalid return id provided for item sync.");
    }

    const currentIds = new Set(currentItems.map((item) => item.id).filter(Boolean));
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));

    for (const item of nextItems) {
      const payload = {
        productId: Number(item.productId),
        issueItemId: item.issueItemId ? Number(item.issueItemId) : null,
        stockId: item.stockId ? Number(item.stockId) : null,
        returnedQty: Number(item.returnedQty),
        acceptedQty: item.acceptedQty === "" || item.acceptedQty === null || item.acceptedQty === undefined ? 0 : Number(item.acceptedQty),
        rejectedQty: item.rejectedQty === "" || item.rejectedQty === null || item.rejectedQty === undefined ? 0 : Number(item.rejectedQty),
        ...buildUomPayload(item),
        custodyType: item.custodyType || null,
        custodyHolderId: item.custodyHolderId === "" || item.custodyHolderId === null || item.custodyHolderId === undefined ? null : Number(item.custodyHolderId),
        condition: item.condition || null,
        batchNo: item.batchNo || null,
        lotNo: item.lotNo || null,
        serialNo: item.serialNo || null,
        inspectionRemarks: item.inspectionRemarks || null,
        remarks: item.remarks || null,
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

  async submit(id) {
    return this.axios.post(`${this.baseURL}/api/v2/material-returns/${id}/submit`);
  }

  // async inspect(id, inspectionResults = []) {
  //   return this.axios.post(`${this.baseURL}/api/v2/material-returns/${id}/inspect`, {
  //     inspectionResults: inspectionResults.map((item) => ({
  //       id: Number(item.id),
  //       acceptedQty: Number(item.acceptedQty ?? item.returnedQty ?? 0),
  //       rejectedQty: Number(item.rejectedQty ?? 0),
  //       condition: item.condition || "good",
  //     })),
  //   });
  // }

  async inspect(id, payload = {}) {
  const inspectionResults = Array.isArray(payload)
    ? payload
    : payload.inspectionResults || payload.items || [];

  return this.axios.post(
    `${this.baseURL}/api/v2/material-returns/${id}/inspect`,
    {
      inspectionResults: inspectionResults.map((item) => ({
        id: Number(item.id),
        acceptedQty: Number(item.acceptedQty ?? item.returnedQty ?? 0),
        rejectedQty: Number(item.rejectedQty ?? 0),
        condition: item.condition || "good",
      })),
    },
  );
}

  async accept(id, payload = {}) {
    return this.axios.post(`${this.baseURL}/api/v2/material-returns/${id}/accept`,
      payload || {}
    );
  }

  async reject(id, payload = {}) {
    const reason = payload?.reason || payload?.remarks || "";
    return this.axios.post(`${this.baseURL}/api/v2/material-returns/${id}/reject`, { reason });
  }

  async complete(id, payload = {}) {
    return this.axios.post(`${this.baseURL}/api/v2/material-returns/${id}/complete`,
      payload || {}
    );
  }

  async cancel(id, payload = {}) {
    return this.axios.post(`${this.baseURL}/api/v2/material-returns/${id}/cancel`,
      payload || {}
    );
  }

  async createFromIssue(issueId, items = []) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/material-returns/from-issue/${issueId}`, { items });
    return this.normalizeRecord(this.unwrapData(response));
  }

  async getUnassignedItems(sectorId, params = {}) {
    const query = this.buildQuery({ sectorId, ...params });
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-returns/unassigned-items${query}`);
    return this.unwrapData(response) || [];
  }

  async getCustodyProducts(sectorId, issueType, params = {}) {
    const query = this.buildQuery({ sectorId, issueType, ...params });
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-returns/custody-products${query}`);
    return this.unwrapData(response) || [];
  }

  async getPrintUrl(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-returns/${id}/print`);
    return this.unwrapData(response)?.print_url || response?.data?.print_url || "";
  }
}

export default MaterialReturnService;