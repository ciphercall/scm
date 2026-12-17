import ServiceBase from "./ServiceBase";
import { buildUomPayload, withNormalizedUom } from "@/utils/uomUtils";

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

class PurchaseRequisitionService extends ServiceBase {
  normalizeItemPreview(item = {}) {
    return {
      ...item,
      productId: item?.productId || item?.productCode || "",
      productName: item?.productName || item?.label || "",
    };
  }

  normalizeItem(item = {}) {
const requestedQty = toNumber(item.requestedQty ?? item.quantity, 0);
    const estimatedUnitPrice = toNumber(item.estimatedUnitPrice ?? item.estimatedPrice ?? item.unitPrice, 0);
    const estimatedAmount = toNumber(item.estimatedAmount ?? item.amount, requestedQty * estimatedUnitPrice);

    return withNormalizedUom({
      ...item,
      departmentId: toNullableId(item.departmentId ?? item?.department?.id),
      preferredVendorId: toNullableId(item.preferredVendorId ?? item?.preferredVendor?.id),
      requestedQty,
      estimatedUnitPrice,
      estimatedAmount,
      quotedQty: item.quotedQty == null || item.quotedQty === "" ? null : toNumber(item.quotedQty, 0),
      remainingQuoteQty:
        item.remainingQuoteQty == null || item.remainingQuoteQty === ""
          ? null
          : toNumber(item.remainingQuoteQty, 0),
      isQuoteComplete: Boolean(item.isQuoteComplete),
       availableSectorStocks: Array.isArray(item?.availableSectorStocks)
      ? item.availableSectorStocks.map((stock) => ({
          ...stock,
          sectorId: toNullableId(stock?.sectorId),
          sectorName: stock?.sectorName || "Unknown Sector",
          availableQty: toNumber(stock?.availableQty, 0),
          unit: stock?.unit || item?.unit || "",
        }))
      : [],
    });
  }

  normalizeApproval(approval = {}) {
    return {
      ...approval,
      assignedTo: approval?.assignedTo || null,
      actedBy: approval?.actedBy || approval?.actedByUserId || null,
    };
  }

  normalizeRequest(record = {}) {
    return {
      ...record,
      grandTotal: toNumber(record.grandTotal ?? record.totalAmount, 0),
      itemsCount: toNumber(record.itemsCount ?? record.items_count ?? record.items?.length, 0),
      itemPreview: this.normalizeList(record.itemPreview).map((item) => this.normalizeItemPreview(item)),
      itemPreviewOverflow: toNumber(record.itemPreviewOverflow, 0),
      prDate: record?.prDate ? String(record.prDate).slice(0, 10) : "",
      requiredDate: record?.requiredDate ? String(record.requiredDate).slice(0, 10) : "",
      createdAt: record?.createdAt || record?.created_at || "",
      updatedAt: record?.updatedAt || record?.updated_at || "",
      items: this.normalizeList(record.items).map((item) => this.normalizeItem(item)),
      approvals: this.normalizeList(record.approvals).map((approval) => this.normalizeApproval(approval)),
    };
  }

  normalizeRequests(records = []) {
    return this.normalizeList(records).map((record) => this.normalizeRequest(record));
  }
  

  normalizeSummary(summary = {}) {
    const totalMatchingRows = toNumber(summary.totalMatchingRows, 0);
    const totalEstimatedAmount = toNumber(summary.totalEstimatedAmount, 0);
    const urgentCount = toNumber(summary.urgentCount, 0);
    const overdueCount = toNumber(summary.overdueCount, 0);

    return {
      totalMatchingRows,
      totalEstimatedAmount,
      urgentCount,
      overdueCount,
      statusCounts: summary?.statusCounts || {},
      priorityCounts: summary?.priorityCounts || {},
      recentRequests: this.normalizeRequests(summary?.recentRequests || []),
      categoryOverview: summary?.categoryOverview || {
        totals: { draft: 0, approved: 0 },
        categories: [],
      },
    };
  }

  normalizeDemandRow(row = {}) {
    return {
      ...row,
      prId: toNullableId(row.prId),
      productId: toNullableId(row.productId),
      companyId: toNullableId(row.companyId),
      sectorId: toNullableId(row.sectorId),
      requestedQty: toNumber(row.requestedQty, 0),
      estimatedAmount: toNumber(row.estimatedAmount, 0),
      createdAt: row?.createdAt || row?.created_at || "",
      prCreatedAt: row?.prCreatedAt || row?.pr_created_at || "",
      prDate: row?.prDate ? String(row.prDate).slice(0, 10) : "",
    };
  }

  normalizeDemandRows(rows = []) {
    return this.normalizeList(rows).map((row) => this.normalizeDemandRow(row));
  }

  normalizeWorkspaceFilters(filters = {}) {
    return {
      companies: this.normalizeList(filters?.companies),
      sectors: this.normalizeList(filters?.sectors),
      departments: this.normalizeList(filters?.departments),
      projects: this.normalizeList(filters?.projects),
      units: this.normalizeList(filters?.units),
      categories: this.normalizeList(filters?.categories),
      subCategories: this.normalizeList(filters?.subCategories),
      products: this.normalizeList(filters?.products),
    };
  }

  normalizeWorkspaceProduct(product = {}) {
    return {
      ...product,
      id: toNullableId(product?.id),
      categoryId: toNullableId(product?.categoryId ?? product?.category?.id),
      subCategoryId: toNullableId(product?.subCategoryId ?? product?.subCategory?.id),
      productId: product?.productId || "",
      productName: product?.productName || product?.name || "",
      basePrice: toNumber(product?.basePrice, 0),
      averagePurchasePrice: toNumber(product?.averagePurchasePrice, 0),
      lastPurchasePrice: toNumber(product?.lastPurchasePrice, 0),
      reorderLevel: toNumber(product?.reorderLevel, 0),
    };
  }

  normalizeWorkspaceProducts(products = []) {
    return this.normalizeList(products).map((product) => this.normalizeWorkspaceProduct(product));
  }

  normalizeItemWorkspaceStock(row = {}) {
    return {
      ...row,
      id: toNullableId(row?.id),
      productId: toNullableId(row?.productId),
      sectorId: toNullableId(row?.sectorId),
      qty: toNumber(row?.qty, 0),
      quantity: toNumber(row?.qty, 0),
      availableQty: toNumber(row?.availableQty, 0),
      reservedQty: toNumber(row?.reservedQty, 0),
      unitCost: toNumber(row?.unitCost, 0),
      totalValue: toNumber(row?.totalValue, 0),
    };
  }

  normalizeItemWorkspaceStocks(rows = []) {
    return this.normalizeList(rows).map((row) => this.normalizeItemWorkspaceStock(row));
  }

  normalizeItemWorkspaceAlert(row = {}) {
    return {
      ...row,
      id: toNullableId(row?.id),
      productId: toNullableId(row?.productId),
      sectorId: toNullableId(row?.sectorId),
      currentQty: toNumber(row?.currentQty, 0),
      thresholdQty: toNumber(row?.thresholdQty, 0),
      reorderQty: toNumber(row?.reorderQty, 0),
    };
  }

  normalizeItemWorkspaceAlerts(rows = []) {
    return this.normalizeList(rows).map((row) => this.normalizeItemWorkspaceAlert(row));
  }

  normalizeRequestBriefWorkspace(workspace = {}) {
    return {
      filters: this.normalizeWorkspaceFilters(workspace?.filters),
    };
  }

  normalizeItemWorkspace(workspace = {}) {
    return {
      products: this.normalizeWorkspaceProducts(workspace?.products),
      productStocks: this.normalizeItemWorkspaceStocks(workspace?.productStocks),
      lowStockProducts: this.normalizeItemWorkspaceAlerts(workspace?.lowStockProducts),
      recentDemand: {
        items: this.normalizeDemandRows(workspace?.recentDemand?.items || []),
        meta: this.normalizePaginationMeta(workspace?.recentDemand?.meta || {}),
      },
    };
  }

  normalizeWorkspace(workspace = {}) {
    return {
      requestBrief: this.normalizeRequestBriefWorkspace(workspace?.requestBrief || {}),
      filters: this.normalizeWorkspaceFilters(workspace?.filters),
      summary: this.normalizeSummary(workspace?.summary || {}),
    };
  }

  // buildPayload(values = {}) {
  //   const normalizedItems = (values.items || [])
  //     .filter((item) => item?.productId && item?.requestedQty)
  //     .map((item) => ({
  //       productId: toNullableId(item.productId),
  //       preferredVendorId: toNullableId(item.preferredVendorId),
  //       departmentId: toNullableId(item.departmentId),
  //       requestedQty: toNumber(item.requestedQty, 0),
  //       unit: item.unit || null,
  //       estimatedUnitPrice: toNumber(item.estimatedUnitPrice, 0),
  //       remarks: item.remarks || null,
  //       specifications: item.specifications || null,
  //       status: item.status || "pending",
  //     }));

  //   const fallbackDepartmentId =
  //     toNullableId(values.departmentId) ?? toNullableId(normalizedItems[0]?.departmentId);

  //   return {
  //     prNo: values.prNo || undefined,
  //     prType: values.prType || "standard",
  //     priority: values.priority,
  //     prDate: values.prDate,
  //     requiredDate: values.requiredDate,
  //     title: values.title || "",
  //     reason: values.reason || "",
  //     justification: values.justification || "",
  //     companyId: toNullableId(values.companyId),
  //     sectorId: toNullableId(values.sectorId),
  //     departmentId: fallbackDepartmentId,
  //     projectId: toNullableId(values.projectId),
  //     items: normalizedItems,
  //   };
  // }
  
    buildItemPayload(item = {}) {
    const quantity = toNumber(item.quantity, 0);
       const estimatedPrice = toNumber(
    item.estimatedPrice ??
    item.estimatedUnitPrice ??
    item.unitPrice,
    0
  );

   const amount = quantity * estimatedPrice;
  const taxRate = toNumber(item.taxRate, 0);
  const taxAmount = (amount * taxRate) / 100;

    return {
      productId: toNullableId(item.productId),
      preferredVendorId: toNullableId(item.preferredVendorId),
      quantity,
      orderedQty: toNumber(item.orderedQty, 0),
      ...buildUomPayload(item),
    estimatedPrice,
    amount,
    taxRate,
    taxAmount,
    totalAmount: amount + taxAmount,

     
      specifications: item.specifications || null,
      remarks: item.remarks || null,
      status: item.status || "pending",
      requestItemId: toNullableId(item.requestItemId),
    };
  }


  buildPayload(values = {}) {
    return {
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      departmentId: toNullableId(values.departmentId),
      projectId: toNullableId(values.projectId),
      prType: values.prType,
      priority: values.priority,
      prDate: values.prDate,
      requiredDate: values.requiredDate,
      validUntil: values.validUntil || null,
      title: values.title || "",
      justification: values.justification || "",
      termsConditions: values.termsConditions || "",
      note: values.note || "",
      items: (values.items || [])
        .filter((item) => item?.productId && item?.quantity)
        .map((item) => this.buildItemPayload(item)),
    };
  }
  async getAll(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions${this.buildQuery(params)}`;
    const response = await this.axios.get(url);

    return {
      items: this.normalizeRequests(response?.data?.data),
      meta: this.normalizePaginationMeta(response?.data?.meta || {}),
      summary: this.normalizeSummary(response?.data?.summary || {}),
    };
  }

  async getWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/workspace${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeWorkspace(this.unwrapData(response) || {});
  }

  async getRequestBriefWorkspace(params = {}) {
    const workspace = await this.getWorkspace(params);
    return workspace?.requestBrief || this.normalizeRequestBriefWorkspace({});
  }

  async getItemWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/item-workspace${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeItemWorkspace(this.unwrapData(response) || {});
  }

  async getOne(id, params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeRequest(this.unwrapData(response));
  }

  async getSummary(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/summary${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeSummary(this.unwrapData(response) || {});
  }

  async getRecentDemand(params = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/recent-demand${this.buildQuery(params)}`;
    const response = await this.axios.get(url);

    return {
      items: this.normalizeDemandRows(response?.data?.data),
      meta: this.normalizePaginationMeta(response?.data?.meta || {}),
    };
  }

  async create(values) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions`;
    const response = await this.axios.post(url, this.buildPayload(values));
    return this.normalizeRequest(this.unwrapData(response));
  }

  async update(id, values) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}`;
    const response = await this.axios.put(url, this.buildPayload(values));
    return this.normalizeRequest(this.unwrapData(response));
  }

  async delete(id) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}`;
    const response = await this.axios.delete(url);
    return this.unwrapData(response) || response?.data || null;
  }

  async submit(id) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}/submit`;
    const response = await this.axios.post(url);
    return this.unwrapData(response) || response?.data || null;
  }

  async approve(id, payload = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}/approve`;
    const response = await this.axios.post(url, payload);
    return this.unwrapData(response) || response?.data || null;
  }

  async reject(id, payload) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}/reject`;
    const response = await this.axios.post(url, payload);
    return this.unwrapData(response) || response?.data || null;
  }

  async cancel(id) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}/cancel`;
    const response = await this.axios.post(url);
    return this.unwrapData(response) || response?.data || null;
  }

  async getApprovalHistory(id) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}/approval-history`;
    const response = await this.axios.get(url);
    return this.normalizeList(this.unwrapData(response)).map((approval) => this.normalizeApproval(approval));
  }

  async updatePriority(id, data) {
    try {
      const url = `${this.baseURL}/api/v2/purchase-requisitions/${id}/priority`;
      const res = await this.axios.post(url, data);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

  // PR-SPECIFIC METHODS (Kept for business logic)
  async getConvertibleRequests() {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/convertible-requests`;
    const response = await this.axios.get(url);
    return this.normalizeList(response?.data?.data || response?.data);
  }

  normalizePlannerDirectProduct(row = {}) {
    const category = row?.category;
    const subCategory = row?.subCategory;
    const childCategory = row?.childCategory;
    const unit = row?.unit;

    const dbId = toNullableId(row?.id ?? row?.productId);

    return {
      ...row,
      id: dbId,
      productId: dbId,
      productName: row?.productName || row?.name || "",
      productCode: row?.productCode || row?.sku || "",
      categoryId: toNullableId(row?.categoryId ?? category?.id),
      subCategoryId: toNullableId(row?.subCategoryId ?? subCategory?.id),
      childCategoryId: toNullableId(row?.childCategoryId ?? childCategory?.id),
      category:
        typeof category === "object" && category !== null
          ? category.name || ""
          : category || row?.categoryName || "",
      subCategory:
        typeof subCategory === "object" && subCategory !== null
          ? subCategory.subCategoryName || subCategory.name || ""
          : subCategory || row?.subCategoryName || "",
      childCategory:
        typeof childCategory === "object" && childCategory !== null
          ? childCategory.childCategoryName || childCategory.name || ""
          : childCategory || row?.childCategoryName || "",
      unit:
        typeof unit === "object" && unit !== null
          ? unit.name || unit.uom || ""
          : unit || row?.unitName || "",
      sectorStockQty: toNumber(row?.sectorStockQty ?? row?.availableQty, 0),
      minQuantity: toNumber(row?.minQuantity, 0),
      reorderLevel: toNumber(row?.reorderLevel, 0),
      estimatedUnitPrice: toNumber(row?.estimatedUnitPrice, 0),
      isLowStock: Boolean(row?.isLowStock),
      isOutOfStock: Boolean(row?.isOutOfStock),
    };
  }

  normalizePlannerDirectProducts(rows = []) {
    return this.normalizeList(rows).map((row) =>
      this.normalizePlannerDirectProduct(row),
    );
  }

  async getPlannerDirectProducts(params = {}) {
    const query = { ...params };
    if (query.showLowStock) query.showLowStock = 1;
    else delete query.showLowStock;
    if (query.showOutOfStock) query.showOutOfStock = 1;
    else delete query.showOutOfStock;

    const url = `${this.baseURL}/api/v2/purchase-requisitions/planner-direct-products${this.buildQuery(query)}`;
    const response = await this.axios.get(url);
    const payload = this.unwrapData(response) || response?.data?.data || response?.data;
    const rows = Array.isArray(payload?.products)
      ? payload.products
      : Array.isArray(payload?.data)
        ? payload.data
        : Array.isArray(payload)
          ? payload
          : payload?.items || [];

    return {
      items: this.normalizePlannerDirectProducts(rows),
      meta: this.normalizePaginationMeta(payload?.meta || {}),
    };
  }

  async getPlanningSnapshot({ referenceMainSectorId, includeInactive } = {}) {
    const params = {};
    if (referenceMainSectorId != null && referenceMainSectorId !== "") {
      params.referenceMainSectorId = referenceMainSectorId;
    }
    if (includeInactive) {
      params.includeInactive = 1;
    }
    const queryParams = Object.keys(params).length ? params : undefined;
    const url = `${this.baseURL}/api/v2/purchase-requisitions/planner-snapshot${this.buildQuery(queryParams)}`;
    const response = await this.axios.get(url);
    return response?.data?.data || response?.data;
  }

  async processPlanning(values = {}) {
    const url = `${this.baseURL}/api/v2/purchase-requisitions/planner/process`;
    const response = await this.axios.post(url, values);
    return response?.data?.data || response?.data;
  }

  getErrorMessage(error, fallback = "Request failed") {
    const validationErrors = error?.response?.data?.errors;
    if (validationErrors && typeof validationErrors === "object") {
      const first = Object.values(validationErrors).flat()[0];
      if (first) {
        return String(first);
      }
    }

    return super.getErrorMessage(error, fallback);
  }
}

export default PurchaseRequisitionService;