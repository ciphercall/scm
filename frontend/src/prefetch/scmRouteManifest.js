import { SCM_DEFAULT_PAGE_SIZE } from "@/components/scm/scmGridDefaults";
import { isBackgroundPrefetchSource } from "@/prefetch/prefetchPolicy";

const DEFAULT_WINDOW_SIZE = 3;
const SHARED_WARMER_REUSE_MS = 15 * 1000;
const BACKGROUND_SKIPPED_SHARED_WARMERS = new Set([
  "foundationFull",
  "productCatalog",
  "stockAlertSummary",
  "vendorScorecardSelectors",
]);
const BACKGROUND_SKIPPED_CUSTOM_WARMERS = new Set([
  "stockCurrentSnapshot",
  "stockAlertsActive",
  "stockAlertsSnoozed",
  "vendorScorecards",
]);
const sharedWarmerMemo = new Map();
const sharedWarmerMemoStats = {
  hits: 0,
  misses: 0,
  stores: 0,
  clears: 0,
};

function createModulePreloader(loader) {
  let preloadPromise;

  return () => {
    if (!preloadPromise) {
      preloadPromise = Promise.resolve().then(loader);
    }

    return preloadPromise;
  };
}

function normalizePath(path = "") {
  const [withoutHash] = String(path || "").split("#");
  const [withoutQuery] = withoutHash.split("?");
  const trimmed = withoutQuery.trim();

  if (!trimmed || trimmed === "/") {
    return "/";
  }

  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return normalized.length > 1 && normalized.endsWith("/")
    ? normalized.slice(0, -1)
    : normalized;
}

function escapeRegexSegment(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function decodePathSegment(value = "") {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function createPathMatcher(routePath) {
  const normalizedRoutePath = normalizePath(routePath);
  const paramNames = [];
  const matcher = new RegExp(`^${normalizedRoutePath
    .split("/")
    .map((segment) => {
      if (!segment) {
        return "";
      }

      if (segment.startsWith(":")) {
        paramNames.push(segment.slice(1));
        return "([^/]+)";
      }

      return escapeRegexSegment(segment);
    })
    .join("/")}$`);

  return {
    routePath: normalizedRoutePath,
    isDynamic: paramNames.length > 0,
    matchesPath(path = "") {
      return matcher.test(normalizePath(path));
    },
    getPathParams(path = "") {
      const match = matcher.exec(normalizePath(path));

      if (!match) {
        return {};
      }

      return paramNames.reduce((params, name, index) => {
        params[name] = decodePathSegment(match[index + 1] || "");
        return params;
      }, {});
    },
  };
}

function buildWindowPages(startPage = 1, windowSize = DEFAULT_WINDOW_SIZE) {
  const safeStartPage = Number.isFinite(Number(startPage)) && Number(startPage) > 0
    ? Number(startPage)
    : 1;

  return Array.from({ length: windowSize }, (_, index) => safeStartPage + index);
}

function buildPagedParams(baseParams = {}, page = 1, perPage = SCM_DEFAULT_PAGE_SIZE) {
  const nextParams = { ...baseParams, page };

  if (Object.prototype.hasOwnProperty.call(nextParams, "per_page")) {
    nextParams.per_page = perPage;
  } else if (Object.prototype.hasOwnProperty.call(nextParams, "perPage")) {
    nextParams.perPage = perPage;
  } else {
    nextParams.limit = perPage;
  }

  return nextParams;
}

function createServiceRunner(serviceLoader, runner) {
  return async (context = {}) => {
    const module = await serviceLoader();
    const Service = module.default;
    const service = new Service();
    return runner(service, context);
  };
}

function resolveRecordId(context = {}) {
  const routeId = context?.routeParams?.id;
  const paramId = context?.params?.id;
  const recordId = context?.recordId;

  if (routeId !== undefined && routeId !== null && routeId !== "") {
    return routeId;
  }

  if (paramId !== undefined && paramId !== null && paramId !== "") {
    return paramId;
  }

  if (recordId !== undefined && recordId !== null && recordId !== "") {
    return recordId;
  }

  return null;
}

function resolveContextParam(context = {}, key = "") {
  const routeValue = context?.routeParams?.[key];
  const paramValue = context?.params?.[key];

  if (routeValue !== undefined && routeValue !== null && routeValue !== "") {
    return routeValue;
  }

  if (paramValue !== undefined && paramValue !== null && paramValue !== "") {
    return paramValue;
  }

  return null;
}

const sharedWarmers = {
  foundationCore: createServiceRunner(
    () => import("../services/ScmFoundationService"),
    (service) => service.getCoreData(),
  ),
  foundationForm: createServiceRunner(
    () => import("../services/ScmFoundationService"),
    (service) => service.getFormData(),
  ),
  foundationFull: createServiceRunner(
    () => import("../services/ScmFoundationService"),
    (service) => service.getMasterData(),
  ),
  rowAccess: createServiceRunner(
    () => import("../services/UserDataAccessService"),
    (service, context) => {
      const user = context?.user;

      if (!user?.id || Number(user?.isSuperAdmin) || Number(user?.isAdmin)) {
        return Promise.resolve([]);
      }

      return service.getUserAccess(user.id);
    },
  ),
  productCatalog: async () => [],
  approvalInbox: createServiceRunner(
    () => import("../services/ApprovalService"),
    (service) => service.getPending(),
  ),
  stockAlertSummary: createServiceRunner(
    () => import("../services/StockAlertService"),
    (service) => service.getSummary(),
  ),
  vendorScorecardSelectors: async () => {
    const [companyModule, vendorModule] = await Promise.all([
      import("../services/CompanyService"),
      import("../services/VendorService"),
    ]);

    const companyService = new companyModule.default();
    const vendorService = new vendorModule.default();

    return Promise.all([
      companyService.getSelector(),
      vendorService.getSelector({ page: 1, limit: 100 }),
    ]);
  },
};

function incrementSharedWarmerMemoStat(key, amount = 1) {
  sharedWarmerMemoStats[key] = (sharedWarmerMemoStats[key] || 0) + amount;
}

function getSharedWarmerMemoKey(key, context = {}) {
  const userId = context?.user?.id || "anonymous";
  return `${key}:user:${userId}`;
}

function pruneSharedWarmerMemo(now = Date.now()) {
  sharedWarmerMemo.forEach((entry, key) => {
    if (!entry || entry.expiresAt <= now) {
      sharedWarmerMemo.delete(key);
    }
  });
}

function runSharedWarmer(key, context = {}) {
  const warmer = sharedWarmers[key];

  if (!warmer) {
    return Promise.resolve(null);
  }

  const now = Date.now();
  const memoKey = getSharedWarmerMemoKey(key, context);
  const current = sharedWarmerMemo.get(memoKey);

  if (current && current.expiresAt > now) {
    incrementSharedWarmerMemoStat("hits");
    return current.promise;
  }

  pruneSharedWarmerMemo(now);
  incrementSharedWarmerMemoStat("misses");

  const promise = Promise.resolve()
    .then(() => warmer(context))
    .catch((error) => {
      sharedWarmerMemo.delete(memoKey);
      throw error;
    });

  sharedWarmerMemo.set(memoKey, {
    promise,
    expiresAt: now + SHARED_WARMER_REUSE_MS,
  });
  incrementSharedWarmerMemoStat("stores");

  return promise;
}

function isBackgroundWarmupContext(context = {}) {
  return isBackgroundPrefetchSource(context?.source);
}

function shouldRunSharedWarmer(key, context = {}) {
  if (!isBackgroundWarmupContext(context)) {
    return true;
  }

  return !BACKGROUND_SKIPPED_SHARED_WARMERS.has(key);
}

function shouldRunCustomWarmer(warmer, context = {}) {
  if (!isBackgroundWarmupContext(context)) {
    return true;
  }

  return !BACKGROUND_SKIPPED_CUSTOM_WARMERS.has(warmer?.warmerKey);
}

function toCustomWarmerJobs(warmers = [], context = {}) {
  return warmers
    .filter((warmer) => typeof warmer === "function" && shouldRunCustomWarmer(warmer, context))
    .map((warmer) => () => warmer(context));
}

export function getSharedWarmerMemoStats() {
  pruneSharedWarmerMemo();

  return {
    entries: sharedWarmerMemo.size,
    ...sharedWarmerMemoStats,
  };
}

export function clearSharedWarmerMemo() {
  incrementSharedWarmerMemoStat("clears");
  sharedWarmerMemo.clear();
}

function toSharedWarmerJobs(keys = [], context = {}) {
  return keys
    .filter((key) => sharedWarmers[key] && shouldRunSharedWarmer(key, context))
    .map((key) => () => runSharedWarmer(key, context));
}

function createModuleOnlyRoute({ routePath, moduleLoader, priority = 0, sharedWarmers: warmerKeys = [], warmers = [], requestPathnames = [], buildDetailPath = null }) {
  const pathMatcher = createPathMatcher(routePath);
  const preloadModule = createModulePreloader(moduleLoader);

  return {
    routePath: pathMatcher.routePath,
    isDynamicPath: pathMatcher.isDynamic,
    priority,
    preloadModule,
    requestPathnames,
    buildDetailPath,
    matchesPath(path) {
      return pathMatcher.matchesPath(path);
    },
    getPathParams(path) {
      return pathMatcher.getPathParams(path);
    },
    pagination: { enabled: false, windowSize: DEFAULT_WINDOW_SIZE },
    buildWarmupJobs(context = {}) {
      return [
        () => preloadModule(),
        ...toSharedWarmerJobs(warmerKeys, context),
        ...toCustomWarmerJobs(warmers, context),
      ];
    },
    buildPageJobs() {
      return [];
    },
  };
}

function createPagedListRoute({
  routePath,
  moduleLoader,
  serviceLoader,
  requestPathnames = [],
  methodName = "getAll",
  priority = 0,
  sharedWarmers: warmerKeys = [],
  defaultParams = {},
  rollingEnabled = true,
  windowSize = DEFAULT_WINDOW_SIZE,
  buildDetailPath = null,
}) {
  const pathMatcher = createPathMatcher(routePath);
  const preloadModule = createModulePreloader(moduleLoader);

  const runCollectionRequest = createServiceRunner(serviceLoader, (service, context) => {
    const params = buildPagedParams(
      {
        ...defaultParams,
        ...(context?.params || {}),
      },
      context?.page || 1,
      context?.perPage || context?.params?.limit || defaultParams.limit || SCM_DEFAULT_PAGE_SIZE,
    );

    return service[methodName](params);
  });

  return {
    routePath: pathMatcher.routePath,
    isDynamicPath: pathMatcher.isDynamic,
    priority,
    preloadModule,
    requestPathnames,
    buildDetailPath,
    matchesPath(path) {
      return pathMatcher.matchesPath(path);
    },
    getPathParams(path) {
      return pathMatcher.getPathParams(path);
    },
    pagination: {
      enabled: rollingEnabled,
      windowSize,
      defaultParams,
    },
    buildWarmupJobs(context = {}) {
      const pages = rollingEnabled && context?.warmPageWindow === true
        ? buildWindowPages(context?.startPage || 1, windowSize)
        : [context?.startPage || 1];

      return [
        () => preloadModule(),
        ...toSharedWarmerJobs(warmerKeys, context),
        ...pages.map((page) => () => runCollectionRequest({
          ...context,
          page,
        })),
      ];
    },
    buildPageJobs(context = {}) {
      const pages = Array.isArray(context?.pages) && context.pages.length
        ? context.pages
        : buildWindowPages(context?.startPage || 1, windowSize);

      return pages.map((page) => () => runCollectionRequest({
        ...context,
        page,
      }));
    },
  };
}

function createRecordDetailRoute({
  routePath,
  moduleLoader,
  serviceLoader,
  requestPathnames = [],
  methodName = "getOne",
  priority = 0,
  sharedWarmers: warmerKeys = [],
  warmers = [],
  getRecordId = resolveRecordId,
}) {
  const pathMatcher = createPathMatcher(routePath);
  const preloadModule = createModulePreloader(moduleLoader);
  const runRecordRequest = createServiceRunner(serviceLoader, (service, context) => {
    const recordId = getRecordId(context);

    if (!recordId) {
      return Promise.resolve(null);
    }

    return service[methodName](recordId);
  });

  return {
    routePath: pathMatcher.routePath,
    isDynamicPath: pathMatcher.isDynamic,
    priority,
    preloadModule,
    requestPathnames,
    pagination: { enabled: false, windowSize: DEFAULT_WINDOW_SIZE },
    matchesPath(path) {
      return pathMatcher.matchesPath(path);
    },
    getPathParams(path) {
      return pathMatcher.getPathParams(path);
    },
    buildWarmupJobs(context = {}) {
      const recordId = getRecordId(context);

      return [
        () => preloadModule(),
        ...toSharedWarmerJobs(warmerKeys, context),
        ...toCustomWarmerJobs(warmers, context),
        ...(recordId ? [() => runRecordRequest({ ...context, recordId })] : []),
      ];
    },
    buildPageJobs() {
      return [];
    },
  };
}

const customWarmers = {
  stockCurrentSnapshot: createServiceRunner(
    () => import("../services/StockService"),
    (service) => service.getCurrentSnapshotResult({ page: 1, limit: SCM_DEFAULT_PAGE_SIZE }),
  ),
  stockAlertsActive: createServiceRunner(
    () => import("../services/StockAlertService"),
    (service) => service.getAll({ page: 1, limit: SCM_DEFAULT_PAGE_SIZE }),
  ),
  stockAlertsSnoozed: createServiceRunner(
    () => import("../services/StockAlertService"),
    (service) => service.getSnoozed({ page: 1, limit: SCM_DEFAULT_PAGE_SIZE }),
  ),
  payableQueue: createServiceRunner(
    () => import("../services/PayableQueueService"),
    (service, context) => service.getQueue(context?.params || {}),
  ),
  vendorScorecards: createServiceRunner(
    () => import("../services/VendorProductScoringService"),
    (service) => service.getAll({}),
  ),
  quotationCompare: async (context = {}) => {
    const rfqId = resolveContextParam(context, "rfqId");

    if (!rfqId) {
      return null;
    }

    const [quotationModule, scorecardModule] = await Promise.all([
      import("../services/QuotationService"),
      import("../services/VendorProductScoringService"),
    ]);

    const quotationService = new quotationModule.default();
    const scorecardService = new scorecardModule.default();
    const [quotes] = await Promise.all([
      quotationService.getByRfq(rfqId),
      quotationService.compare(rfqId),
    ]);

    const companyId = quotes[0]?.rfq?.companyId || quotes[0]?.companyId || context?.user?.companyId || undefined;
    const productIds = Array.from(
      new Set(
        (quotes || []).flatMap((quote) =>
          (quote.items || [])
            .map((item) => item.product?.id || item.productId)
            .filter(Boolean),
        ),
      ),
    );

    if (productIds.length) {
      await Promise.all(
        productIds.map((productId) =>
          scorecardService.getAll({ companyId, productId }),
        ),
      );
    }

    return quotes;
  },
};

Object.entries(customWarmers).forEach(([warmerKey, warmer]) => {
  warmer.warmerKey = warmerKey;
});

const scmRouteManifestEntries = [
  createModuleOnlyRoute({
    routePath: "/dashboard-hub",
    moduleLoader: () => import("../features/dashboard-hub/DashboardHubPage"),
    priority: 110,
    sharedWarmers: ["foundationFull"],
    requestPathnames: ["/api/v2/dashboard-hub/meta"],
  }),
  createModuleOnlyRoute({
    routePath: "/scm-dashboard",
    moduleLoader: () => import("../features/dashboard-hub/DashboardHubPage"),
    priority: 100,
    sharedWarmers: ["foundationFull"],
    requestPathnames: ["/api/v2/dashboard-hub/meta"],
  }),
  createModuleOnlyRoute({
    routePath: "/scm-approvals",
    moduleLoader: () => import("../pages/approvals/ScmApprovalInbox"),
    priority: 95,
    sharedWarmers: ["approvalInbox"],
    requestPathnames: ["/api/v2/approvals/pending"],
  }),
  createModuleOnlyRoute({
    routePath: "/scm-reports",
    moduleLoader: () => import("../features/dashboard-hub/DashboardHubPage"),
    priority: 70,
    sharedWarmers: ["foundationFull"],
    requestPathnames: ["/api/v2/dashboard-hub/meta"],
  }),
  createModuleOnlyRoute({
    routePath: "/scm-operations-guide",
    moduleLoader: () => import("../pages/scm-operations-guide/ScmOperationsGuide"),
    priority: 68,
  }),
  createModuleOnlyRoute({
    routePath: "/product-requests",
    moduleLoader: () => import("../pages/product-request/ProductRequestIndex"),
    requestPathnames: ["/api/v2/product-requests", "/api/v2/product-requests/workspace"],
    priority: 100,
    buildDetailPath: (record) => `/product-request-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/product-request-details/:id",
    moduleLoader: () => import("../pages/product-request/ProductRequestDetails"),
    serviceLoader: () => import("../services/ProductRequestService"),
    priority: 100,
  }),
  createPagedListRoute({
    routePath: "/purchase-requisitions",
    moduleLoader: () => import("../pages/purchase-requisition/PurchaseRequisitionIndex"),
    serviceLoader: () => import("../services/PurchaseRequisitionService"),
    requestPathnames: ["/api/v2/purchase-requisitions"],
    sharedWarmers: ["foundationForm", "rowAccess"],
    priority: 95,
    buildDetailPath: (record) => `/purchase-requisition-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/purchase-requisition-details/:id",
    moduleLoader: () => import("../pages/purchase-requisition/PurchaseRequisitionDetails"),
    serviceLoader: () => import("../services/PurchaseRequisitionService"),
    priority: 95,
  }),
  createPagedListRoute({
    routePath: "/rfqs",
    moduleLoader: () => import("../pages/rfq/RfqIndex"),
    serviceLoader: () => import("../services/RfqService"),
    requestPathnames: ["/api/v2/rfq"],
    sharedWarmers: ["foundationForm"],
    priority: 90,
    buildDetailPath: (record) => `/rfq-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/rfq-details/:id",
    moduleLoader: () => import("../pages/rfq/RfqDetails"),
    serviceLoader: () => import("../services/RfqService"),
    priority: 90,
  }),
  createPagedListRoute({
    routePath: "/quotations",
    moduleLoader: () => import("../pages/quotation/QuotationIndex"),
    serviceLoader: () => import("../services/QuotationService"),
    requestPathnames: ["/api/v2/quotations"],
    priority: 85,
    buildDetailPath: (record) => `/quotation-details/${record?.id || ""}`,
  }),
  createPagedListRoute({
    routePath: "/manual-quotations",
    moduleLoader: () => import("../pages/quotation/ManualQuotationIndex"),
    serviceLoader: () => import("../services/QuotationService"),
    requestPathnames: ["/api/v2/quotations"],
    priority: 85,
    buildDetailPath: (record) => `/manual-quotations-update/${record?.id || ""}`,
  }),
  createModuleOnlyRoute({
    routePath: "/manual-quotations-create",
    moduleLoader: () => import("../pages/quotation/ManualQuotationForm"),
    requestPathnames: ["/api/v2/quotations", "/api/v2/purchase-requisitions", "/api/v2/vendors"],
    priority: 84,
  }),
  createModuleOnlyRoute({
    routePath: "/manual-quotations-update/:id",
    moduleLoader: () => import("../pages/quotation/ManualQuotationForm"),
    requestPathnames: ["/api/v2/quotations", "/api/v2/purchase-requisitions", "/api/v2/vendors"],
    priority: 84,
  }),
  createRecordDetailRoute({
    routePath: "/quotation-details/:id",
    moduleLoader: () => import("../pages/quotation/QuotationDetails"),
    serviceLoader: () => import("../services/QuotationService"),
    priority: 85,
  }),
  createModuleOnlyRoute({
    routePath: "/quotation-compare/:rfqId",
    moduleLoader: () => import("../pages/quotation/QuotationCompare"),
    priority: 85,
    warmers: [customWarmers.quotationCompare],
    requestPathnames: ["/api/v2/rfq", "/api/v2/vendor-scorecards"],
  }),
  createPagedListRoute({
    routePath: "/vendors",
    moduleLoader: () => import("../pages/vendors/VendorIndex"),
    serviceLoader: () => import("../services/VendorService"),
    requestPathnames: ["/api/v2/vendors"],
    priority: 84,
    buildDetailPath: (record) => `/vendor-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/vendor-details/:id",
    moduleLoader: () => import("../pages/vendors/VendorDetails"),
    serviceLoader: () => import("../services/VendorService"),
    priority: 84,
  }),
  createModuleOnlyRoute({
    routePath: "/projects",
    moduleLoader: () => import("../pages/app/projects"),
    priority: 60,
  }),
  createModuleOnlyRoute({
    routePath: "/projects/:id",
    moduleLoader: () => import("../pages/app/projects/project-details"),
    priority: 60,
  }),
  createModuleOnlyRoute({
    routePath: "/vendor-scorecards",
    moduleLoader: () => import("../pages/vendor-scorecards/VendorScorecardIndex"),
    priority: 75,
    sharedWarmers: ["vendorScorecardSelectors"],
    warmers: [customWarmers.vendorScorecards],
    requestPathnames: ["/api/v2/vendor-scorecards"],
  }),
  createPagedListRoute({
    routePath: "/purchase-orders",
    moduleLoader: () => import("../pages/purchase-order/PurchaseOrderIndex"),
    serviceLoader: () => import("../services/PurchaseOrderService"),
    requestPathnames: ["/api/v2/purchase-orders"],
    priority: 95,
    buildDetailPath: (record) => `/purchase-order-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/purchase-order-details/:id",
    moduleLoader: () => import("../pages/purchase-order/PurchaseOrderDetails"),
    serviceLoader: () => import("../services/PurchaseOrderService"),
    priority: 95,
  }),
  createModuleOnlyRoute({
    routePath: "/qc-departments",
    moduleLoader: () => import("../pages/qc-department/QcDepartmentHub"),
    priority: 75,
    warmers: [createServiceRunner(
      () => import("../services/QcDepartmentService"),
      (service) => service.getSummary(),
    )],
    requestPathnames: ["/api/v2/qc-departments/summary"],
  }),
  createRecordDetailRoute({
    routePath: "/qc-department-details/:id",
    moduleLoader: () => import("../pages/qc-department/QcDepartmentDetails"),
    serviceLoader: () => import("../services/QcDepartmentService"),
    priority: 75,
  }),
  createPagedListRoute({
    routePath: "/grn",
    moduleLoader: () => import("../pages/grn/GrnIndex"),
    serviceLoader: () => import("../services/GrnService"),
    requestPathnames: ["/api/v2/grn"],
    priority: 88,
    buildDetailPath: (record) => `/grn-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/grn-details/:id",
    moduleLoader: () => import("../pages/grn/GrnDetails"),
    serviceLoader: () => import("../services/GrnService"),
    priority: 88,
  }),
  createPagedListRoute({
    routePath: "/supplier-invoices",
    moduleLoader: () => import("../pages/supplier-invoice/SupplierInvoiceIndex"),
    serviceLoader: () => import("../services/SupplierInvoiceService"),
    requestPathnames: ["/api/v2/supplier-invoices"],
    priority: 86,
    buildDetailPath: (record) => `/supplier-invoice-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/supplier-invoice-details/:id",
    moduleLoader: () => import("../pages/supplier-invoice/SupplierInvoiceDetails"),
    serviceLoader: () => import("../services/SupplierInvoiceService"),
    priority: 86,
  }),
  createPagedListRoute({
    routePath: "/qc-inspections",
    moduleLoader: () => import("../pages/qc-inspection/QcInspectionIndex"),
    serviceLoader: () => import("../services/QcInspectionService"),
    requestPathnames: ["/api/v2/qc-inspections"],
    priority: 92,
    buildDetailPath: (record) => `/qc-inspection-details/${record?.id || ""}`,
  }),
  createModuleOnlyRoute({
    routePath: "/qc-failed-items",
    moduleLoader: () => import("../pages/qc-failed-item/QcFailedItemsIndex"),
    priority: 91,
    warmers: [createServiceRunner(
      () => import("../services/QcFailedItemService"),
      (service) => service.getSummary(),
    )],
    requestPathnames: ["/api/v2/qc-failed-items/summary"],
  }),
  createRecordDetailRoute({
    routePath: "/qc-inspection-details/:id",
    moduleLoader: () => import("../pages/qc-inspection/QcInspectionDetails"),
    serviceLoader: () => import("../services/QcInspectionService"),
    priority: 92,
  }),
  createModuleOnlyRoute({
    routePath: "/stock-dashboard",
    moduleLoader: () => import("../features/dashboard-hub/DashboardHubPage"),
    priority: 80,
    sharedWarmers: ["foundationFull"],
    requestPathnames: ["/api/v2/dashboard-hub/meta"],
  }),
  createModuleOnlyRoute({
    routePath: "/stock-current",
    moduleLoader: () => import("../pages/stock/CurrentStockIndex"),
    priority: 85,
    warmers: [customWarmers.stockCurrentSnapshot],
    requestPathnames: ["/api/v2/stock/current-snapshot"],
  }),
  createModuleOnlyRoute({
    routePath: "/stock-adjustments",
    moduleLoader: () => import("../pages/stock-adjustment/StockAdjustmentPage"),
    serviceLoader: () => import("../services/StockAdjustmentManualService"),
    priority: 84,
    requestPathnames: ["/api/v2/stock", "/api/v2/stock-ledger"],
  }),
  createModuleOnlyRoute({
    routePath: "/sector-stock",
    moduleLoader: () => import("../pages/sector-stock/SectorStockIndex"),
    serviceLoader: () => import("../services/SectorStockService"),
    priority: 84,
    requestPathnames: ["/api/v2/sector-stock"],
  }),
  createPagedListRoute({
    routePath: "/stock-alert-configuration",
    moduleLoader: () =>
      import("../pages/stock-alert-configuration/StockAlertConfigurationIndex"),
    serviceLoader: () => import("../services/StockAlertConfigurationService"),
    requestPathnames: ["/api/v2/stock-alert-configurations"],
    priority: 70,
    buildDetailPath: (record) =>
      `/stock-alert-configuration-details/${record?.id || ""}`,
  }),
  createModuleOnlyRoute({
    routePath: "/stock-alert-configuration-create",
    moduleLoader: () =>
      import("../pages/stock-alert-configuration/StockAlertConfigurationForm"),
    priority: 69,
    requestPathnames: ["/api/v2/stock-alert-configurations"],
  }),
  createRecordDetailRoute({
    routePath: "/stock-alert-configuration-edit/:id",
    moduleLoader: () =>
      import("../pages/stock-alert-configuration/StockAlertConfigurationForm"),
    serviceLoader: () => import("../services/StockAlertConfigurationService"),
    methodName: "get",
    priority: 69,
  }),
  createRecordDetailRoute({
    routePath: "/stock-alert-configuration-details/:id",
    moduleLoader: () =>
      import("../pages/stock-alert-configuration/StockAlertConfigurationForm"),
    serviceLoader: () => import("../services/StockAlertConfigurationService"),
    methodName: "get",
    priority: 69,
  }),
  createPagedListRoute({
    routePath: "/user-stock",
    moduleLoader: () => import("../pages/user-stock/UserStockIndex"),
    serviceLoader: () => import("../services/StockCustodyService"),
    requestPathnames: ["/api/v2/stock-custody"],
    priority: 83,
    buildDetailPath: (record) => `/user-stock-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/user-stock-details/:id",
    moduleLoader: () => import("../pages/user-stock/UserStockDetails"),
    serviceLoader: () => import("../services/StockCustodyService"),
    priority: 83,
  }),
  createPagedListRoute({
    routePath: "/vehicle-stock",
    moduleLoader: () => import("../pages/vehicle-stock/VehicleStockIndex"),
    serviceLoader: () => import("../services/StockCustodyService"),
    requestPathnames: ["/api/v2/stock-custody"],
    priority: 83,
  }),
  createPagedListRoute({
    routePath: "/used-stock-details",
    moduleLoader: () =>
      import("../pages/used-stock-details/UsedStockDetailsIndex"),
    serviceLoader: () => import("../services/UsedStockDetailsService"),
    methodName: "getDetails",
    requestPathnames: ["/api/v2/used-stock/details"],
    defaultParams: { per_page: SCM_DEFAULT_PAGE_SIZE },
    priority: 83,
  }),
  createPagedListRoute({
    routePath: "/vehicles",
    moduleLoader: () => import("../pages/vehicles/VehicleIndex"),
    serviceLoader: () => import("../services/VehicleService"),
    requestPathnames: ["/api/v2/vehicles"],
    priority: 82,
  }),
  createPagedListRoute({
    routePath: "/stock-ledger",
    moduleLoader: () => import("../pages/stock/StockLedger"),
    serviceLoader: () => import("../services/StockLedgerService"),
    requestPathnames: ["/api/v2/stock-ledger"],
    sharedWarmers: ["foundationCore"],
    priority: 85,
  }),
  createModuleOnlyRoute({
    routePath: "/stock-insights",
    moduleLoader: () => import("../pages/stock/StockInsights"),
    serviceLoader: () => import("../services/StockInsightsService"),
    requestPathnames: [
      "/api/v2/stock-insights/overview",
      "/api/v2/stock-insights/movements",
      "/api/v2/stock-insights/flow",
    ],
    priority: 85,
  }),
  createPagedListRoute({
    routePath: "/stock-valuations",
    moduleLoader: () => import("../pages/stock/StockValuation"),
    serviceLoader: () => import("../services/StockValuationService"),
    requestPathnames: ["/api/v2/stock-valuation"],
    priority: 80,
  }),
  createPagedListRoute({
    routePath: "/stock-reservations",
    moduleLoader: () => import("../pages/stock/StockReservations"),
    serviceLoader: () => import("../services/StockReservationService"),
    requestPathnames: ["/api/v2/stock/reservations"],
    priority: 80,
    buildDetailPath: (record) => `/stock-reservation-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/stock-reservation-details/:id",
    moduleLoader: () => import("../pages/stock/StockReservationsDetails"),
    serviceLoader: () => import("../services/StockReservationService"),
    priority: 80,
  }),
  createPagedListRoute({
    routePath: "/stock-transfers",
    moduleLoader: () => import("../pages/stock-transfer/StockTransferIndex"),
    serviceLoader: () => import("../services/StockTransferService"),
    requestPathnames: ["/api/v2/stock-transfers"],
    priority: 80,
    buildDetailPath: (record) => `/stock-transfer-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/stock-transfer-details/:id",
    moduleLoader: () => import("../pages/stock-transfer/StockTransferDetails"),
    serviceLoader: () => import("../services/StockTransferService"),
    priority: 80,
  }),
  createPagedListRoute({
    routePath: "/stock-issues",
    moduleLoader: () => import("../pages/stock-issue/StockIssueIndex"),
    serviceLoader: () => import("../services/MaterialIssueService"),
    requestPathnames: ["/api/v2/material-issues"],
    priority: 80,
    buildDetailPath: (record) => `/stock-issue-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/stock-issue-details/:id",
    moduleLoader: () => import("../pages/stock-issue/StockIssueDetails"),
    serviceLoader: () => import("../services/MaterialIssueService"),
    priority: 80,
  }),
  createPagedListRoute({
    routePath: "/material-returns",
    moduleLoader: () => import("../pages/material-return/MaterialReturnIndex"),
    serviceLoader: () => import("../services/MaterialReturnService"),
    requestPathnames: ["/api/v2/material-returns"],
    priority: 80,
    buildDetailPath: (record) => `/material-return-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/material-return-details/:id",
    moduleLoader: () => import("../pages/material-return/MaterialReturnDetails"),
    serviceLoader: () => import("../services/MaterialReturnService"),
    priority: 80,
  }),
  createModuleOnlyRoute({
    routePath: "/stock-alerts",
    moduleLoader: () => import("../pages/stock/StockAlerts"),
    priority: 80,
    sharedWarmers: ["stockAlertSummary"],
    warmers: [customWarmers.stockAlertsActive, customWarmers.stockAlertsSnoozed],
    requestPathnames: ["/api/v2/stock-alerts", "/api/v2/stock-alerts/snoozed", "/api/v2/stock-alerts/summary"],
  }),
  createPagedListRoute({
    routePath: "/quarantine",
    moduleLoader: () => import("../pages/quarantine/QuarantineIndex"),
    serviceLoader: () => import("../services/QuarantineService"),
    requestPathnames: ["/api/v2/quarantine"],
    priority: 75,
    buildDetailPath: (record) => `/quarantine-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/quarantine-details/:id",
    moduleLoader: () => import("../pages/quarantine/QuarantineDetails"),
    serviceLoader: () => import("../services/QuarantineService"),
    priority: 75,
  }),
  createPagedListRoute({
    routePath: "/repair-orders",
    moduleLoader: () => import("../pages/repair-order/RepairOrderIndex"),
    serviceLoader: () => import("../services/RepairOrderService"),
    requestPathnames: ["/api/v2/repair-orders"],
    priority: 75,
    buildDetailPath: (record) => `/repair-order-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/repair-order-details/:id",
    moduleLoader: () => import("../pages/repair-order/RepairOrderDetails"),
    serviceLoader: () => import("../services/RepairOrderService"),
    priority: 75,
  }),
  createPagedListRoute({
    routePath: "/scrap-sales",
    moduleLoader: () => import("../pages/scrap-sale/ScrapSaleIndex"),
    serviceLoader: () => import("../services/ScrapSaleService"),
    requestPathnames: ["/api/v2/scrap-sales"],
    priority: 75,
    buildDetailPath: (record) => `/scrap-sale-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/scrap-sale-details/:id",
    moduleLoader: () => import("../pages/scrap-sale/ScrapSaleDetails"),
    serviceLoader: () => import("../services/ScrapSaleService"),
    priority: 75,
  }),
  createPagedListRoute({
    routePath: "/wastage",
    moduleLoader: () => import("../pages/wastage/WastageIndex"),
    serviceLoader: () => import("../services/WastageService"),
    requestPathnames: ["/api/v2/wastages"],
    priority: 75,
    buildDetailPath: (record) => `/wastage-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/wastage-details/:id",
    moduleLoader: () => import("../pages/wastage/WastageDetails"),
    serviceLoader: () => import("../services/WastageService"),
    priority: 75,
  }),
  createPagedListRoute({
    routePath: "/vendor-returns",
    moduleLoader: () => import("../pages/vendor-return/VendorReturnIndex"),
    serviceLoader: () => import("../services/VendorReturnService"),
    requestPathnames: ["/api/v2/vendor-returns"],
    priority: 75,
    buildDetailPath: (record) => `/vendor-return-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/vendor-return-details/:id",
    moduleLoader: () => import("../pages/vendor-return/VendorReturnDetails"),
    serviceLoader: () => import("../services/VendorReturnService"),
    priority: 75,
  }),
  createPagedListRoute({
    routePath: "/warranties",
    moduleLoader: () => import("../pages/warranty/WarrantyIndex"),
    serviceLoader: () => import("../services/WarrantyService"),
    methodName: "getWarranties",
    requestPathnames: ["/api/v2/warranties"],
    priority: 70,
    buildDetailPath: (record) => `/warranty-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/warranty-details/:id",
    moduleLoader: () => import("../pages/warranty/WarrantyDetails"),
    serviceLoader: () => import("../services/WarrantyService"),
    methodName: "getWarranty",
    priority: 70,
  }),
  createPagedListRoute({
    routePath: "/warranty-claims",
    moduleLoader: () => import("../pages/warranty-claim/WarrantyClaimIndex"),
    serviceLoader: () => import("../services/WarrantyService"),
    methodName: "getClaims",
    requestPathnames: ["/api/v2/warranty-claims"],
    priority: 70,
    buildDetailPath: (record) => `/warranty-claim-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/warranty-claim-details/:id",
    moduleLoader: () => import("../pages/warranty-claim/WarrantyClaimDetails"),
    serviceLoader: () => import("../services/WarrantyService"),
    methodName: "getClaim",
    priority: 70,
  }),
  createPagedListRoute({
    routePath: "/disposal",
    moduleLoader: () => import("../pages/disposal/DisposalIndex"),
    serviceLoader: () => import("../services/DisposalService"),
    requestPathnames: ["/api/v2/disposals"],
    priority: 70,
    buildDetailPath: (record) => `/disposal-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/disposal-details/:id",
    moduleLoader: () => import("../pages/disposal/DisposalDetails"),
    serviceLoader: () => import("../services/DisposalService"),
    priority: 70,
  }),
  createPagedListRoute({
    routePath: "/bom",
    moduleLoader: () => import("../pages/bom/BomIndex"),
    serviceLoader: () => import("../services/BomService"),
    requestPathnames: ["/api/v2/boms"],
    priority: 70,
    buildDetailPath: (record) => `/bom-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/bom-details/:id",
    moduleLoader: () => import("../pages/bom/BomDetails"),
    serviceLoader: () => import("../services/BomService"),
    priority: 70,
  }),
  createPagedListRoute({
    routePath: "/work-orders",
    moduleLoader: () => import("../pages/work-order/WorkOrderIndex"),
    serviceLoader: () => import("../services/WorkOrderService"),
    requestPathnames: ["/api/v2/work-orders"],
    priority: 70,
    buildDetailPath: (record) => `/work-order-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/work-order-details/:id",
    moduleLoader: () => import("../pages/work-order/WorkOrderDetails"),
    serviceLoader: () => import("../services/WorkOrderService"),
    priority: 70,
  }),
  createPagedListRoute({
    routePath: "/production-output",
    moduleLoader: () => import("../pages/production-output/ProductionOutputIndex"),
    serviceLoader: () => import("../services/ProductionOutputService"),
    requestPathnames: ["/api/v2/production-outputs"],
    priority: 70,
    buildDetailPath: (record) => `/production-output-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/production-output-details/:id",
    moduleLoader: () => import("../pages/production-output/ProductionOutputDetails"),
    serviceLoader: () => import("../services/ProductionOutputService"),
    priority: 70,
  }),
  createPagedListRoute({
    routePath: "/cycle-count",
    moduleLoader: () => import("../pages/cycle-count/CycleCountIndex"),
    serviceLoader: () => import("../services/CycleCountService"),
    requestPathnames: ["/api/v2/cycle-counts"],
    priority: 70,
    buildDetailPath: (record) => `/cycle-count-details/${record?.id || ""}`,
  }),
  createRecordDetailRoute({
    routePath: "/cycle-count-details/:id",
    moduleLoader: () => import("../pages/cycle-count/CycleCountDetails"),
    serviceLoader: () => import("../services/CycleCountService"),
    priority: 70,
  }),
  createModuleOnlyRoute({
    routePath: "/payable-queue",
    moduleLoader: () => import("../pages/payable-queue/PayableQueueIndex"),
    priority: 85,
    sharedWarmers: ["foundationForm"],
    warmers: [customWarmers.payableQueue],
    requestPathnames: ["/api/v2/payables/queue"],
  }),
];

const scmRoutePrefetchManifest = Object.fromEntries(
  scmRouteManifestEntries
    .filter((entry) => !entry.isDynamicPath)
    .map((entry) => [entry.routePath, entry]),
);
const dynamicRouteEntries = scmRouteManifestEntries.filter((entry) => entry.isDynamicPath);

const requestPathnameIndex = new Map();

scmRouteManifestEntries.forEach((entry) => {
  (entry.requestPathnames || []).forEach((pathname) => {
    requestPathnameIndex.set(pathname, entry);
  });
});

export function normalizePrefetchPath(path) {
  return normalizePath(path);
}

export function buildPrefetchWindowPages(startPage, windowSize) {
  return buildWindowPages(startPage, windowSize);
}

export function getScmRoutePrefetchEntry(path) {
  const normalizedPath = normalizePath(path);

  return scmRoutePrefetchManifest[normalizedPath]
    || dynamicRouteEntries.find((entry) => entry.matchesPath(normalizedPath))
    || null;
}

export function matchScmRoutePrefetchEntryByRequestPath(pathname = "") {
  return requestPathnameIndex.get(pathname) || null;
}

export function listScmRoutePrefetchEntries() {
  return scmRouteManifestEntries;
}