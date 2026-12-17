import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  SCM_DEFAULT_PAGE_SIZE,
  ScmPageHeader,
  ScmSectorBadge,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
} from "@/components/ui/FromField";
import Renderer from "@/components/ui/authorization/Renderer";
import Icon from "@/components/ui/Icon";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import PurchaseOrderService from "@/services/PurchaseOrderService";
import ProductService from "@/services/ProductService";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import {
  filterSectorOptionsByAccess,
  resolveAccessibleSectorIdSet,
  recordTouchesAllowedSector,
  recordMatchesSector,
  allSectorsPlaceholderLabel,
} from "@/utils/scmSectorAccess";
import { showInfoToast } from "@/utils/sweetAlertToast";
import { toast } from "react-toastify";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import Tooltip from "@/components/ui/Tooltip";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { allSectorsForForms } from "@/utils/scmLocation";
import { formatUomLabel } from "@/utils/uomUtils";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import { toDateOnly, toDateTime } from "@/utils/dateOnly";
// import {
//   getScmColumnVisibilityStorageKey,
// } from "@/components/scm/scmColumnVisibility";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import useSidebar from "@/hooks/useSidebar";

const statusOptions = [
  { label: "Draft", value: "draft" },
  { label: "Pending Approval", value: "pending_approval" },
  { label: "Approved", value: "approved" },
  { label: "Sent", value: "sent" },
  { label: "Partially Received", value: "partially_received" },
  { label: "Fully Received", value: "fully_received" },
  { label: "Invoiced", value: "invoiced" },
  { label: "Closed", value: "closed" },
  { label: "Cancelled", value: "cancelled" },
];

const FILTER_SELECTOR_LIMIT = 10000;
const EMPTY_SUMMARY = {
  totalMatchingRows: 0,
  totalEstimatedAmount: 0,
  urgentCount: 0,
  overdueCount: 0,
  statusCounts: {},
  recentRequests: [],
};

const DEFAULT_FILTERS = {
  productId: "",
  search: "",
  status: "",
  categoryId: "",
  subCategoryId: "",
  vendorId: "",
  sectorId: "",
  dateRangeType: "created",
  startDate: "",
  endDate: "",
};

const EMPTY_WORKSPACE_FILTERS = {
  companies: [],
  sectors: [],
  categories: [],
  subCategories: [],
  products: [],
  vendors: [],
};

function formatDateValue(value, includeTime = false) {
  return includeTime ? toDateTime(value) : toDateOnly(value);
}

function getPoSourceLabel(row) {
  if (row?.quotationId) {
    return {
      label: "Quotation",
      color: "text-blue-600 bg-blue-100",
    };
  }

  if (
    row?.purchaseRequisition?.id ||
    row?.prId ||
    row?.purchaseRequisition?.poNo
  ) {
    return {
      label: "Requisition",
      color: "text-orange-600 bg-orange-100",
    };
  }

  return {
    label: "Manual",
    color: "text-slate-600 bg-slate-100",
  };
}

function getItemCategoryName(item = {}) {
  return String(
    item?.product?.category?.categoryName ||
      item?.product?.category?.name ||
      item?.category?.name ||
      item?.categoryName ||
      item?.product?.categoryName ||
      "",
  ).trim();
}

function groupPoItemsByProduct(items = []) {
  const map = new Map();

  for (const item of items) {
    const productId =
      item.productId ?? item.product?.id ?? item.product?.productId;
    const key =
      productId != null && productId !== ""
        ? String(productId)
        : item.product?.productName || item.productName || `line-${item.id}`;

    if (!map.has(key)) {
      map.set(key, {
        ...item,
        quantity: Number(item.quantity || 0),
      });
      continue;
    }

    const existing = map.get(key);
    existing.quantity =
      Number(existing.quantity || 0) + Number(item.quantity || 0);
  }

  return Array.from(map.values());
}

function getPurchaseOrderCategories(row = {}) {
  return Array.from(
    new Set(
      (Array.isArray(row?.items) ? row.items : [])
        .map((item) => getItemCategoryName(item))
        .filter(Boolean),
    ),
  );
}

// --- Financial breakdown helpers ------------------------------------
// Both the flat discountAmount and the discountPercent are independent
// discounts, each applied against the subtotal, and both are subtracted
// together in the grand total. VAT/Tax aren't rolled up at the top level
// of the payload for VAT, so it's summed from line items; Tax prefers
// the top-level field when present.
function toNumber(value) {
  if (value === null || value === undefined || value === "") return 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatCurrency(value, currency = "BDT") {
  const symbol = currency === "BDT" ? "৳" : `${currency} `;
  return `${symbol}${toNumber(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatQtyWithUom(value, item = {}) {
  const qty = toNumber(value).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
  const uom = formatUomLabel(item, "");

  return `${qty}${uom ? ` ${uom}` : ""}`;
}

function getPoReceivedProgress(row = {}) {
  const items = Array.isArray(row?.items) ? row.items : [];
  const orderedQty = items.reduce(
    (sum, item) => sum + toNumber(item?.quantity),
    0,
  );
  const receivedQty = items.reduce(
    (sum, item) => sum + toNumber(item?.receivedQty),
    0,
  );

  const percentage =
    orderedQty > 0
      ? (receivedQty / orderedQty) * 100
      : toNumber(row?.receivedPercentage ?? row?.deliveryProgress);

  const uoms = Array.from(
    new Set(
      items
        .map((item) => formatUomLabel(item, ""))
        .filter(Boolean),
    ),
  );

  return {
    orderedQty,
    receivedQty,
    percentage,
    uom: uoms.length === 1 ? uoms[0] : "",
  };
}

function sumItemVat(row = {}) {
  return (Array.isArray(row?.items) ? row.items : []).reduce((sum, item) => sum + toNumber(item?.vatAmount), 0);
}

function sumItemTax(row = {}) {
  return (Array.isArray(row?.items) ? row.items : []).reduce((sum, item) => sum + toNumber(item?.taxAmount), 0);
}

function getPoTotalTax(row = {}) {
  return row?.taxAmount !== undefined && row?.taxAmount !== null ? toNumber(row.taxAmount) : sumItemTax(row);
}

// The flat discountAmount and the percent-based discount (percent applied
// to the subtotal) are both real, independent discounts — sum them.
function getPoDiscountFromPercent(row = {}) {
  const subtotal = toNumber(row?.subtotal ?? row?.totals?.subtotal);
  return subtotal * (toNumber(row?.discountPercent) / 100);
}

function getPoTotalDiscount(row = {}) {
  return toNumber(row?.discountAmount) + getPoDiscountFromPercent(row);
}

function getPoGrandTotal(row = {}) {
  if (row?.grandTotal !== undefined && row?.grandTotal !== null) return toNumber(row.grandTotal);
  if (row?.totals?.grandTotal !== undefined && row?.totals?.grandTotal !== null) return toNumber(row.totals.grandTotal);
  if (row?.totalAmount !== undefined && row?.totalAmount !== null) return toNumber(row.totalAmount);

  const subtotal = toNumber(row?.subtotal ?? row?.totals?.subtotal);
  return (
    subtotal -
    getPoTotalDiscount(row) +
    getPoTotalTax(row) +
    sumItemVat(row) +
    toNumber(row?.freightCharges) +
    toNumber(row?.deliveryExpense) +
    toNumber(row?.otherCharges) +
    toNumber(row?.additionalExpense)
  );
}

function sanitizeFilters(source = {}) {
  return {
    productId: String(source?.productId || ""),
    search: String(source?.search || "").trim(),
    status: String(source?.status || ""),
    categoryId: String(source?.categoryId || ""),
    subCategoryId: String(source?.subCategoryId || ""),
    vendorId: String(source?.vendorId || ""),
    sectorId: String(source?.sectorId || ""),
    dateRangeType: source?.dateRangeType === "created" ? "created" : "expected",
    startDate: String(source?.startDate || ""),
    endDate: String(source?.endDate || ""),
  };
}

function areFiltersEqual(left, right) {
  return (
    JSON.stringify(sanitizeFilters(left)) ===
    JSON.stringify(sanitizeFilters(right))
  );
}

function toSelectOption(record = {}, labelKeys = []) {
  const id = record?.id ?? record?.value;
  const labelKey = labelKeys.find((key) => record?.[key]);
  const label = labelKey
    ? record[labelKey]
    : record?.label || record?.name || record?.id;

  return {
    ...record,
    value: id === undefined || id === null ? "" : String(id),
    label: label === undefined || label === null ? "" : String(label),
  };
}

function getScopedIds(records = [], accessType) {
  return new Set(
    records
      .filter((record) => record?.accessType === accessType)
      .map((record) => Number(record?.accessId))
      .filter((value) => Number.isFinite(value)),
  );
}

function filterOptionsByScope(options = [], allowedIds) {
  if (!allowedIds || allowedIds.size === 0) {
    return options;
  }

  return options.filter((option) => allowedIds.has(Number(option.value)));
}

function filterPurchaseOrdersByScope(purchaseOrders = [], scope) {
  return purchaseOrders.filter((po) => {
    const companyId = Number(po?.company?.id);
    const projectId = Number(po?.project?.id);

    const companyAllowed =
      !scope.enforced ||
      !scope.companyIds.size ||
      scope.companyIds.has(companyId);
    // Checks the PO's own sector AND every per-item delivery-schedule
    // sector, so a multi-sector delivery still shows up for a user whose
    // Stage A access only covers one of those sectors.
    const sectorAllowed = recordTouchesAllowedSector(po, scope.sectorIds);
    const projectAllowed =
      !scope.enforced ||
      !scope.projectIds.size ||
      scope.projectIds.has(projectId);

    return companyAllowed && sectorAllowed && projectAllowed;
  });
}

export default function PurchaseOrderIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);

  const InfoTooltip = ({ content }) => (
    <Tooltip
      content={content}
      theme="dark"
      animation="shift-away"
      placement="top"
    >
      <span className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 20 20"
          fill="currentColor"
          className="h-3.5 w-3.5"
        >
          <path
            fillRule="evenodd"
            d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zM8.94 6.94a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm-.25 2.56a.75.75 0 10-1.5 0v3a.75.75 0 001.5 0v-3z"
            clipRule="evenodd"
          />
        </svg>
      </span>
    </Tooltip>
  );

  const serviceRef = useRef(null);
  const {
    records,
    status: rowAccessStatus,
    isAdminBypass,
    reload: reloadRowAccess,
  } = useScmRowLevelAccess();
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [workspaceFilters, setWorkspaceFilters] = useState(
    EMPTY_WORKSPACE_FILTERS,
  );
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState("");
  const [filterSyncing, setFilterSyncing] = useState(false);
  const { fetchData, categoryData, subCategoryData, productData, sectorData } =
    useGlobalData();

     const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed when landing on Recheck, and restore
  // whatever it was before once the user navigates away from this page.
  useEffect(() => {
    setSidebarCollapsed(true);

    return () => {
      setSidebarCollapsed(sidebarCollapsedOnEnterRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!serviceRef.current) {
    serviceRef.current = new PurchaseOrderService();
  }

  const purchaseOrderService = serviceRef.current;
  const productService = useMemo(() => new ProductService(), []);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.purchaseOrder.read],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.purchaseOrder.delete],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.purchaseOrder.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("purchase_order_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: activeListFilters.search || undefined,
      status: activeListFilters.status || undefined,
      categoryId: activeListFilters.categoryId || undefined,
      subCategoryId: activeListFilters.subCategoryId || undefined,
      productId: activeListFilters.productId || undefined,
      vendorId: activeListFilters.vendorId || undefined,
      sectorId: activeListFilters.sectorId || undefined,
      dateRangeType:
        activeListFilters.startDate || activeListFilters.endDate
          ? activeListFilters.dateRangeType || "expected"
          : undefined,
      startDate: activeListFilters.startDate || undefined,
      endDate: activeListFilters.endDate || undefined,
    }),
    fetchListPage: (params) => purchaseOrderService.getAll(params),
    applyClientFilter: (rows) => {
      const scoped = filterPurchaseOrdersByScope(rows, scope);
      if (!activeListFilters.sectorId) {
        return scoped;
      }
      return scoped.filter((po) =>
        recordMatchesSector(po, activeListFilters.sectorId),
      );
    },
  });

  const scope = useMemo(() => {
    const productIds = getScopedIds(records, "product");
    const companyIds = getScopedIds(records, "company");
    const sectorIds = resolveAccessibleSectorIdSet(user, records);
    const projectIds = getScopedIds(records, "project");

    return {
      companyIds,
      sectorIds,
      projectIds,
      productIds,
      enforced: rowAccessStatus === "scoped" && !isAdminBypass,
    };
  }, [records, rowAccessStatus, isAdminBypass, user]);

  // Sourced from GlobalDataContext's "sectors" feed, same as
  // ProductRequestIndex.jsx - that's the assignment-scoped list
  // (UserManagesSectors / SectorController::getSectorFilterList Stage A),
  // not the unfiltered company-wide list the PO workspace endpoint returns.
  // filterSectorOptionsByAccess is still applied as a client-side backstop
  // in case a stale/unscoped payload ever comes back.
  const scopedSectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(
        (sectorData || []).map((sector) =>
          toSelectOption(sector, ["name", "salesPointName"]),
        ),
        user,
        records,
      ),
    [user, records, sectorData],
  );

  // const categoryOptions = useMemo(
  //   () =>
  //     (workspaceFilters.categories || []).map((category) =>
  //       toSelectOption(category, ["name", "categoryName"]),
  //     ),
  //   [workspaceFilters.categories],
  // );

  // const subCategoryOptions = useMemo(() => {
  //   return (workspaceFilters.subCategories || []).map((subCategory) =>
  //     toSelectOption(subCategory, ["subCategoryName", "name"]),
  //   );
  // }, [workspaceFilters.subCategories]);

  // const productOptions = useMemo(() => {
  //   const availableProducts = workspaceFilters.products || [];

  //   return filterOptionsByScope(
  //     availableProducts.map((product) =>
  //       toSelectOption(product, ["productName", "label", "productId"]),
  //     ),
  //     scope.productIds,
  //   );
  // }, [scope.productIds, workspaceFilters.products]);

  const categoryOptions = useMemo(() => {
    return (categoryData || []).map((category) => ({
      value: String(category.value ?? category.id),
      label: category.label ?? category.name,
    }));
  }, [categoryData]);

  const subCategoryOptions = useMemo(() => {
    return (subCategoryData || []).map((subCategory) => ({
      value: String(subCategory.value ?? subCategory.id),
      label:
        subCategory.label ??
        subCategory.name ??
        subCategory.subCategoryName ??
        subCategory.nameEn ??
        `Subcategory ${subCategory.id}`,
      categoryId: subCategory.categoryId,
    }));
  }, [subCategoryData]);

  // const productOptions = useMemo(() => {
  //   return (productData || []).map((product) => ({
  //     value: String(product.value ?? product.id),
  //     label: product.label ?? product.name ?? product.productName,
  //     categoryId: product.categoryId,
  //     subCategoryId: product.subCategoryId,
  //   }));
  // }, [productData]);

  const productOptions = useMemo(() => {
    return (productData || []).map((product) => {
      // Keep your existing value logic
      const productCode =
        product.productId ?? String(product.value ?? product.id);
  
      const isSecret =
        product?.isSecretCode === true ||
        product?.isSecretCode === 1 ||
        product?.isSecretCode === "1" ||
        String(product?.isSecretCode).toLowerCase() === "true";
  
      const secretCode = String(
        product?.secretCode ??
        product?.secret_code ??
        "",
      ).trim();
  
      // Backend permission is the authority.
      // If user has product.view_secret_name, backend sends productName.
      // Otherwise productName should be null.
      const realProductName = String(
        product?.productName ?? "",
      ).trim();
  
      // ---------------------------------------------
      // Secret product
      // ---------------------------------------------
      if (isSecret) {
        // Authorized user → backend supplied real productName
        if (realProductName) {
          return {
            value: productCode,
  
            // Plain-text fallback
            label: `Secret: ${secretCode} | Product: ${realProductName} | ID: ${productCode}`,
  
            // Used for custom colored rendering
            secretCode,
            productName: realProductName,
            isSecretCode: true,
            canSeeRealName: true,
  
            // Search BOTH secret code and real name
            searchText: `${secretCode} ${realProductName}`.toLowerCase(),
  
            productIdLabel: productCode,
            categoryId: product.categoryId,
            subCategoryId: product.subCategoryId,
  
            raw: product,
          };
        }
  
        // Unauthorized user → backend hid productName
        return {
          value: productCode,
  
          // ONLY secret name/code is visible
          label: secretCode || "Secret Product",
  
          secretCode,
          productName: "",
          isSecretCode: true,
          canSeeRealName: false,
  
          // ONLY secret name/code is searchable
          searchText: secretCode.toLowerCase(),
  
          productIdLabel: productCode,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
  
          raw: product,
        };
      }
  
      // ---------------------------------------------
      // Normal product
      // ---------------------------------------------
      const productName =
        realProductName ||
        product?.label ||
        product?.name ||
        "Product";
  
      return {
        value: productCode,
        label: `${productName} | ID: ${productCode}`,
  
        productName,
        secretCode: "",
        isSecretCode: false,
        canSeeRealName: true,
  
        searchText:
          `${productName} ${productCode}`.toLowerCase(),
  
        productIdLabel: productCode,
        categoryId: product.categoryId,
        subCategoryId: product.subCategoryId,
  
        raw: product,
      };
    });
  }, [productData]);
      

  const filteredSubCategories = useMemo(() => {
    if (!filters.categoryFilter) {
      return subCategoryOptions;
    }

    return subCategoryOptions.filter(
      (item) => String(item.categoryId) === String(filters.categoryFilter),
    );
  }, [subCategoryOptions, filters.categoryFilter]);

  const filteredProducts = useMemo(() => {
    let data = productOptions;

    if (filters.categoryFilter) {
      data = data.filter(
        (product) =>
          String(product.categoryId) === String(filters.categoryFilter),
      );
    }

    if (filters.subcategoryFilter) {
      data = data.filter(
        (product) =>
          String(product.subCategoryId) === String(filters.subcategoryFilter),
      );
    }

    return data;
  }, [productOptions, filters.categoryFilter, filters.subcategoryFilter]);

  const vendorOptions = useMemo(() => {
    return (workspaceFilters.vendors || []).map((vendor) =>
      toSelectOption(vendor, ["vendorName", "name"]),
    );
  }, [workspaceFilters.vendors]);

  const sectorOptions = useMemo(
    () => allSectorsForForms(scopedSectorOptions),
    [scopedSectorOptions],
  );

  useEffect(() => {
    fetchData("sectors");
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
  }, [fetchData]);

  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("sectors", { force: true }),
        fetchData("categories", { force: true }),
        fetchData("subCategories", { force: true }),
        fetchData("products", { force: true }),
      ]);
    } catch (error) {
      console.error("Failed to sync filter dropdown options:", error);
    } finally {
      setFilterSyncing(false);
    }
  };

  const loadWorkspace = useCallback(async () => {
    if (!canRead) {
      setWorkspaceFilters(EMPTY_WORKSPACE_FILTERS);
      setWorkspaceError("");
      setWorkspaceLoading(false);
      return;
    }

    setWorkspaceLoading(true);
    setWorkspaceError("");

    try {
      const [productResponse, workspaceResponse] = await Promise.all([
        productService.getSelector({
          status: "approved",
          limit: FILTER_SELECTOR_LIMIT,
        }),
        purchaseOrderService.getWorkspace({
          limit: FILTER_SELECTOR_LIMIT,
        }),
      ]);

      setWorkspaceFilters({
        ...(workspaceResponse?.filters || EMPTY_WORKSPACE_FILTERS),
        products: productResponse.data || [],
      });
    } catch (err) {
      setWorkspaceError(
        purchaseOrderService.getErrorMessage(
          err,
          "Failed to load purchase order workspace",
        ),
      );
      setWorkspaceFilters(EMPTY_WORKSPACE_FILTERS);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [canRead, purchaseOrderService, productService]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeListFilters = useMemo(
    () => sanitizeFilters(appliedFilters),
    [appliedFilters],
  );

  const visiblePurchaseOrders = useMemo(() => {
    const scoped = filterPurchaseOrdersByScope(purchaseOrders, scope);

    if (!activeListFilters.sectorId) {
      return scoped;
    }

    // Matches either the PO's own single delivery sector or any of its
    // per-item delivery-schedule sectors, so a PO delivering to several
    // sectors still shows up when the selected sector is just one of them.
    return scoped.filter((po) =>
      recordMatchesSector(po, activeListFilters.sectorId),
    );
  }, [purchaseOrders, scope, activeListFilters.sectorId]);

  const metrics = useMemo(() => {
    const statusCounts = summary?.statusCounts || {};

    return {
      total: Number(
        summary?.totalMatchingRows ??
          meta?.total ??
          totalRows ??
          visiblePurchaseOrders.length,
      ),
      draft: Number(statusCounts.draft || 0),
      pending: ["pending_approval"].reduce(
        (sum, key) => sum + Number(statusCounts[key] || 0),
        0,
      ),
      approved: Number(statusCounts.approved || 0),
      totalValue: Number(summary?.totalEstimatedAmount || 0),
      overdue: Number(summary?.overdueCount || 0),
    };
  }, [meta?.total, summary, totalRows, visiblePurchaseOrders.length]);

  const statCards = useMemo(
    () => [
      {
        label: "Total",
        value: metrics.total,
        subtext: `${visiblePurchaseOrders.length} rows loaded on page ${meta.currentPage || page}`,
        gradient: "from-violet-500 to-purple-600",
        iconBg:
          "bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-300",
        tooltip:
          "Total purchase orders loaded from the server for the active filter window.",
        icon: (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z"
            />
          </svg>
        ),
      },
      {
        label: "Draft",
        value: metrics.draft,
        subtext: "matching current filters",
        gradient: "from-amber-400 to-orange-500",
        iconBg:
          "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300",
        tooltip:
          "Purchase orders saved as draft and not yet submitted for approval.",
        icon: (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"
            />
          </svg>
        ),
      },
      {
        label: "Pending",
        value: metrics.pending,
        subtext: "submitted or routing through approval",
        gradient: "from-sky-500 to-cyan-600",
        iconBg: "bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-300",
        tooltip:
          "Submitted purchase orders currently in the approval pipeline.",
        icon: (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ),
      },
      {
        label: "Approved",
        value: metrics.approved,
        subtext: "cleared by the workflow",
        gradient: "from-emerald-500 to-teal-600",
        iconBg:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300",
        tooltip: "Purchase orders that have completed the approval workflow.",
        icon: (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ),
      },

      {
        label: "Page Value",
        value: new Intl.NumberFormat("en-US", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(metrics.totalValue),
        subtext: "estimated value across matching records",
        gradient: "from-indigo-500 to-blue-600",
        iconBg:
          "bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300",
        tooltip:
          "Sum of total amounts across currently loaded purchase orders.",
        icon: (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={1.5}
            stroke="currentColor"
            className="h-4 w-4"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 6v12m-3-2.818l.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
        ),
      },
    ],
    [meta.currentPage, metrics, page, visiblePurchaseOrders.length],
  );

  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) => key !== "dateRangeType" && Boolean(value),
  ).length;
  const activeScopeLabel = scope.enforced
    ? "Scoped access"
    : "Workspace access";

  const loadPurchaseOrders = useCallback(
    async (activeFilters) => {
      if (!canRead) {
        setPurchaseOrders([]);
        setSummary(EMPTY_SUMMARY);
        setMeta({});
        setTotalRows(0);
        setLoading(false);
        setError("");
        return;
      }

      setLoading(true);
      setError("");

      try {
        const query = {
          limit: perPage,
          page,
          search: activeFilters.search || undefined,
          status: activeFilters.status || undefined,
          categoryId: activeFilters.categoryId || undefined,
          subCategoryId: activeFilters.subCategoryId || undefined,
          productId: activeFilters.productId || undefined,
          vendorId: activeFilters.vendorId || undefined,
          // PurchaseOrderController now ORs this against both the PO's own
          // sectorId column and deliverySchedules.sectorId, so it's safe to
          // send server-side - it narrows the query and the totals/count
          // correctly. visiblePurchaseOrders below re-applies the same
          // check client-side too (harmless no-op against an already
          // server-filtered set), so it stays correct even if this ever
          // runs against an older backend that hasn't been redeployed yet.
          sectorId: activeFilters.sectorId || undefined,
          dateRangeType:
            activeFilters.startDate || activeFilters.endDate
              ? activeFilters.dateRangeType || "expected"
              : undefined,
          startDate: activeFilters.startDate || undefined,
          endDate: activeFilters.endDate || undefined,
        };
        const response = await purchaseOrderService.getAll(query);
        const nextMeta = response.meta || {};

        setPurchaseOrders(response.items || []);
        setSummary(response.summary || EMPTY_SUMMARY);
        setMeta(nextMeta);
        setTotalRows(
          resolveServerPaginationTotal({
            meta: nextMeta,
            summary: response.summary,
            items: response.items,
          }),
        );
      } catch (err) {
        setError(
          purchaseOrderService.getErrorMessage(
            err,
            "Failed to load purchase orders",
          ),
        );
        setPurchaseOrders([]);
        setSummary(EMPTY_SUMMARY);
        setMeta({});
        setTotalRows(0);
      } finally {
        setLoading(false);
      }
    },
    [canRead, page, perPage, purchaseOrderService],
  );

  useEffect(() => {
    loadPurchaseOrders(activeListFilters);
  }, [activeListFilters, loadPurchaseOrders]);

  const handleFilterSync = async () => {
    setFilterSyncing(true);

    try {
      await Promise.all([
        reloadRowAccess(),
        loadWorkspace(),
        loadPurchaseOrders(activeListFilters),
      ]);
    } finally {
      setFilterSyncing(false);
    }
  };

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const handleReset = () => {
    const nextFilters = { ...DEFAULT_FILTERS };

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);

    if (page === 1 && areFiltersEqual(activeListFilters, nextFilters)) {
      loadPurchaseOrders(nextFilters);
      return;
    }

    setPage(1);
  };

  const handleSearch = () => {
    const nextFilters = sanitizeFilters(filters);

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);

    if (page === 1 && areFiltersEqual(activeListFilters, nextFilters)) {
      loadPurchaseOrders(nextFilters);
      return;
    }

    setPage(1);
  };

  const handleDelete = useCallback(
    async (record) => {
      if (!window.confirm(`Delete ${record.code || record.poNo}?`)) {
        return;
      }

      try {
        await purchaseOrderService.delete(record.id);
        toast.success("Purchase order deleted");
        await Promise.all([
          loadWorkspace(),
          loadPurchaseOrders(activeListFilters),
        ]);
      } catch (err) {
        toast.error(
          purchaseOrderService.getErrorMessage(
            err,
            "Failed to delete purchase order",
          ),
        );
      }
    },
    [
      activeListFilters,
      loadPurchaseOrders,
      loadWorkspace,
      purchaseOrderService,
    ],
  );

  const ACTION_MAP = {
    submit: "submit",
    approve: "approve",
    send: "send",
    cancel: "cancel",
    complete: "complete",
  };

  const STATUS_OPTIONS = [
    { label: "Submit for Approval", value: "submit" },
    { label: "Approve Order", value: "approve" },
    { label: "Send to Vendor", value: "send" },
    { label: "Cancel Order", value: "cancel" },
    { label: "Mark Fully Received", value: "complete" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    pending_approval: ["approve", "cancel"],
    approved: ["send", "cancel"],
    sent: ["cancel"],
    // "Mark Fully Received" is only offered once the PO already has a
    // partial receipt against it - a PO can't jump straight from
    // sent -> fully_received without passing through partially_received.
    partially_received: ["complete"],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_approval", label: "Pending Approval" },
    { key: "approved", label: "Approved" },
    { key: "sent", label: "Sent" },
    { key: "partially_received", label: "Partially Received" },
    { key: "cancelled", label: "Cancel" },
  ];

  const handleReload = useCallback(() => {
    loadPurchaseOrders(activeListFilters);
  }, [activeListFilters, loadPurchaseOrders]);

  const formatStatusLabel = useCallback((status) => {
    return String(status || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }, []);

  const handleOpenDetailsInNewTab = useCallback((event, row) => {
    event.stopPropagation();
    window.open(
      `/purchase-order-details/${row.id}`,
      "_blank",
      "noopener,noreferrer",
    );
  }, []);

  const handleEditAction = useCallback(
    (event, row) => {
      event.stopPropagation();

      if (row?.canEdit) {
        navigate(`/purchase-order-update/${row.id}`);
        return;
      }

      const disabledReason =
        row?.cannotEditReason ||
        row?.editDisabledReason ||
        row?.editReason ||
        (row?.status
          ? `Editing is allowed only in Draft status. Current status: ${formatStatusLabel(row.status)}.`
          : "This purchase order can no longer be edited.");

      showInfoToast(disabledReason);
    },
    [formatStatusLabel, navigate],
  );

  const [selectedForStatus, setSelectedForStatus] = useState(null);

const PurchaseOrderExpandedRow = useCallback(({ data }) => {
  const detailsUrl = `/purchase-order-details/${data.id}`;
  const items = data?.items || [];
  const primaryItemName = items[0]?.product?.productName || "Product";

  const isFoc =
    data?.isFoc === true ||
    data?.isFoc === 1 ||
    data?.isFoc === "1" ||
    data?.isFoc === "true";
    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Purchase Order Items
            </div>
            <div className="truncate text-xs text-slate-500">
              {data?.code || data?.poNo || "Purchase order"} ? {primaryItemName}
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              {items.length} Item{items.length === 1 ? "" : "s"}
            </div>
            {isFoc && (
                <span className="inline-flex items-center gap-1
                                rounded-full bg-emerald-100
                                px-3 py-1 text-xs font-semibold
                                text-emerald-700
                                dark:bg-emerald-900/40
                                dark:text-emerald-300">
                  <Icon icon="heroicons:gift" />
                  Free of Charge
                </span>
              )}

            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon
                icon="heroicons:arrow-top-right-on-square"
                className="text-sm"
              />
            </a>
          </div>
        </div>

        {/*  TABLE */}
        <div className="overflow-x-auto p-4">
          <table className="min-w-full table-fixed border-collapse text-sm">
            <thead>
              <tr>
                <Th className="w-[140px] max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th className="w-[120px] whitespace-nowrap">Warranty Days</Th>
                <Th className="w-[120px] whitespace-nowrap">Transport</Th>
                <Th className="w-[130px] whitespace-nowrap">Ordered Qty</Th>
                <Th className="w-[130px] whitespace-nowrap">Received Qty</Th>
                <Th className="w-[130px] whitespace-nowrap">Accepted Qty</Th>
                <Th className="w-[130px] whitespace-nowrap">Rejected Qty</Th>
                <Th className="w-[130px] whitespace-nowrap">Invoiced Qty</Th>
                <Th className="w-[130px] whitespace-nowrap">Pending Qty</Th>
                {isFoc && (
                      <Th className="w-[120px] whitespace-nowrap text-center">
                        FOC Type
                      </Th>
                    )}
                <Th className="w-[140px] whitespace-nowrap text-right">
                  Unit Price
                </Th>
                <Th className="w-[110px] whitespace-nowrap text-right">
                  Discount
                </Th>
                <Th className="w-[130px] whitespace-nowrap text-right">
                  Tax
                </Th>
                <Th className="w-[130px] whitespace-nowrap text-right">
                  VAT
                </Th>
                <Th className="w-[160px] whitespace-nowrap text-right">
                  Total Amount
                </Th>
              </tr>
            </thead>

            <tbody>
              {/* EMPTY */}
              {items.length === 0 && (
                <tr>
                  <Td
                    colSpan={isFoc ? 16 : 15}
                    className="py-4 text-center text-slate-400"
                  >
                    No Purchase Order items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {items.map((item, index) => (
                <tr
                  key={
                    item.id ||
                    item.poItemId ||
                    item.product?.id ||
                    item.productId ||
                    `${item.product?.productName || "po-item"}-${index}`
                  }
                  className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                >
                  <Td className="text-left font-medium">
                    <ScmStatusBadge status={item.status} />
                  </Td>
                  <Td className="text-left font-medium">
                    {[
                      item.product?.category?.categoryName ||
                        item.product?.category?.name ||
                        item.category?.name ||
                        item.categoryName ||
                        "Uncategorized",
                      item.product?.subCategory?.subCategoryName ||
                        item.subCategory?.subCategoryName ||
                        item.subCategoryName ||
                        "Unassigned",
                      item.product?.productName ||
                        item.productName ||
                        "Product",
                      item.product?.productId || item.productId || "-",
                    ].join("-")}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {item.warrantyDays || "-"}
                  </Td>
                  <Td className="whitespace-nowrap">
                    {item.transportInclude ? "Included" : "Not included"}
                  </Td>
                  <Td className="whitespace-nowrap font-semibold">
                    {formatQtyWithUom(item.quantity, item)}
                  </Td>
                  <Td className="whitespace-nowrap text-sky-700 dark:text-sky-300">
                    {formatQtyWithUom(item.receivedQty, item)}
                  </Td>
                  <Td className="whitespace-nowrap text-emerald-700 dark:text-emerald-300">
                    {formatQtyWithUom(item.acceptedQty, item)}
                  </Td>
                  <Td className="whitespace-nowrap text-rose-700 dark:text-rose-300">
                    {formatQtyWithUom(item.rejectedQty, item)}
                  </Td>
                  <Td className="whitespace-nowrap text-violet-700 dark:text-violet-300">
                    {formatQtyWithUom(item.invoicedQty, item)}
                  </Td>
                  <Td className="whitespace-nowrap text-amber-700 dark:text-amber-300">
                    {formatQtyWithUom(item.pendingQty, item)}
                  </Td>
                 {isFoc && (
                    <Td className="whitespace-nowrap text-center">
                      <span
                        className="inline-flex items-center rounded-md
                                  bg-emerald-100 px-2 py-1 text-xs
                                  font-semibold text-emerald-700
                                  dark:bg-emerald-900/40
                                  dark:text-emerald-300"
                      >
                        {item.focType || "—"}
                      </span>
                    </Td>
                  )}
                  <Td className="whitespace-nowrap text-right">
                    {Number(item.unitPrice || 0).toLocaleString()}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    {toNumber(item.discountPercent) > 0
                      ? `${item.discountPercent}%`
                      : toNumber(item.discount) > 0
                      ? Number(item.discount).toLocaleString()
                      : "—"}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    {toNumber(item.taxRate) > 0 || toNumber(item.taxAmount) > 0
                      ? `${item.taxRate || 0}% (${Number(item.taxAmount || 0).toLocaleString()})`
                      : "—"}
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    {toNumber(item.vatRate) > 0 || toNumber(item.vatAmount) > 0
                      ? `${item.vatRate || 0}% (${Number(item.vatAmount || 0).toLocaleString()})`
                      : "—"}
                  </Td>
                  <Td className="whitespace-nowrap text-right font-semibold">
                    {Number(item.totalAmount || 0).toLocaleString()}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* FINANCIAL SUMMARY */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-2 border-t border-slate-200 px-4 py-3 text-xs sm:grid-cols-3 lg:grid-cols-4 dark:border-slate-700">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Subtotal</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(data.subtotal ?? data.totals?.subtotal, data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">PO Discount %</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {toNumber(data.discountPercent)}%
              {toNumber(data.discountPercent) > 0 && (
                <span className="ml-1 font-normal text-slate-400">
                  (-{formatCurrency(getPoDiscountFromPercent(data), data.currency)})
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">PO Discount</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(data.discountAmount, data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Freight Charges</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(data.freightCharges, data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Delivery Expense</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(data.deliveryExpense, data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Other Charges</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(data.otherCharges, data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Additional Expense</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(data.additionalExpense, data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total VAT</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(sumItemVat(data), data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total Tax</div>
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              {formatCurrency(getPoTotalTax(data), data.currency)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Grand Total</div>
            <div className="text-sm font-bold text-slate-900 dark:text-slate-50">
              {formatCurrency(getPoGrandTotal(data), data.currency)}
            </div>
          </div>
        </div>
      </div>
    );
  }, []);

  const columns = useMemo(() => {
    if (!user) return [];
    return [
      {
        name: "#",
        selector: (_, index) => (page - 1) * perPage + index + 1,
        width: "60px",
        sortable: false,
        hide: "sm",
      },
      {
        name: "Status ",
        selector: (row) => `${row.status || ""}`,
        sortable: true,
        width: "150px",
        cell: (row) => (
          <div className="flex flex-col items-start gap-2 py-2 text-left text-xs">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setSelectedForStatus({ action: "status", data: row });
              }}
              className="inline-flex cursor-pointer border-0 bg-transparent p-0 transition-opacity hover:opacity-80"
              title="Update status"
            >
              <ScmStatusBadge status={row.status} />
            </button>
          </div>
        ),
      },
      {
        name: "Purchase Order",
        selector: (row) => row.code || row.poNo,
        sortable: true,
        grow: 1.35,
        minWidth: "240px",
        cell: (row) => {
          const source = getPoSourceLabel(row);

          return (
            <div className="min-w-0 py-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
              {/* Header row */}
              <div className="flex flex-wrap items-center gap-2">
                {printView.renderIdentifierButton(
                  { ...row, code: row.code || row.poNo },
                  "text-sm font-black text-sky-700 hover:text-sky-900 hover:underline dark:text-sky-300 dark:hover:text-sky-100",
                )}

                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${source.color}`}
                >
                  {source.label}
                </span>
              </div>

              {row.prNo && (
                <div className="truncate text-slate-700 dark:text-slate-200">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                    PR:
                  </span>{" "}
                  {row.prNo}
                </div>
              )}

              {/* Vendor */}
              <div className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                {row.vendorName || row.vendor?.name || "No vendor"}
              </div>

              {/* PO Concern Person */}
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Concern:
                </span>{" "}
                {row.concernPerson?.name
                  ? `${row.concernPerson.name}${row.concernPerson.empId ? ` (${row.concernPerson.empId})` : ""}`
                  : "—"}
              </div>

              {/* Created date */}
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Created:
                </span>{" "}
                {formatDateValue(row.createdAt, true)}
              </div>

              {/* Expected date */}
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Expected:
                </span>{" "}
                {formatDateValue(row.expectedDelivery)}
              </div>
            </div>
          );
        },
      },
      {
        name: "Associated Items",
        selector: (row) => {
          const items = Array.isArray(row.items) ? row.items : [];
          return items
            .map(
              (item) =>
                item?.product?.productName ||
                item?.productName ||
                item?.product?.name ||
                "",
            )
            .filter(Boolean)
            .join(" | ")
            .toLowerCase();
        },
        sortable: true,
        grow: 2.8,
        minWidth: "460px",
        cell: (row) => {
          const loadedItems = groupPoItemsByProduct(
            Array.isArray(row.items) ? row.items : [],
          );
          const categoryColors = {
            Electronics: "text-yellow-700 dark:text-yellow-300",
            Hardware: "text-yellow-700 dark:text-yellow-300",
            Software: "text-yellow-700 dark:text-yellow-300",
            Supplies: "text-yellow-700 dark:text-yellow-300",
            Services: "text-yellow-700 dark:text-yellow-300",
            Uncategorized: "text-yellow-700 dark:text-yellow-300",
          };

          const getCategoryColor = (catName) => {
            return categoryColors[catName] || categoryColors["Uncategorized"];
          };

          return (
            <div className="flex min-w-0 flex-col py-2 text-xs leading-6 text-slate-700 dark:text-slate-200">
              <div className="max-h-[80px] flex-1 space-y-0.5 overflow-y-auto pr-1">
                {loadedItems.length ? (
                  loadedItems.map((item, index) => {
                    const catName =
                      item?.product?.category?.categoryName ||
                      item?.product?.category?.name ||
                      item?.category?.name ||
                      item?.categoryName ||
                      "Uncategorized";
                    return (
                      <div
                        key={
                          item.id ||
                          item.poItemId ||
                          `${item.product?.productId || item.productId || "item"}-${index}`
                        }
                        className="flex items-start gap-2 text-left"
                      >
                        <span
                          className={`flex-shrink-0 whitespace-nowrap text-[11px] font-extrabold tracking-[0.02em] ${getCategoryColor(catName)}`}
                        >
                          {catName}
                        </span>
                        <span className="truncate text-slate-700 dark:text-slate-200">
                          {item.product?.productName ||
                            item.productName ||
                            "Product"}{" "}
                          | {Number(item.quantity || 0).toLocaleString()}{" "}
                          {formatUomLabel(item, "")}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-slate-600 dark:text-slate-400">
                    No order items loaded
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        name: "PO Receive %",
        selector: (row) => getPoReceivedProgress(row).percentage,
        sortable: true,
        width: "155px",
        cell: (row) => {
          const { orderedQty, receivedQty, percentage, uom } =
            getPoReceivedProgress(row);
          const progressWidth = Math.min(Math.max(percentage, 0), 100);

          return (
            <div className="w-full py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-emerald-700 dark:text-emerald-300">
                  {percentage.toFixed(2)}%
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {receivedQty.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                  {" / "}
                  {orderedQty.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                  {uom ? ` ${uom}` : ""}
                </span>
              </div>

              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${progressWidth}%` }}
                />
              </div>
            </div>
          );
        },
      },
      {
  name: "Delivery Schedule / Project",
  sortable: false,
  grow: 1.8,
  minWidth: "320px",
  cell: (row) => (
    <div className="w-full py-2 text-xs">
      {/* Delivery Schedules */}
      <div className="space-y-1">
        {row.deliverySchedules?.length > 0 ? (
          row.deliverySchedules.map((schedule, index) => (
            <div
              key={`${schedule.poItemId}-${schedule.sectorId}-${index}`}
              className="text-slate-700 dark:text-slate-200"
            >
              <ScmSectorBadge
                name={
                  schedule.sector || {
                    name: schedule.sectorName,
                    id: schedule.sectorId,
                  }
                }
              />

              {" - "}

              <span>
                {schedule.poItem?.product?.productName ||
                  schedule.poItem?.productName ||
                  schedule.product?.productName ||
                  (schedule.poItemId
                    ? `Item #${schedule.poItemId}`
                    : "Item")}
              </span>

              {" - "}

              <span>
                {schedule.scheduledDate
                  ? toDateOnly(schedule.scheduledDate)
                  : "No Date"}
              </span>

              {" - "}

              <span>
                Qty: {Number(schedule.scheduledQty || 0)}
              </span>
            </div>
          ))
        ) : row.sector?.name || row.sector?.id ? (
          // No per-item delivery schedule - the PO ships to a single
          // sector instead, so show that sector directly rather than a
          // bare "No delivery schedule" (which was hiding it entirely).
          <div className="flex flex-wrap items-center gap-2 text-slate-700 dark:text-slate-200">
            <ScmSectorBadge name={row.sector} />
            <span className="text-slate-500 dark:text-slate-400">
              (single delivery sector)
            </span>
          </div>
        ) : (
          <div className="text-slate-500">
            No delivery schedule
          </div>
        )}
      </div>

      
      {/* Company */}
        <div className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="font-semibold">Company:</span>{" "}
          {row.company?.nameEn ||
            row.company?.name ||
            row.companyName ||
            "No Company"}
        </div>

        {/* Project */}
        <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
          <span className="font-semibold">Project:</span>{" "}
          {row.project?.projectName ||
            row.project?.name ||
            row.projectCode ||
            "No Project"}
        </div>

      {/* Financial breakdown */}
      <div className="mt-2 space-y-0.5 border-t border-slate-200 pt-1 text-[11px] text-slate-600 dark:border-slate-700 dark:text-slate-400">
        <div className="flex items-center justify-between">
          <span>Subtotal:</span>
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {formatCurrency(row.subtotal ?? row.totals?.subtotal, row.currency)}
          </span>
        </div>
        {toNumber(row.discountPercent) > 0 && (
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
            <span>PO Discount ({row.discountPercent}%):</span>
            <span className="font-semibold">-{formatCurrency(getPoDiscountFromPercent(row), row.currency)}</span>
          </div>
        )}
        {toNumber(row.discountAmount) > 0 && (
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
            <span>PO Discount:</span>
            <span className="font-semibold">-{formatCurrency(row.discountAmount, row.currency)}</span>
          </div>
        )}
        {(getPoTotalTax(row) > 0 || sumItemVat(row) > 0) && (
          <div className="flex items-center justify-between">
            <span>Tax / VAT:</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {formatCurrency(getPoTotalTax(row) + sumItemVat(row), row.currency)}
            </span>
          </div>
        )}
      </div>

      {/* Total */}
      <div className="mt-1 flex items-center justify-between font-bold text-slate-800 dark:text-slate-100">
        <span>Total Value:</span>
        <span>{formatCurrency(getPoGrandTotal(row), row.currency)}</span>
      </div>
    </div>
  ),
},
      {
        name: "Approval",
        selector: (row) => row.currentApprovalStep || row.creator?.name || "",
        sortable: false,
        grow: 1.15,
        minWidth: "240px",
        cell: (row) => (
          <div className="py-2 text-left text-xs leading-6 text-slate-600 dark:text-slate-300">
            <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
              {row.currentApprovalStep || "Draft / no pending approver"}
            </div>
            <div className="truncate">
              Approver:{" "}
              {row.approver?.name ||
                row.submitter?.name ||
                "Pending assignment"}
            </div>
          </div>
        ),
      },
      {
  id: "attribution",
  name: "Attribution",
  sortable: false,
  grow: 1,
  minWidth: "170px",
  cell: (row) => (
    <div className="flex flex-col gap-0.5 py-1">
      <div className="text-[10px] leading-tight">
        <span className="font-semibold text-slate-500 dark:text-slate-400">
          Concern:{" "}
        </span>
        <span className="font-medium text-slate-800 dark:text-slate-100">
          {row.concernPerson?.name
            ? `${row.concernPerson.name}${
                row.concernPerson.empId ? ` (${row.concernPerson.empId})` : ""
              }`
            : "—"}
        </span>
      </div>
      <ScmAttributionCell record={row} />
    </div>
  ),
},
      {
        name: "Actions",
        cell: (row) => (
          <div className="flex items-center gap-1">
            <Renderer permissions={[permissions.purchaseOrder.read]}>
              <button
                type="button"
                onClick={(event) => handleOpenDetailsInNewTab(event, row)}
                className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
                title="View"
              >
                <Icon icon="heroicons:eye" className="text-base" />
              </button>
            </Renderer>
            <Renderer permissions={[permissions.purchaseOrder.update]}>
              <button
                type="button"
                onClick={(event) => handleEditAction(event, row)}
                className={`rounded-md p-2 font-semibold shadow-sm transition-all ${
                  row.canEdit
                    ? "bg-amber-100 text-amber-700 hover:bg-amber-600 hover:text-white"
                    : "cursor-not-allowed bg-gray-100 text-gray-400 opacity-50"
                }`}
                title={row.canEdit ? "Edit" : "Edit unavailable"}
                aria-disabled={!row.canEdit}
              >
                <Icon icon="heroicons:pencil-square" className="text-base" />
              </button>
            </Renderer>
            {row.canEdit && canDelete && (
              <button
                onClick={() => handleDelete(row)}
                className="rounded-md bg-red-100 p-2 font-semibold text-red-600 shadow-sm transition-all hover:bg-red-600 hover:text-white"
                title="Delete"
              >
                <Icon icon="heroicons:trash" className="text-base" />
              </button>
            )}
          </div>
        ),
        width: "120px",
        center: true,
      },
    ];
  }, [
    canDelete,
    handleDelete,
    handleEditAction,
    handleOpenDetailsInNewTab,
    page,
    perPage,
    printView.renderIdentifierButton,
  ]);

  //  useEffect(() => {
  //   const key = getScmColumnVisibilityStorageKey("purchase-order");

  //   const stored = localStorage.getItem(key);

  //   if (!stored) return;

  //   try {
  //     const parsed = JSON.parse(stored);

  //     const validIds = new Set(columns.map(c => c.id));

  //     const stillValid = (parsed.visibleColumnIds || []).filter(id => validIds.has(id));

  //     if (stillValid.length === 0) {
  //       localStorage.removeItem(key); // ?? reset corrupted visibility
  //     }
  //   } catch {
  //     localStorage.removeItem(key);
  //   }
  // }, [columns]);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Purchase order access required"
        message="This account does not have purchase-order read permission, so the live purchase-order workspace is hidden."
      />
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title="Purchase Orders"
        subtitle={`Manage procurement orders from approved requests${meta.total ? `  ${meta.total} total` : ""}`}
      >
        <div className="flex gap-2">
          {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
            <ScmActionButton
              icon={
                printView.showPrintView
                  ? "heroicons:table-cells"
                  : "heroicons:printer"
              }
              label={printView.showPrintView ? "Back to Table" : "Print Report"}
              variant="success"
              onClick={printView.toggleSummaryView}
            />
          )}

          <Renderer permissions={[permissions.purchaseOrder.create]}>
            <ScmActionButton
              icon="heroicons:plus"
              label="New PO"
              variant="info"
              onClick={() => navigate("/purchase-order-create")}
            />
          </Renderer>
        </div>
      </ScmPageHeader>

      {/* Conditional Rendering: PDF Viewer vs Table */}
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="purchase_order_summary_report"
          rows={resolvePrintRows(printView, visiblePurchaseOrders)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : visiblePurchaseOrders,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          {error && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 p-3 dark:border-red-800 dark:from-red-950/40 dark:to-rose-950/40">
              <div className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-red-100 dark:bg-red-900/50">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  className="h-3.5 w-3.5 text-red-600 dark:text-red-400"
                >
                  <path
                    fillRule="evenodd"
                    d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 5a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 5zm0 9a1 1 0 100-2 1 1 0 000 2z"
                    clipRule="evenodd"
                  />
                </svg>
              </div>
              <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}

          {workspaceError && (
            <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800/70 dark:bg-amber-950/30">
              <Icon
                icon="heroicons:exclamation-triangle"
                className="mt-0.5 text-base text-amber-600 dark:text-amber-300"
              />
              <p className="text-xs text-amber-700 dark:text-amber-200">
                {workspaceError}
              </p>
            </div>
          )}

          <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
              <div className="space-y-2">
                <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  Order control
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    Purchase order workspace
                  </h3>
                  <span
                    title={
                      scope.enforced
                        ? "Company, sector, and project visibility are being trimmed by row-level scope."
                        : "No row-level restriction is trimming the current list view."
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200"
                  >
                    <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                      Scope
                    </span>
                    {activeScopeLabel}
                  </span>
                  <span
                    title={
                      filters.vendorId
                        ? "Vendor scope is narrowed for this list."
                        : "All visible vendors are currently included."
                    }
                    className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-600 dark:border-slate-700/80 dark:bg-slate-950/40 dark:text-slate-200"
                  >
                    <span className="text-[10px] uppercase tracking-[0.18em] text-slate-400 dark:text-slate-500">
                      Filters
                    </span>
                    {activeFilterCount} active
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {statCards.map((card) => (
                <Tooltip
                  key={card.label}
                  content={card.tooltip}
                  theme="dark"
                  animation="shift-away"
                  placement="top"
                >
                  <div className="overflow-hidden rounded-[22px] border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-slate-700/80 dark:bg-slate-950/40">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[10px] font-bold uppercase tracking-widest text-slate-400 dark:text-slate-500">
                          {card.label}
                        </p>
                        <p className="mt-1 truncate text-lg font-black leading-tight text-slate-800 dark:text-slate-100">
                          {card.value}
                        </p>
                      </div>
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}
                      >
                        {card.icon}
                      </div>
                    </div>
                  </div>
                </Tooltip>
              ))}
            </div>
          </section>

          <div className="space-y-6">
            <div className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmFilterBar
                title={
                  <span className="grid grid-cols-5 gap-4">
                    Purchase Order Filters
                    <InfoTooltip content="All filter dropdowns are hydrated from one workspace payload. Server filtering is only applied when you click Search." />
                  </span>
                }
                onSearch={handleSearch}
                onReset={handleReset}
                onSync={handleFilterSync}
                syncing={
                  filterSyncing ||
                  workspaceLoading ||
                  rowAccessStatus === "loading"
                }
              >
                <div className="sm:col-span-1">
                  <LabelField htmlFor="vendorId">Vendor</LabelField>
                  <SearchableSelect
                    id="vendorId"
                    name="vendorId"
                    placeholder="All Vendors"
                    value={filters.vendorId}
                    options={vendorOptions}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                  />
                </div>

                <div>
                  <LabelField htmlFor="sectorId">Sector</LabelField>
                  <SearchableSelect
                    id="sectorId"
                    name="sectorId"
                    placeholder={allSectorsPlaceholderLabel(user)}
                    value={filters.sectorId}
                    options={sectorOptions}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                  />
                </div>

                <div>
                  <LabelField htmlFor="categoryId">Category</LabelField>
                  <SearchableSelect
                    id="categoryId"
                    name="categoryId"
                    placeholder="All Categories"
                    value={filters.categoryId}
                    options={categoryOptions}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                  />
                </div>

                <div>
                  <LabelField htmlFor="subCategoryId">Sub Category</LabelField>
                  <SearchableSelect
                    id="subCategoryId"
                    name="subCategoryId"
                    placeholder="All Sub Categories"
                    value={filters.subCategoryId}
                    options={subCategoryOptions}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                  />
                </div>
                <div>
                  <LabelField htmlFor="productId">Product</LabelField>
                  <SearchableSelect
                    id="productId"
                    name="productId"
                    placeholder={
                      workspaceLoading ? "Loading products..." : "All Products"
                    }
                    value={filters.productId}
                    options={productOptions}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                  />
                </div>
                <div>
                  <LabelField htmlFor="search">Search</LabelField>
                  <InputField
                    id="search"
                    name="search"
                    placeholder="Code, vendor, quotation ref, product..."
                    value={filters.search}
                    onChange={handleFilterChange}
                    className="col-span-2"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-1">
                    <LabelField htmlFor="status" className="mb-0">
                      Status
                    </LabelField>
                    <InfoTooltip
                      content={
                        <>
                          <div className="mb-2 font-semibold">Status Guide</div>

                          <div className="max-h-72 overflow-y-auto">
                            <ul className="space-y-1 text-xs leading-5">
                              <li>
                                <strong>Draft</strong> Record is created but
                                not yet submitted for approval.
                              </li>

                              <li>
                                <strong>Pending Approval</strong> Record is
                                waiting for approval from the authorized
                                level(s).
                              </li>

                              <li>
                                <strong>Approved</strong> Record has been
                                fully approved and is ready for next action.
                              </li>

                              <li>
                                <strong>Sent</strong> Record has been sent to
                                vendors/suppliers for processing or quotation.
                              </li>

                              <li>
                                <strong>Partially Received</strong> Some
                                items/quantities have been received but not
                                fully completed.
                              </li>
                              <li>
                                <strong>Fully Received</strong> Full
                                items/quantities have been received and 
                                fully completed.
                              </li>
                              <li>
                                <strong>Invoiced</strong> Record has been
                                Invoiced and ready for payment.
                              </li>

                              <li>
                                <strong>Closed</strong> Record has been
                                Closed and is no longer active.
                              </li>
                              <li>
                                <strong>Cancelled</strong> Record has been
                                cancelled and is no longer active.
                              </li>
                            </ul>
                          </div>
                        </>
                      }
                    />
                  </div>
                  <SearchableSelect
                    id="status"
                    name="status"
                    placeholder="All Statuses"
                    value={filters.status}
                    options={statusOptions}
                    onChange={handleFilterChange}
                    className="col-span-2"
                  />
                </div>

                <div className="sm:col-span-1">
                  <LabelField>Date Range Type</LabelField>
                  <div className="inline-flex h-[30px] w-full items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950/40">
                    {[
                      { label: "Delivery Date", value: "expected" },
                      { label: "Created Date", value: "created" },
                    ].map((option) => {
                      const active = filters.dateRangeType === option.value;

                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() =>
                            handleFilterChange({
                              target: {
                                name: "dateRangeType",
                                value: option.value,
                              },
                            })
                          }
                          className={`h-full flex-1 rounded-md px-3 transition ${
                            active
                              ? "bg-slate-900 text-white shadow-sm dark:bg-slate-100 dark:text-slate-950"
                              : "text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <ScmDateRangeFields
                  startDate={filters.startDate}
                  endDate={filters.endDate}
                  onStartDateChange={(value) =>
                    handleFilterChange({ target: { name: "startDate", value } })
                  }
                  onEndDateChange={(value) =>
                    handleFilterChange({ target: { name: "endDate", value } })
                  }
                  startDateLabel={
                    filters.dateRangeType === "created"
                      ? "Created From"
                      : "Expected From"
                  }
                  endDateLabel={
                    filters.dateRangeType === "created"
                      ? "Created To"
                      : "Expected To"
                  }
                  startDateId="purchase-order-start-date"
                  endDateId="purchase-order-end-date"
                  className="col-span-2"
                />
              </ScmFilterBar>
            </div>

            <section className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmDataTable
                tableKey="purchase-orders-index-v2"
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Purchase Order List
                    <InfoTooltip content="Use the chevron on any row to preview ordered items inline. Use the View action to open full details in a new browser tab. Refreshing re-fetches from the server using the active filters." />
                  </span>
                }
                columns={columns}
                data={visiblePurchaseOrders}
                loading={loading}
                paginationServer

                paginationDefaultPage={page}
                paginationTotalRows={totalRows}
                onChangePage={(p) => setPage(p)}
                onChangeRowsPerPage={(newPerPage, newPage) => {
                  setPerPage(newPerPage);
                  setPage(newPage);
                }}
                paginationPerPage={perPage}
                onSync={() => loadPurchaseOrders(activeListFilters)}
                syncing={loading}
                expandableRows
                expandableRowsComponent={PurchaseOrderExpandedRow}
              />
            </section>
          </div>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={purchaseOrderService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              steps={steps}
              rules={TRANSITION_RULES}
              onSuccess={handleReload}
              title="Update Status"
              workflowKind="purchase-order"
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="purchase_order_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}