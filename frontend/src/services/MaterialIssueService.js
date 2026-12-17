import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";
import { STOCK_CONDITIONS } from "@/constant/stockDomain";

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

function isPreApprovalStatus(status) {
  return ["draft", "pending_approval"].includes(status);
}

function deriveItemStatus(item, issueStatus, requestedQty, approvedQty, issuedQty) {
  if (item?.status) {
    return item.status;
  }

  const baseQty = isPreApprovalStatus(issueStatus) ? requestedQty : approvedQty;

  if (baseQty > 0 && issuedQty >= baseQty) {
    return "issued";
  }

  if (issuedQty > 0) {
    return "partially_issued";
  }

  if (!isPreApprovalStatus(issueStatus) && approvedQty > 0) {
    return "approved";
  }

  if (requestedQty > 0) {
    return "requested";
  }

  return "draft";
}

const STATUS_PROGRESS = {
  draft: 10,
  pending_approval: 35,
  approved: 55,
  partially_issued: 78,
  issued: 92,
  completed: 100,
  cancelled: 0,
};

class MaterialIssueService extends ServiceBase {
  normalizeItem(item = {}, issueStatus = "draft") {
    const product = normalizeProduct(item);
    const requestedQty = toNumber(readFirst(item?.requestedQty, item?.requested_qty, item?.qty), 0);
    const approvedQtyValue = readFirst(item?.approvedQty, item?.approved_qty);
    const approvedQty = approvedQtyValue === null ? requestedQty : toNumber(approvedQtyValue, requestedQty);
    const issuedQty = toNumber(readFirst(item?.issuedQty, item?.issued_qty), 0);
    const returnedQty = toNumber(readFirst(item?.returnedQty, item?.returned_qty), 0);
    const baseQty = isPreApprovalStatus(issueStatus) ? requestedQty : approvedQty;
    const status = deriveItemStatus(item, issueStatus, requestedQty, approvedQty, issuedQty);

    return withNormalizedUom({
      ...item,
      id: cleanId(readFirst(item?.id)),
      stockId: cleanId(readFirst(item?.stockId, item?.stock_id)),
      reservationId: cleanId(readFirst(item?.reservationId, item?.reservation_id)),
      productId: cleanId(product.id),
      productName: product.name,
      sku: product.sku,
      requestedQty,
      approvedQty,
      issuedQty,
      returnedQty,
      openQty: Math.max(requestedQty - issuedQty, 0),
      outstandingQty: Math.max(baseQty - issuedQty, 0),
      returnableQty: Math.max(issuedQty - returnedQty, 0),
      unitCost: toNumber(readFirst(item?.unitCost, item?.unit_cost), 0),
      totalCost: toNumber(readFirst(item?.totalCost, item?.total_cost), 0),
      batchNo: readFirst(item?.batchNo, item?.batch_no, ""),
      lotNo: readFirst(item?.lotNo, item?.lot_no, ""),
      serialNo: readFirst(item?.serialNo, item?.serial_no, ""),
      stockCondition: readFirst(item?.stockCondition, item?.stock_condition, "good"),
      status,
      remarks: readFirst(item?.remarks, ""),
    });
  }

  normalizeRecord(record = {}) {
    const status = readFirst(record?.status, "draft");
    const company = readFirst(record?.company, record?.companyInfo);
    const sector = normalizeEntity(readFirst(record?.sector, record?.sectorInfo), "-");
    const department = normalizeEntity(readFirst(record?.department, record?.departmentInfo), "-");
    const project = normalizeEntity(readFirst(record?.project, record?.projectInfo), "-");
    const requester = readFirst(record?.requester, record?.requestedBy, record?.requested_by);
    const approver = readFirst(record?.approvedByUser, record?.approvedBy, record?.approved_by);
    const issuer = readFirst(record?.issuedByUser, record?.issuedBy, record?.issued_by);
    const creator = readFirst(record?.creator, record?.createdBy, record?.created_by);
    const vehicle = readFirst(record?.vehicle, record?.vehicleInfo);
    const items = this.normalizeList(readFirst(record?.items, record?.issueItems, record?.issue_items, []))
      .map((item) => this.normalizeItem(item, status));
    const hasItems = items.length > 0;
    const derivedTotalItems = items.length;
    const derivedRequestedQtyTotal = sumItems(items, "requestedQty");
    const derivedApprovedQtyTotal = sumItems(items, "approvedQty");
    const derivedIssuedQtyTotal = sumItems(items, "issuedQty");
    const derivedReturnedQtyTotal = sumItems(items, "returnedQty");
    const derivedOutstandingQtyTotal = sumItems(items, "outstandingQty");
    const rawTotalItems = toNumber(readFirst(record?.itemsCount, record?.items_count, record?.totalItems, record?.total_items, record?.totals?.items), 0);
    const totalItems = preferDerivedMetric(rawTotalItems, derivedTotalItems, hasItems);
    const totalRequestedQty = preferDerivedMetric(
      toNumber(readFirst(record?.totalRequestedQty, record?.requestedQtyTotal, record?.requested_qty_total, record?.totalQty, record?.total_qty, record?.totals?.qty), 0),
      derivedRequestedQtyTotal,
      hasItems,
    );
    const totalApprovedQty = preferDerivedMetric(
      toNumber(readFirst(record?.totalApprovedQty, record?.approvedQtyTotal, record?.approved_qty_total, record?.totals?.approvedQty, record?.totals?.approved_qty), 0),
      derivedApprovedQtyTotal,
      hasItems,
    );
    const totalIssuedQty = preferDerivedMetric(
      toNumber(readFirst(record?.totalIssuedQty, record?.issuedQtyTotal, record?.issued_qty_total, record?.totals?.issuedQty, record?.totals?.issued_qty), 0),
      derivedIssuedQtyTotal,
      hasItems,
    );
    const totalReturnedQty = preferDerivedMetric(
      toNumber(readFirst(record?.totalReturnedQty, record?.returnedQtyTotal, record?.returned_qty_total, record?.totals?.returnedQty, record?.totals?.returned_qty), 0),
      derivedReturnedQtyTotal,
      hasItems,
    );
    const totalOutstandingQty = isPreApprovalStatus(status)
      ? Math.max(totalRequestedQty - totalIssuedQty, 0)
      : preferDerivedMetric(
          toNumber(readFirst(record?.totalOutstandingQty, record?.outstandingQtyTotal, record?.outstanding_qty_total), 0),
          derivedOutstandingQtyTotal,
          hasItems,
        );
    const totalValue = preferDerivedMetric(
      toNumber(readFirst(record?.totalValue, record?.total_value, record?.totals?.value), 0),
      sumItems(items, "totalCost"),
      hasItems,
    );
    const fullyIssuedItemsCount = items.filter((item) => item.outstandingQty <= 0 && item.issuedQty > 0).length;
    const partiallyIssuedItemsCount = items.filter((item) => item.issuedQty > 0 && item.outstandingQty > 0).length;
    const pendingIssueItemsCount = items.filter((item) => item.outstandingQty > 0).length;
    const approvalBaseQty = totalRequestedQty > 0 ? totalRequestedQty : 0;
    const approvalProgressPercent = approvalBaseQty > 0
      ? Math.round(Math.min(totalApprovedQty / approvalBaseQty, 1) * 100)
      : 0;
    const issueBaseQty = isPreApprovalStatus(status)
      ? totalRequestedQty
      : Math.max(totalApprovedQty, totalRequestedQty, 0);
    const issueProgressPercent = issueBaseQty > 0
      ? Math.round(Math.min(totalIssuedQty / issueBaseQty, 1) * 100)
      : 0;
    const progressPercent = status === "completed"
      ? 100
      : status === "issued"
        ? Math.max(STATUS_PROGRESS.issued, issueProgressPercent)
        : status === "partially_issued"
          ? Math.max(STATUS_PROGRESS.partially_issued, issueProgressPercent)
          : status === "approved"
            ? Math.max(STATUS_PROGRESS.approved, approvalProgressPercent)
            : STATUS_PROGRESS[status] || 0;

    return {
      ...record,
      id: cleanId(readFirst(record?.id)),
      code: readFirst(record?.issueNo, record?.issue_no, record?.code, `Issue ${record?.id || ""}`.trim()),
      issueNo: readFirst(record?.issueNo, record?.issue_no, record?.code, ""),
      companyId: cleanId(readFirst(record?.companyId, record?.company_id, company?.id)),
      companyName: normalizeName(
        typeof company === "string" ? company : readFirst(record?.companyName, record?.company_name, company?.nameEn, company?.name_en, company?.name),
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
      requestId: cleanId(readFirst(record?.requestId, record?.request_id)),
      workOrderId: cleanId(readFirst(record?.workOrderId, record?.work_order_id)),
      issueDate: normalizeDate(readFirst(record?.issueDate, record?.issue_date)),
      requiredDate: normalizeDate(readFirst(record?.requiredDate, record?.required_date)),
      issueType: readFirst(record?.issueType, record?.issue_type, "department_issue"),
      issueTypeId: cleanId(readFirst(record?.issueTypeId, record?.issue_type_id)),
      // Sector issues always restock as 'used' (sector-custodied/in_custody).
      // The create/update UI no longer offers a 'good' restock option.
      destinationCondition: readFirst(
        record?.destinationCondition,
        record?.destination_condition,
        null,
      ),
      vehicleId: cleanId(readFirst(record?.vehicleId, record?.vehicle_id, vehicle?.id)),
      vehicleNumberPlate: readFirst(
        record?.vehicleNumberPlate,
        record?.vehicleName,
        record?.vehiclePlateNo,
        record?.tVehicleNo,
        vehicle?.numberPlate,
        vehicle?.tVehicleNo,
        vehicle?.vehicleNo,
        "",
      ),
      purpose: readFirst(record?.purpose, ""),
      remarks: readFirst(record?.remarks, ""),
      requestedById: cleanId(readFirst(
        record?.requestedById,
        record?.requested_by,
        requester?.id,
        typeof record?.requestedBy === "number" ? record?.requestedBy : null,
      )),
      requestedByName: normalizeName(requester, normalizeName(readFirst(record?.requestedByName, record?.requested_by_name), "-")),
      approvedByName: normalizeName(approver, normalizeName(readFirst(record?.approvedByName, record?.approved_by_name), "-")),
      issuedByName: normalizeName(issuer, normalizeName(readFirst(record?.issuedByName, record?.issued_by_name), "-")),
      createdByName: normalizeName(creator, normalizeName(readFirst(record?.createdByName, record?.created_by_name), "-")),
      totalItems,
      totalRequestedQty,
      totalApprovedQty,
      totalIssuedQty,
      totalReturnedQty,
      totalOutstandingQty,
      totalValue,
      fullyIssuedItemsCount,
      partiallyIssuedItemsCount,
      pendingIssueItemsCount,
      approvalProgressPercent,
      issueProgressPercent,
      progressPercent,
      status,
      statusLabel: String(status).replace(/_/g, " "),
      createdAt: normalizeDateTime(readFirst(record?.created_at, record?.createdAt)),
      updatedAt: normalizeDateTime(readFirst(record?.updated_at, record?.updatedAt)),
      approvedAt: normalizeDateTime(readFirst(record?.approvedAt, record?.approved_at)),
      issuedAt: normalizeDateTime(readFirst(record?.issuedAt, record?.issued_at)),
      items,
      canEdit: ["draft", "pending_approval"].includes(status),
      canSubmit: status === "draft",
      canApprove: status === "pending_approval",
      canReject: status === "pending_approval",
      canIssue: ["approved", "partially_issued"].includes(status),
      canComplete: ["issued", "partially_issued"].includes(status),
      canCancel: !["completed", "cancelled"].includes(status),
    };
  }

  normalizeRecords(records = []) {
    return this.normalizeList(records).map((entry) => this.normalizeRecord(entry));
  }

  async getAll(params = {}) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-issues${this.buildQuery(params)}`);
    const payload = response?.data;

    return {
      items: this.normalizeRecords(payload?.data || payload),
      meta: this.normalizePaginationMeta(payload?.meta, payload),
    };
  }

  async getOne(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-issues/${id}`);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async create(values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/material-issues`, values);
    return this.normalizeRecord(this.unwrapData(response));
  }

  async update(id, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/material-issues/${id}`, values);
    return this.normalizeRecord(this.unwrapData(response) || { id, ...values });
  }

  async delete(id) {
    return this.axios.delete(`${this.baseURL}/api/v2/material-issues/${id}`);
  }

  async addItem(issueId, values = {}) {
    const response = await this.axios.post(`${this.baseURL}/api/v2/material-issues/${issueId}/items`, values);
    return this.normalizeItem(this.unwrapData(response));
  }

  // Mode B — "auto / FIFO by total product stock". Sends just productId +
  // requestedQty (+ uom); the backend splits it across whichever batches
  // are needed, oldest first, and returns one MaterialIssueItem per batch
  // actually consumed. Requires MaterialIssueService::addItemAutoFifo()
  // to be wired up behind this route on the backend.
  async addItemAutoFifo(issueId, values = {}) {
    const response = await this.axios.post(
      `${this.baseURL}/api/v2/material-issues/${issueId}/items/auto-fifo`,
      values,
    );
    const data = this.unwrapData(response);
    const list = Array.isArray(data) ? data : data?.items || [];
    return list.map((item) => this.normalizeItem(item));
  }

  async updateItem(issueId, itemId, values = {}) {
    const response = await this.axios.put(`${this.baseURL}/api/v2/material-issues/${issueId}/items/${itemId}`, values);
    return this.normalizeItem(this.unwrapData(response) || { id: itemId, ...values });
  }

  async removeItem(issueId, itemId) {
    return this.axios.delete(`${this.baseURL}/api/v2/material-issues/${issueId}/items/${itemId}`);
  }

  async syncItems(issueId, nextItems = [], currentItems = []) {
    if (!issueId || issueId === "null") {
      throw new Error("Invalid issue id provided for item sync.");
    }

    const currentIds = new Set(currentItems.map((item) => item.id).filter(Boolean));
    const nextIds = new Set(nextItems.map((item) => item.id).filter(Boolean));
    // Duplicate-serial resolutions collected from every addItem /
    // updateItem response so the caller can toast them once (SN-1 -> SN-1_v2).
    const serialResolutions = [];

  for (const item of nextItems) {
  // Auto-FIFO lines aren't tied to one batch, so they can't be updated
  // like a normal single-item line — each save call resolves against
  // whatever batches are available *right now* and creates however many
  // real (single-batch) items are needed to cover the quantity. They're
  // create-only: once saved, the resulting real items load back as normal
  // manual/batch-specific lines on the next edit.
  if (item.sourceMode === "auto_fifo" && !item.id) {
    await this.addItemAutoFifo(issueId, {
      productId: Number(item.productId),
      requestedQty: Number(item.requestedQty),
      // Source stock is always good — `used` stock is custody-backed and
      // can never be picked for issue.
      stockCondition: STOCK_CONDITIONS.GOOD,
      // Serial-tracked products: Auto, or the typed serials (the backend
      // hands them out across the batches, oldest batch first).
      serialAuto: Boolean(item.serialAuto),
      serialNo: item.serialAuto ? null : item.serialNo || null,
      ...buildUomPayload(item),
    });
    continue;
  }

 const payload = {
  productId: Number(item.productId),
  requestedQty: Number(item.requestedQty),
  stockId: item.stockId != null && item.stockId !== "" ? Number(item.stockId) : null,
  batchNo: item.batchNo || null,
  lotNo: item.lotNo || null,
  serialNo: item.serialNo || null,
  serialAuto: Boolean(item.serialAuto),
  requestItemId:
    item.sourceRequestItemId != null
      ? Number(String(item.sourceRequestItemId).split("-")[1])
      : null,
  // Source stock is always good — `used` stock is custody-backed and
  // can never be picked for issue.
  stockCondition: STOCK_CONDITIONS.GOOD,
  ...buildUomPayload(item),
};

  if (item.id) {
    const updated = await this.updateItem(issueId, item.id, payload);
    this.collectSerialResolutions(updated, serialResolutions);
  } else {
    const added = await this.addItem(issueId, payload);
    this.collectSerialResolutions(added, serialResolutions);
  }
}

    for (const item of currentItems) {
      if (item.id && currentIds.has(item.id) && !nextIds.has(item.id)) {
        await this.removeItem(issueId, item.id);
      }
    }

    return serialResolutions;
  }

  // Duplicate-serial resolutions ({ submitted, assigned }) that ride on
  // addItem/updateItem responses; collected across the whole sync so the
  // form can toast them once.
  collectSerialResolutions(record, into = []) {
    const resolutions = record?.resolutions;
    if (Array.isArray(resolutions)) {
      into.push(...resolutions);
    }
    return into;
  }

  async submit(id) {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/submit`);
  }

  async approve(id, approvedQtys = {}) {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/approve`, { approvedQtys });
  }

  async reject(id, reason) {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/reject`, { reason });
  }

  async issue(id, issuedItems = []) {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/issue`, {
      issuedItems: issuedItems.map((item) => ({
        id: Number(item.id),
        qty: Number(item.qty ?? item.issuedQty ?? item.approvedQty ?? item.requestedQty ?? 0),
      })),
    });
  }

  async approveAndIssue(id) {
  return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/approve-and-issue`);
}

  async complete(id) {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/complete`);
  }

  async cancel(id) {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/cancel`);
  }

  async reverse(id, reason = "") {
    return this.axios.post(`${this.baseURL}/api/v2/material-issues/${id}/reverse`, { reason });
  }

  async getPrintUrl(id) {
    const response = await this.axios.get(`${this.baseURL}/api/v2/material-issues/${id}/print`);
    return this.unwrapData(response)?.print_url || response?.data?.print_url || "";
  }
}

export default MaterialIssueService;