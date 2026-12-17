import ServiceBase from "./ServiceBase";
import { buildUomPayload, normalizeUomFromApi, withNormalizedUom } from "@/utils/uomUtils";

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

class ProductRequestService extends ServiceBase {
  normalizeItemPreview(item = {}) {
    return {
      ...item,
      productId: item?.productId || item?.productCode || "",
      productName: item?.productName || item?.label || "",
    };
  }

  normalizeItem(item = {}) {
    const requestedQty = toNumber(item.requestedQty, 0);
    const estimatedUnitPrice = toNumber(item.estimatedUnitPrice ?? item.unitPrice, 0);
    const estimatedAmount = toNumber(item.estimatedAmount, requestedQty * estimatedUnitPrice);

    return withNormalizedUom({
      ...item,
      departmentId: toNullableId(item.departmentId ?? item?.department?.id),
      requestedQty,
      estimatedUnitPrice,
      estimatedAmount,
      image: item.image || null,
      imageUrl: item.imageUrl || null,
      multiImage: Array.isArray(item.multiImage) ? item.multiImage : [],
      multiImageUrls: Array.isArray(item.multiImageUrls) ? item.multiImageUrls : [],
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
       vehicleId: toNullableId(record.vehicleId),
      totalAmount: toNumber(record.totalAmount, 0),
      itemsCount: toNumber(record.itemsCount ?? record.items_count ?? record.items?.length, 0),
      itemPreview: this.normalizeList(record.itemPreview).map((item) => this.normalizeItemPreview(item)),
      itemPreviewOverflow: toNumber(record.itemPreviewOverflow, 0),
      budgetLimit:
        record?.budgetLimit === null || typeof record?.budgetLimit === "undefined"
          ? null
          : toNumber(record.budgetLimit, 0),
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
    };
  }

  normalizeDemandRow(row = {}) {
    return {
      ...row,
      requestId: toNullableId(row.requestId),
      productId: toNullableId(row.productId),
      companyId: toNullableId(row.companyId),
      sectorId: toNullableId(row.sectorId),
      requestedQty: toNumber(row.requestedQty, 0),
      estimatedAmount: toNumber(row.estimatedAmount, 0),
      createdAt: row?.createdAt || row?.created_at || "",
      requestCreatedAt: row?.requestCreatedAt || row?.request_created_at || "",
      requiredDate: row?.requiredDate ? String(row.requiredDate).slice(0, 10) : "",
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

  buildPayload(values = {}, { includeRequestNo = true } = {}) {
    const normalizedItems = (values.items || [])
      .filter((item) => item?.productId && item?.requestedQty)
      .map((item) => ({
        productId: toNullableId(item.productId),
        departmentId: toNullableId(item.departmentId),
        requestedQty: toNumber(item.requestedQty, 0),
        ...buildUomPayload(item),
        estimatedUnitPrice: toNumber(item.estimatedUnitPrice, 0),
        remarks: item.remarks || null,
        withSample: Boolean(item.withSample),
        // image: item.image || null,
        image: item.image || null,
        multiImage: Array.isArray(item.multiImage) ? item.multiImage : [],
        specifications: item.specifications || null,
        status: item.status || "pending",
      }));

    const fallbackDepartmentId =
      toNullableId(values.departmentId) ?? toNullableId(normalizedItems[0]?.departmentId);

    return {
      requestNo: includeRequestNo ? values.requestNo || undefined : undefined,
      requestType: values.requestType,
      vehicleId: toNullableId(values.vehicleId),
      priority: values.priority,
      requiredDate: values.requiredDate,
      reason: values.reason || "",
      justification: values.justification || "",
      companyId: toNullableId(values.companyId),
      sectorId: toNullableId(values.sectorId),
      toSectorId: toNullableId(values.toSectorId),
      departmentId: fallbackDepartmentId,
      projectId: toNullableId(values.projectId),
      items: normalizedItems,
    };
  }

  async getSelector(params = {}) {
  const response = await this.getAll({
    ...params,
    page: 1,
    limit: params.limit || 1000,
  });

  return response.items || [];
}

  // async getAll(params = {}) {
  //   const url = `${this.baseURL}/api/v2/product-requests${this.buildQuery(params)}`;
  //   const response = await this.axios.get(url);

  //   return {
  //     items: this.normalizeRequests(response?.data?.data),
  //     meta: this.normalizePaginationMeta(response?.data?.meta || {}),
  //     summary: this.normalizeSummary(response?.data?.summary || {}),
  //   };
  // }

  // ProductRequestService.js
async getAll(params = {}) {
  // Append sectorGroup or sectorType if present in params
  const url = `${this.baseURL}/api/v2/product-requests${this.buildQuery(params)}`;
  const response = await this.axios.get(url);

  return {
    items: this.normalizeRequests(response?.data?.data),
    meta: this.normalizePaginationMeta(response?.data?.meta || {}),
    summary: this.normalizeSummary(response?.data?.summary || {}),
  };
}

  async getWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/product-requests/workspace${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeWorkspace(this.unwrapData(response) || {});
  }

  async getRequestBriefWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/product-requests/context/request-brief${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    const data = this.unwrapData(response) || {};

    return this.normalizeRequestBriefWorkspace({
      filters: data.filters || data,
    });
  }

  async getItemWorkspace(params = {}) {
    const url = `${this.baseURL}/api/v2/product-requests/context/item-workspace${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeItemWorkspace(this.unwrapData(response) || {});
  }

  async getOne(id) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}`;
    const response = await this.axios.get(url);
    return this.normalizeRequest(this.unwrapData(response));
  }

  async getSummary(params = {}) {
    const url = `${this.baseURL}/api/v2/product-requests/summary${this.buildQuery(params)}`;
    const response = await this.axios.get(url);
    return this.normalizeSummary(this.unwrapData(response) || {});
  }

  async getRecentDemand(params = {}) {
    const url = `${this.baseURL}/api/v2/product-requests/context/recent-demand${this.buildQuery(params)}`;
    const response = await this.axios.get(url);

    return {
      items: this.normalizeDemandRows(response?.data?.data),
      meta: this.normalizePaginationMeta(response?.data?.meta || {}),
    };
  }

  // async uploadItemImage(file) {
  //   const formData = new FormData();
  //   formData.append("image", file);

  //   const url = `${this.baseURL}/api/v2/product-requests/upload-item-image`;
  //   const response = await this.axios.post(url, formData, this.multipartConfig);
  //   const data = this.unwrapData(response) || response?.data?.data || {};

  //   return {
  //     path: data.path || null,
  //     imageUrl: data.imageUrl || null,
  //   };
  // }

async uploadItemImage(files) {
  const formData = new FormData();

  files.forEach((file) => {
    formData.append("multiImage[]", file);  
  });

  const url = `${this.baseURL}/api/v2/product-requests/upload-item-image`;

  const response = await this.axios.post(
    url,
    formData,
    this.multipartConfig,
  );

  const data = this.unwrapData(response) || response?.data?.data || {};

  return {
    paths: data.paths || [],
    imageUrls: data.imageUrls || [],
  };
}

// async uploadItemImage(files) {
//   const formData = new FormData();

//   files.forEach((file) => {
//     formData.append("multiImage[]", file);
//   });

//   const url = `${this.baseURL}/api/v2/product-requests/upload-item-image`;

//   const response = await this.axios.post(url, formData, this.multipartConfig);

//   const data = this.unwrapData(response);

//   return {
//     paths: data?.paths || [],
//     imageUrls: data?.imageUrls || [],
//   };
// }
  async create(values) {
    const url = `${this.baseURL}/api/v2/product-requests`;
    const response = await this.axios.post(
      url,
      this.buildPayload(values, { includeRequestNo: false }),
    );
    return this.normalizeRequest(this.unwrapData(response));
  }

  async update(id, values) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}`;
    const response = await this.axios.put(url, this.buildPayload(values));
    return this.normalizeRequest(this.unwrapData(response));
  }

  async delete(id) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}`;
    const response = await this.axios.delete(url);
    return this.unwrapData(response) || response?.data || null;
  }

  async submit(id) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}/submit`;
    const response = await this.axios.post(url);
    return this.unwrapData(response) || response?.data || null;
  }

async sectorApprove(id, payload = {}) {
  const url = `${this.baseURL}/api/v2/product-requests/${id}/sector-approve`;
  const response = await this.axios.post(url, payload);
  return this.unwrapData(response) || response?.data || null;
}

   async approve(id, payload = {}) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}/approve`;
    const response = await this.axios.post(url, payload);
    return this.unwrapData(response) || response?.data || null;
  }
  async transfer(id) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}/transfer`;
    const response = await this.axios.post(url);
    return this.unwrapData(response) || response?.data || null;
  }

  async reject(id, payload) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}/reject`;
    const response = await this.axios.post(url, payload);
    return this.unwrapData(response) || response?.data || null;
  }
  

  async cancel(id) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}/cancel`;
    const response = await this.axios.post(url);
    return this.unwrapData(response) || response?.data || null;
  }

  async updateItemStatus(requestId, itemId, status) {
    const url = `${this.baseURL}/api/v2/product-requests/${requestId}/items/${itemId}/status`;
    const response = await this.axios.post(url, { status });
    return this.normalizeItem(this.unwrapData(response) || response?.data || {});
  }



  async getApprovalHistory(id) {
    const url = `${this.baseURL}/api/v2/product-requests/${id}/approval-history`;
    const response = await this.axios.get(url);
    return this.normalizeList(this.unwrapData(response)).map((approval) => this.normalizeApproval(approval));
  }

  async updatePriority(id, data) {
    try {
      const url = `${this.baseURL}/api/v2/product-requests/${id}/priority`;
      const res = await this.axios.post(url, data);
      return res?.data;
    } catch (err) {
      throw err;
    }
  }

async getVehicleList() {
  const url = `${this.transportURL}/api/get-vehicle-active-list`;
  const response = await this.transportAxios.get(url);
  const rawList = response?.data?.data ?? response?.data ?? response ?? [];
  return this.normalizeList(rawList);
}

async getVehicleHistory(vehicleId) {
  const url = `${this.transportURL}/api/get-vehicle-m-history/${vehicleId}`;
  const response = await this.transportAxios.get(url);
  return this.normalizeList(response?.data?.data?.maintenanceInfo);
}
}

export default ProductRequestService;