import ServiceBase from "./ServiceBase";
import ApprovalService from "./ApprovalService";
import CompanyService from "./CompanyService";
import DepartmentService from "./DepartmentService";
import ProductService from "./ProductService";
import ProductRequestService from "./ProductRequestService";
import PurchaseOrderService from "./PurchaseOrderService";
import PurchaseRequisitionService from "./PurchaseRequisitionService";
import ProjectService from "./ProjectService";
import QuotationService from "./QuotationService";
import RfqService from "./RfqService";
import SectorService from "./SectorService";
import VendorService from "./VendorService";
import WorkflowService from "./WorkflowService";
import UnitService from "./UnitService";
import { formatProductOptionLabel } from "@/utils/scmProduct";
import {
  clearFoundationPackMemory,
  getFoundationPackMemory,
  setFoundationPackMemory,
} from "./foundationPackCache";

class ScmFoundationService extends ServiceBase {
  constructor() {
    super();
    this.companyService = new CompanyService();
    this.sectorService = new SectorService();
    this.departmentService = new DepartmentService();
    this.projectService = new ProjectService();
    this.vendorService = new VendorService();
    this.productService = new ProductService();
    this.productRequestService = new ProductRequestService();
    this.purchaseRequisitionService = new PurchaseRequisitionService();
    this.rfqService = new RfqService();
    this.quotationService = new QuotationService();
    this.purchaseOrderService = new PurchaseOrderService();
    this.workflowService = new WorkflowService();
    this.approvalService = new ApprovalService();
    this.unitService = new UnitService();
  }

  async loadCollection(loader, fallback = []) {
    const result = await loader();
    const normalized = this.normalizeList(result);
    return normalized.length ? normalized : fallback;
  }

  async getFoundationPack() {
    const url = `${this.baseURL}/api/v2/scm/foundation-pack`;
    const response = await this.axios.get(url);
    const pack = response?.data?.data || response?.data || {};
    setFoundationPackMemory(pack);
    return pack;
  }

  async tryFoundationPack() {
    const cached = getFoundationPackMemory();
    if (cached) {
      return cached;
    }

    try {
      return await this.getFoundationPack();
    } catch {
      return null;
    }
  }

  /**
   * Load only companies + sectors (2 API calls).
   * Use for Index pages that only need company/sector filter dropdowns.
   */
  async getCoreData() {
    const pack = await this.tryFoundationPack();

    if (pack?.companies?.length && pack?.sectors?.length) {
      return {
        companies: this.normalizeList(pack.companies),
        sectors: this.normalizeList(pack.sectors),
      };
    }

    const [companies, sectors] = await Promise.all([
      this.loadCollection(() => this.companyService.getSelector()),
      this.loadCollection(() => this.sectorService.getSectorFilterList()),
    ]);

    return {
      companies: this.normalizeList(companies),
      sectors: this.normalizeList(sectors),
    };
  }

  /**
   * Load form-level data (6 API calls): companies, sectors, departments,
   * projects, vendors, products. Skips dashboard metrics.
   */
  async getFormData() {
    const pack = await this.tryFoundationPack();

    if (
      pack?.companies?.length
      && pack?.sectors?.length
      && pack?.departments?.length
      && pack?.projects?.length
      && pack?.vendors?.length
    ) {
      const [products] = await Promise.all([
        this.loadCollection(() => this.productService.getSelector(
          { limit: 10000, status: "approved" },
          { prefetchCacheBypass: true },
        )),
      ]);

      return {
        companies: this.normalizeList(pack.companies),
        sectors: this.normalizeList(pack.sectors),
        departments: this.normalizeList(pack.departments),
        projects: this.normalizeList(pack.projects),
        vendors: this.normalizeList(pack.vendors),
        products: this.normalizeList(products),
        units: this.normalizeList(pack.units),
      };
    }

    const [companies, sectors, departments, projects, vendors, products, units] =
      await Promise.all([
        this.loadCollection(() => this.companyService.getSelector()),
        this.loadCollection(() => this.sectorService.getSectorFilterList()),
        this.loadCollection(() => this.departmentService.getSelector()),
        this.loadCollection(() => this.projectService.getSelector({ limit: 5000 })),
        this.getVendorMasterData(),
        this.loadCollection(() => this.productService.getSelector(
          { limit: 10000, status: "approved" },
          { prefetchCacheBypass: true },
        )),
        this.loadCollection(() => this.unitService.getSelector()),
      ]);

    return {
      companies: this.normalizeList(companies),
      sectors: this.normalizeList(sectors),
      departments: this.normalizeList(departments),
      projects: this.normalizeList(projects),
      vendors: this.normalizeList(vendors),
      products: this.normalizeList(products),
      units: this.normalizeList(units),
    };
  }

  async getProductRequestFormData() {
    const pack = await this.tryFoundationPack();

    if (
      pack?.companies?.length
      && pack?.sectors?.length
      && pack?.departments?.length
      && pack?.projects?.length
    ) {
      return {
        companies: this.normalizeList(pack.companies),
        sectors: this.normalizeList(pack.sectors),
        departments: this.normalizeList(pack.departments),
        projects: this.normalizeList(pack.projects),
      };
    }

    const [companies, sectors, departments, projects] = await Promise.all([
      this.loadCollection(() => this.companyService.getSelector()),
      this.loadCollection(() => this.sectorService.getSectorFilterList()),
      this.loadCollection(() => this.departmentService.getSelector()),
      this.loadCollection(() => this.projectService.getSelector({ limit: 5000 })),
    ]);

    return {
      companies: this.normalizeList(companies),
      sectors: this.normalizeList(sectors),
      departments: this.normalizeList(departments),
      projects: this.normalizeList(projects),
    };
  }

  getCollectionCount(result = {}) {
    const metaTotal = Number(result?.meta?.total);

    if (Number.isFinite(metaTotal) && metaTotal >= 0) {
      return metaTotal;
    }

    return this.normalizeList(result?.items).length;
  }

  toActivityTimestamp(record = {}) {
    const value = record?.updatedAt || record?.createdAt || record?.submittedAt || record?.approvedAt || null;

    if (!value) {
      return 0;
    }

    const timestamp = new Date(value).getTime();
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  buildActivityEntry(type, record = {}) {
    const config = {
      productRequest: {
        icon: "heroicons:document-text",
        color: "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400",
        title: record?.requestNo || `Product Request ${record?.id || ""}`.trim(),
      },
      purchaseRequisition: {
        icon: "heroicons:clipboard-document-list",
        color: "bg-cyan-100 text-cyan-600 dark:bg-cyan-900/30 dark:text-cyan-400",
        title: record?.prNo || `Purchase Requisition ${record?.id || ""}`.trim(),
      },
      rfq: {
        icon: "heroicons:paper-airplane",
        color: "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400",
        title: record?.code || record?.rfqNo || `RFQ ${record?.id || ""}`.trim(),
      },
      quotation: {
        icon: "heroicons:scale",
        color: "bg-violet-100 text-violet-600 dark:bg-violet-900/30 dark:text-violet-400",
        title: record?.code || record?.quotationNo || `Quotation ${record?.id || ""}`.trim(),
      },
      purchaseOrder: {
        icon: "heroicons:shopping-cart",
        color: "bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400",
        title: record?.code || record?.poNo || `Purchase Order ${record?.id || ""}`.trim(),
      },
    }[type];

    if (!config) {
      return null;
    }

    return {
      id: `${type}-${record?.id || config.title}`,
      action: `${config.title}${record?.status ? ` is ${String(record.status).replace(/_/g, " ")}` : " updated"}`,
      timestamp: this.toActivityTimestamp(record),
      icon: config.icon,
      color: config.color,
    };
  }

  buildDashboardActivity(sources = {}) {
    return [
      ...this.normalizeList(sources.productRequests).map((record) => this.buildActivityEntry("productRequest", record)),
      ...this.normalizeList(sources.purchaseRequisitions).map((record) => this.buildActivityEntry("purchaseRequisition", record)),
      ...this.normalizeList(sources.rfqs).map((record) => this.buildActivityEntry("rfq", record)),
      ...this.normalizeList(sources.quotations).map((record) => this.buildActivityEntry("quotation", record)),
      ...this.normalizeList(sources.purchaseOrders).map((record) => this.buildActivityEntry("purchaseOrder", record)),
    ]
      .filter(Boolean)
      .filter((entry) => entry.timestamp > 0)
      .sort((left, right) => right.timestamp - left.timestamp)
      .slice(0, 5);
  }

  async getVendorMasterData(limit = 1000) {
    return this.loadCollection(() =>
      this.vendorService.getSelector({
        page: 1,
        limit,
      })
    );
  }

  async getMasterData() {
    const [
      companies,
      sectors,
      departments,
      projects,
      vendors,
      products,
      workflows,
      pendingApprovals,
      productRequests,
      purchaseRequisitions,
      rfqs,
      quotations,
      purchaseOrders,
    ] = await Promise.all([
      this.loadCollection(() => this.companyService.getSelector()),
      this.loadCollection(() => this.sectorService.getSectorFilterList()),
      this.loadCollection(() => this.departmentService.getSelector()),
      this.loadCollection(() => this.projectService.getSelector({ limit: 5000 })),
      this.getVendorMasterData(),
        this.loadCollection(() => this.productService.getSelector(
          { limit: 1000, status: "approved" },
          { prefetchCacheBypass: true },
        )),
      this.loadCollection(() => this.workflowService.getAll()),
      this.loadCollection(() => this.approvalService.getPending()),
      this.productRequestService.getAll({ page: 1, limit: 10000 }),
      this.purchaseRequisitionService.getAll({ page: 1, limit: 10000 }),
      this.rfqService.getAll({ page: 1, limit: 10000 }),
      this.quotationService.getAll({ page: 1, limit: 10000 }),
      this.purchaseOrderService.getAll({ page: 1, limit: 10000}),
    ]);

    const dashboardMetrics = {
      productRequests: this.getCollectionCount(productRequests),
      purchaseRequisitions: this.getCollectionCount(purchaseRequisitions),
      rfqs: this.getCollectionCount(rfqs),
      quotations: this.getCollectionCount(quotations),
      purchaseOrders: this.getCollectionCount(purchaseOrders),
    };

    const recentActivity = this.buildDashboardActivity({
      productRequests: productRequests?.items,
      purchaseRequisitions: purchaseRequisitions?.items,
      rfqs: rfqs?.items,
      quotations: quotations?.items,
      purchaseOrders: purchaseOrders?.items,
    });

    return {
      companies: this.normalizeList(companies),
      sectors: this.normalizeList(sectors),
      departments: this.normalizeList(departments),
      projects: this.normalizeList(projects),
      vendors: this.normalizeList(vendors),
      products: this.normalizeList(products),
      workflows: this.normalizeList(workflows),
      pendingApprovals: this.normalizeList(pendingApprovals),
      dashboardMetrics,
      recentActivity,
      contractState: {
        vendorSource: "vendors",
        locationSource: "sectors",
      },
    };
  }

  getSummary(masterData = {}) {
    return {
      companies: this.normalizeList(masterData.companies).length,
      sectors: this.normalizeList(masterData.sectors).length,
      departments: this.normalizeList(masterData.departments).length,
      projects: this.normalizeList(masterData.projects).length,
      vendors: this.normalizeList(masterData.vendors).length,
      products: this.normalizeList(masterData.products).length,
      workflows: this.normalizeList(masterData.workflows).length,
      pendingApprovals: this.normalizeList(masterData.pendingApprovals).length,
      dashboardMetrics: masterData.dashboardMetrics || {},
      recentActivity: this.normalizeList(masterData.recentActivity),
      contractState: masterData.contractState || {},
    };
  }

  getSelectorOptions(masterData = {}) {
    return {
      companies: this.toOptions(masterData.companies, {
        labelKey: "nameEn",
        fallbackLabelKeys: ["nameBn", "id"],
      }),
      sectors: this.toOptions(masterData.sectors, {
        fallbackLabelKeys: ["salesPointName", "id"],
      }),
      departments: this.toOptions(masterData.departments),
      projects: this.toOptions(masterData.projects, {
        labelKey: "projectName",
        fallbackLabelKeys: ["projectNameBn", "projectCode", "id"],
      }),
      vendors: this.toOptions(masterData.vendors, {
        labelKey: "display_name",
        fallbackLabelKeys: ["legal_name", "vendor_code", "tradeName", "supplierCode", "id"],
      }),
      units: this.toOptions(masterData.units),
      products: this.normalizeList(masterData.products).map((product) => ({
  value: String(product?.id ?? ""),
  label: formatProductOptionLabel(product, {
    codeFirst: true,
    separator: " - ",
  }),

  categoryId: String(
    product?.categoryId ??
    product?.category?.id ??
    ""
  ),

  categoryName:
    product?.categoryName ??
    product?.category?.name ??
    "",

  subCategoryId: String(
    product?.subCategoryId ??
    product?.subcategory?.id ??
    ""
  ),

  subCategoryName:
    product?.subCategoryName ??
    product?.subcategory?.subCategoryName ??
    product?.subcategory?.name ??
    "",
})),
    };
  }
}

export default ScmFoundationService;