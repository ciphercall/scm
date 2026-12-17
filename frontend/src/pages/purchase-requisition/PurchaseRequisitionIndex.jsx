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
  ScmPriorityBadge,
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
import PurchaseRequisitionService from "@/services/PurchaseRequisitionService";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import { filterSectorOptionsByAccess, resolveAccessibleSectorIdSet } from "@/utils/scmSectorAccess";
import { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import { showErrorToast, showInfoToast } from "@/utils/sweetAlertToast";
import {
  aggregateSectorRefsForProduct,
  groupExpandedItemsByProduct,
  groupRequestedItemsByCategory,
  renderSourceRequestLine,
} from "@/utils/purchaseRequisitionDisplay";
import { allSectorsForForms } from "@/utils/scmLocation";
import { formatUomLabel } from "@/utils/uomUtils";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import { toDateOnly, toDateTime } from "@/utils/dateOnly";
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
import PriorityUpdateForm from "@/components/common/PriorityUpdateForm";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";
import useSidebar from "@/hooks/useSidebar";

const categoryHeaderColors = {
  Electronics: "text-yellow-700 dark:text-yellow-300",
  Hardware: "text-yellow-700 dark:text-yellow-300",
  Software: "text-yellow-700 dark:text-yellow-300",
  Supplies: "text-yellow-700 dark:text-yellow-300",
  Services: "text-yellow-700 dark:text-yellow-300",
  Uncategorized: "text-yellow-700 dark:text-yellow-300",
};

function getCategoryHeaderColor(catName) {
  return categoryHeaderColors[catName] || categoryHeaderColors.Uncategorized;
}

function resolvePurchaseRequisitionErrorMessage(error, service) {
  const validationErrors = error?.response?.data?.errors;
  if (validationErrors && typeof validationErrors === "object") {
    const first = Object.values(validationErrors).flat()[0];
    if (first) {
      return String(first);
    }
  }

  return (
    service?.getErrorMessage?.(error) ||
    error?.response?.data?.message ||
    "Operation failed"
  );
}

const statusOptions = [
  { label: "Draft", value: "draft" },
  { label: "Transfer", value: "transfer" },
  { label: "Submitted", value: "submitted" },
  { label: "Approved", value: "approved" },
  { label: "RFQ Created", value: "rfq_created" },
  { label: "PO Created", value: "po_created" },
  { label: "Partially Ordered", value: "partially_ordered" },
  { label: "Fully Ordered", value: "fully_ordered" },
  { label: "Closed", value: "closed" },
  { label: "Rejected", value: "rejected" },
  { label: "Cancelled", value: "cancelled" },
];

const priorityOptions = [
  { label: "Low", value: "low" },
  { label: "Medium", value: "medium" },
  { label: "High", value: "high" },
  { label: "Urgent", value: "urgent" },
];

const FILTER_SELECTOR_LIMIT = 250;
const EMPTY_SUMMARY = {
  totalMatchingRows: 0,
  totalEstimatedAmount: 0,
  urgentCount: 0,
  overdueCount: 0,
  statusCounts: {},
  priorityCounts: {},
  recentRequests: [],
};

const DEFAULT_FILTERS = {
  productId: "",
  search: "",
  status: "",
  priority: "",
  categoryIds: [],
  subCategoryId: "",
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
};

const SECTOR_COUNT_TONES = {
  amber:
    "bg-amber-500/10 text-amber-600 dark:text-amber-500 border border-amber-500/20 hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer",
  emerald:
    "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 hover:border-emerald-400 hover:bg-emerald-500/20 cursor-pointer",
};

function SectorStatusCountCell({ count = 0, tone = "amber", onClick }) {
  const active = Number(count) > 0;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!active}
      title={active ? "Go to requisition in the main table" : undefined}
      className={`flex items-center justify-center rounded py-1 font-bold transition ${
        active
          ? SECTOR_COUNT_TONES[tone]
          : "bg-slate-100 text-slate-400 border border-slate-200 cursor-default dark:bg-slate-800/40 dark:text-slate-600 dark:border-slate-800"
      }`}
    >
      {count}
    </button>
  );
}

function formatDateValue(value, includeTime = false) {
  return includeTime ? toDateTime(value) : toDateOnly(value);
}

function getItemCategoryName(item = {}) {
  return String(
    item?.product?.category?.name ||
      item?.category?.name ||
      item?.categoryName ||
      item?.product?.categoryName ||
      "",
  ).trim();
}

function getRequestCategories(row = {}) {
  return Array.from(
    new Set(
      (Array.isArray(row?.items) ? row.items : [])
        .map((item) => getItemCategoryName(item))
        .filter(Boolean),
    ),
  );
}

function toIdArray(value) {
  const raw = Array.isArray(value) ? value : value ? [value] : [];
  return Array.from(new Set(raw.map((item) => String(item)).filter(Boolean))).sort();
}

function sanitizeFilters(source = {}) {
  return {
    productId: String(source?.productId || ""),
    search: String(source?.search || "").trim(),
    status: String(source?.status || ""),
    priority: String(source?.priority || ""),
    categoryIds: toIdArray(source?.categoryIds),
    subCategoryId: String(source?.subCategoryId || ""),
    sectorId: String(source?.sectorId || ""),
    dateRangeType: source?.dateRangeType === "created" ? "created" : "required",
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

function filterRequestsByScope(requests = [], scope) {
  // Purchase Requisition list intentionally has no sector-level restriction —
  // any user with read access sees every requisition regardless of their
  // sector assignment. Company/project scoping (if ever enforced) still
  // applies below.
  return requests.filter((request) => {
    const companyId = Number(request?.company?.id);
    const projectId = Number(request?.project?.id);

    const companyAllowed =
      !scope.enforced ||
      !scope.companyIds.size ||
      scope.companyIds.has(companyId);
    const projectAllowed =
      !scope.enforced ||
      !scope.projectIds.size ||
      scope.projectIds.has(projectId);

    return companyAllowed && projectAllowed;
  });
}

export default function PurchaseRequisitionIndex() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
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
  const [requests, setRequests] = useState([]);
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
  const [snapshotSectors, setSnapshotSectors] = useState([]);
  const [highlightedPrId, setHighlightedPrId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const { fetchData, allSectorsData, categoryData, subCategoryData, productData } =
    useGlobalData();

  if (!serviceRef.current) {
    serviceRef.current = new PurchaseRequisitionService();
  }

  const purchaseRequisitionService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.purchaseRequisition.read],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.purchaseRequisition.delete],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.purchaseRequisition.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint(
    "purchase_requisition_summary_report",
    {
      canPrint,
      buildListParams: () => ({
        search: activeListFilters.search || undefined,
        status: activeListFilters.status || undefined,
        priority: activeListFilters.priority || undefined,
        categoryIds: activeListFilters.categoryIds.length
          ? activeListFilters.categoryIds.join(",")
          : undefined,
        subCategoryId: activeListFilters.subCategoryId || undefined,
        productId: activeListFilters.productId || undefined,
        sectorId: activeListFilters.sectorId || undefined,
        dateRangeType:
          activeListFilters.startDate || activeListFilters.endDate
            ? activeListFilters.dateRangeType || "created"
            : undefined,
        startDate: activeListFilters.startDate || undefined,
        endDate: activeListFilters.endDate || undefined,
      }),
      fetchListPage: (params) => purchaseRequisitionService.getAll(params),
      applyClientFilter: (rows) => filterRequestsByScope(rows, scope),
    },
  );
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

  const scopedSectorOptions = useMemo(
    () =>
      filterSectorOptionsByAccess(
        (workspaceFilters.sectors || []).map((sector) =>
          toSelectOption(sector, ["name", "salesPointName"]),
        ),
        user,
        records,
      ),
    [user, records, workspaceFilters.sectors],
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

  useEffect(() => {
    fetchData("allSectors");
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
  }, [fetchData]);

  const handleSyncFilters = async () => {
    setFilterSyncing(true);
    try {
      await Promise.all([
        fetchData("allSectors", { force: true }),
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

  const categoryOptions = useMemo(() => {
    return (categoryData || []).map((category) => ({
      value: String(category.value ?? category.id),
      label: category.label ?? category.name,
    }));
  }, [categoryData]);

  const ALL_CATEGORY_OPTION = { value: "all", label: "All Categories" };

  const categoryFilterOptions = useMemo(
    () => [ALL_CATEGORY_OPTION, ...categoryOptions],
    [categoryOptions],
  );

  // Multi-select handler for the Category filter. SearchableSelect may return
  // the selected options either as its 2nd argument or inside event.target.value,
  // so normalize both shapes. "All Categories" means no category restriction.
  const handleCategoryFilterChange = (event, selectedOptions) => {
    const rawSelected = Array.isArray(selectedOptions)
      ? selectedOptions
      : Array.isArray(event?.target?.value)
        ? event.target.value
        : Array.isArray(event)
          ? event
          : [];

    const selectedValues = Array.from(
      new Set(
        rawSelected
          .map((option) => String(option?.value ?? option ?? ""))
          .filter(Boolean),
      ),
    );

    const hadAllBefore = filters.categoryIds.length === 0;
    const allSelectedNow = selectedValues.includes(ALL_CATEGORY_OPTION.value);
    const specificSelected = selectedValues.filter(
      (value) => value !== ALL_CATEGORY_OPTION.value,
    );

    // If specific categories are already active and the user clicks All, clear
    // the specific list. If All is active and a specific category is clicked,
    // drop All and keep the specific selections.
    const nextCategoryIds =
      allSelectedNow && !hadAllBefore ? [] : specificSelected;

    setFilters((prev) => {
      const subCategoryStillValid =
        !nextCategoryIds.length ||
        !prev.subCategoryId ||
        subCategoryOptions.some(
          (subCategory) =>
            String(subCategory.value) === String(prev.subCategoryId) &&
            nextCategoryIds.includes(String(subCategory.categoryId)),
        );

      return {
        ...prev,
        categoryIds: nextCategoryIds,
        subCategoryId: subCategoryStillValid ? prev.subCategoryId : "",
        // A product outside the newly selected categories must not remain active.
        productId:
          !nextCategoryIds.length ||
          !prev.productId ||
          productOptions.some(
            (product) =>
              String(product.value) === String(prev.productId) &&
              nextCategoryIds.includes(String(product.categoryId)),
          )
            ? prev.productId
            : "",
      };
    });
  };

  const renderCategoryOptionLabel = (option, meta = {}) => {
    // Keep the selected-value chips compact; show checkboxes only in the menu.
    if (meta.context === "value") {
      return option.label;
    }

    const optionValue = String(option?.value ?? "");
    const checked =
      optionValue === ALL_CATEGORY_OPTION.value
        ? filters.categoryIds.length === 0
        : filters.categoryIds.includes(optionValue);

    return (
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={checked}
          readOnly
          tabIndex={-1}
          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600"
        />
        <span>{option.label}</span>
      </div>
    );
  };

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
  //   return (productData || []).map((product) => {
  //     // `value` stays the internal numeric id — that's what the backend
  //     // filter (`productId` query param) actually matches against.
  //     const value = String(product.value ?? product.id);
  //     const productName =
  //       product.label ?? product.name ?? product.productName ?? "Product";
  //     // `productId` here is the human-readable unique product code
  //     // (e.g. "P266416"), distinct from the internal id above.
  //     const productCode = product.productId ?? value;

  //     return {
  //       value,
  //       // Plain-text label kept for react-select's built-in search/filter matching.
  //       label: `${productName}  |  ID: ${productCode}`,
  //       productName,
  //       productIdLabel: productCode,
  //       categoryId: product.categoryId,
  //       subCategoryId: product.subCategoryId,
  //     };
  //   });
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
  if (!filters.categoryIds.length) {
    return subCategoryOptions;
  }
  return subCategoryOptions.filter((item) =>
    filters.categoryIds.includes(String(item.categoryId)),
  );
}, [subCategoryOptions, filters.categoryIds]);

const filteredProducts = useMemo(() => {
  let data = productOptions;

  if (filters.categoryIds.length) {
    data = data.filter((product) =>
      filters.categoryIds.includes(String(product.categoryId)),
    );
  }

  if (filters.subCategoryId) {
    data = data.filter(
      (product) => String(product.subCategoryId) === String(filters.subCategoryId),
    );
  }

  return data;
}, [productOptions, filters.categoryIds, filters.subCategoryId]);

  const sectorOptions = useMemo(() => {
    const baseSectors = allSectorsData?.length ? allSectorsData : snapshotSectors || [];

    return baseSectors
      .filter((sector) => sector && (sector.id || sector.value))
      .map((sector) => {
        const sectorId = String(sector.id || sector.value);
        const sectorName = sector.name || sector.label || `Sector #${sectorId}`;
        // `Name (SectorCode)` — the code is HRM-assigned and read-only.
        const sectorCode = sectorCodeOf(sector);
        const sectorDisplay = sectorLabel({ ...sector, name: sectorName });

        let storeType = "";
        let isMainStore = false;

        const typeLower = String(sector.storeType || "").toLowerCase();
        const nameLower = sectorName.toLowerCase();

        if (
          typeLower === "main store" ||
          typeLower === "main_store" ||
          Boolean(sector.isMainInventory) ||
          nameLower.includes("central office") ||
          nameLower.includes("central store")
        ) {
          storeType = "Main Store";
          isMainStore = true;
        } else if (
          typeLower === "sub store" ||
          typeLower === "sub_store" ||
          nameLower.includes("depot") ||
          sector.isSalesPoint
        ) {
          storeType = "Sub Store";
        }

        return {
          value: sectorId,
          searchLabel: `${sectorName} ${sectorCode} ${storeType}`,
          code: sectorCode,
          label: (
            <div className="flex w-full items-center justify-between gap-2">
              <span className="truncate">{sectorDisplay}</span>
              {storeType && (
                <span
                  className={`inline-block shrink-0 rounded px-1.5 py-[2px] text-[10px] font-bold uppercase tracking-wide ${
                    isMainStore
                      ? "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                  }`}
                >
                  {storeType}
                </span>
              )}
            </div>
          ),
        };
      });
  }, [allSectorsData, snapshotSectors]);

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
      const response = await purchaseRequisitionService.getWorkspace({
        limit: FILTER_SELECTOR_LIMIT,
      });
      setWorkspaceFilters(response?.filters || EMPTY_WORKSPACE_FILTERS);
    } catch (err) {
      setWorkspaceError(
        purchaseRequisitionService.getErrorMessage(
          err,
          "Failed to load purchase requisition workspace",
        ),
      );
      setWorkspaceFilters(EMPTY_WORKSPACE_FILTERS);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [canRead, purchaseRequisitionService]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const activeListFilters = useMemo(
    () => sanitizeFilters(appliedFilters),
    [appliedFilters],
  );

  const visibleRequests = useMemo(
    () => filterRequestsByScope(requests, scope),
    [requests, scope],
  );

  const metrics = useMemo(() => {
    const statusCounts = summary?.statusCounts || {};
    const priorityCounts = summary?.priorityCounts || {};

    return {
      total: Number(
        summary?.totalMatchingRows ??
          meta?.total ??
          totalRows ??
          visibleRequests.length,
      ),
      draft: Number(statusCounts.draft || 0),
      pending: [
        "submitted",
        "pending_approval",
        "pending_sector_approval",
        "pending_procurement_approval",
        "pending_final_approval",
      ].reduce((sum, key) => sum + Number(statusCounts[key] || 0), 0),
      approved: Number(statusCounts.approved || 0),
      urgent:
        Number(priorityCounts.urgent || 0) + Number(priorityCounts.high || 0),
      totalValue: Number(summary?.totalEstimatedAmount || 0),
      overdue: Number(summary?.overdueCount || 0),
    };
  }, [meta?.total, summary, totalRows, visibleRequests.length]);

  const categoryOverview = useMemo(() => {
    const data = summary?.categoryOverview || {};

    return {
      totals: {
        draft: Number(data?.totals?.draft || 0),
        approved: Number(data?.totals?.approved || 0),
      },
      categories: Array.isArray(data?.categories) ? data.categories : [],
    };
  }, [summary]);

  useEffect(
    () => () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    },
    [],
  );

  // Jumps from a sector-card entry to that requisition's row in the main
  // table: resets the filters to just that PR number, scrolls the table into
  // view and flashes the row. The overview itself ignores search/status, so
  // the cards stay intact while the table narrows down.
  const handleSectorEntryClick = useCallback((entry) => {
    if (!entry) {
      return;
    }

    const nextFilters = {
      ...DEFAULT_FILTERS,
      categoryIds: [],
      search: entry.prNo || "",
    };

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    setPage(1);
    setHighlightedPrId(entry.id ?? null);

    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedPrId(null);
    }, 4000);

    requestAnimationFrame(() => {
      const tableElement = document.getElementById(
        "purchase-requisition-main-table",
      );
      if (tableElement) {
        tableElement.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }, []);

    const tableSectionRef = useRef(null);
  const [tableViewportWidth, setTableViewportWidth] = useState(1000);

  useEffect(() => {
    const el = tableSectionRef.current;
    if (!el) return;
    const update = () => setTableViewportWidth(el.clientWidth - 40);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);



  const mainTableRowStyles = useMemo(
    () => [
      {
        when: (row) => row.id === highlightedPrId,
        style: {
          backgroundColor: "rgba(6, 182, 212, 0.14)",
          boxShadow: "inset 3px 0 0 0 #06b6d4",
        },
      },
    ],
    [highlightedPrId],
  );

  const statCards = useMemo(
    () => [
      {
        label: "Total",
        value: metrics.total,
        subtext: `${visibleRequests.length} rows loaded on page ${meta.currentPage || page}`,
        gradient: "from-violet-500 to-purple-600",
        iconBg:
          "bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-300",
        tooltip:
          "Total purchase requisitions loaded from the server for the active filter window.",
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
          "Requisitions saved as draft and not yet submitted for approval.",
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
        tooltip: "Submitted requisitions currently in the approval pipeline.",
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
        tooltip: "Requisitions that have completed the approval workflow.",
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
        label: "High Priority",
        value: metrics.urgent,
        subtext: `${metrics.overdue} overdue against required date`,
        gradient: "from-rose-500 to-pink-600",
        iconBg:
          "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300",
        tooltip:
          "Requisitions flagged as Urgent or High priority that may need fast-tracked processing.",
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
              d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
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
          "Sum of estimated costs across currently loaded purchase requisitions.",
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
    [meta.currentPage, metrics, page, visibleRequests.length],
  );

  const activeFilterCount = Object.entries(filters).filter(([key, value]) => {
    if (key === "dateRangeType") return false;
    if (Array.isArray(value)) return value.length > 0;
    return Boolean(value);
  }).length;
  const activeScopeLabel = scope.enforced
    ? "Scoped access"
    : "Workspace access";

  const loadRequests = useCallback(
    async (activeFilters) => {
      if (!canRead) {
        setRequests([]);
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
          priority: activeFilters.priority || undefined,
          categoryIds: activeFilters.categoryIds.length
            ? activeFilters.categoryIds.join(",")
            : undefined,
          subCategoryId: activeFilters.subCategoryId || undefined,
          productId: activeFilters.productId || undefined,
          sectorId: activeFilters.sectorId || undefined,
          dateRangeType:
            activeFilters.startDate || activeFilters.endDate
              ? activeFilters.dateRangeType || "created"
              : undefined,
          startDate: activeFilters.startDate || undefined,
          endDate: activeFilters.endDate || undefined,
        };
        const response = await purchaseRequisitionService.getAll(query);
        const nextMeta = response.meta || {};

        setRequests(response.items || []);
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
          purchaseRequisitionService.getErrorMessage(
            err,
            "Failed to load purchase requisitions",
          ),
        );
        setRequests([]);
        setSummary(EMPTY_SUMMARY);
        setMeta({});
        setTotalRows(0);
      } finally {
        setLoading(false);
      }
    },
    [canRead, page, perPage, purchaseRequisitionService],
  );

  useEffect(() => {
    loadRequests(activeListFilters);
  }, [activeListFilters, loadRequests]);

  const handleFilterSync = async () => {
    setFilterSyncing(true);

    try {
      await Promise.all([
        reloadRowAccess(),
        loadWorkspace(),
        loadRequests(activeListFilters),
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
    const nextFilters = { ...DEFAULT_FILTERS, categoryIds: [] };

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);

    if (page === 1 && areFiltersEqual(activeListFilters, nextFilters)) {
      loadRequests(nextFilters);
      return;
    }

    setPage(1);
  };

  const handleSearch = () => {
    const nextFilters = sanitizeFilters(filters);

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);

    if (page === 1 && areFiltersEqual(activeListFilters, nextFilters)) {
      loadRequests(nextFilters);
      return;
    }

    setPage(1);
  };

  const handleDelete = useCallback(
    async (record) => {
      if (!window.confirm(`Delete ${record.prNo}?`)) {
        return;
      }

      try {
        await purchaseRequisitionService.delete(record.id);
        toast.success("Purchase requisition deleted");
        await Promise.all([loadWorkspace(), loadRequests(activeListFilters)]);
      } catch (err) {
        toast.error(
          purchaseRequisitionService.getErrorMessage(
            err,
            "Failed to delete purchase requisition",
          ),
        );
      }
    },
    [
      activeListFilters,
      loadRequests,
      loadWorkspace,
      purchaseRequisitionService,
    ],
  );

  // status update handler

  const ACTION_MAP = {
    submit: "submit", // draft -> submitted
    approve: "approve", // pending_x_approval -> approved (or next tier)
    reject: "reject", // any pending state -> rejected
    cancel: "cancel", // draft/submitted -> cancelled
  };
  const STATUS_OPTIONS = [
    { label: "Submit for Approval", value: "submit" },
    { label: "Approve Requisition", value: "approve" },
    { label: "Reject Requisition", value: "reject" },
    { label: "Cancel Requisition", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    transfer: ["submit", "cancel"],
    submitted: ["approve", "reject", "cancel"],
    pending_approval: ["approve", "reject", "cancel"],
    pending_sector_approval: ["approve", "reject", "cancel"],
    pending_procurement_approval: ["approve", "reject", "cancel"],
    pending_final_approval: ["approve", "reject", "cancel"],
    approved: ["cancel"],
    rfq_created: ["cancel"],
    po_created: [],
    partially_ordered: ["cancel"],
    fully_ordered: [],
    rejected: [],
    cancelled: [],
    closed: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "transfer", label: "Transfer" },
    {
      key: "submitted",
      label: "Submit",
      aliases: [
        "pending_approval",
        "pending_sector_approval",
        "pending_procurement_approval",
        "pending_final_approval",
      ],
    },
    {
      key: "decision",
      label: "Approve / Reject",
      aliases: ["approved", "rejected"],
    },
    { key: "cancelled", label: "Cancel" },
  ];

  const handleReload = useCallback(() => {
    loadRequests(activeListFilters);
  }, [activeListFilters, loadRequests]);

  const formatStatusLabel = useCallback((status) => {
    return String(status || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }, []);

  const handleOpenDetailsInNewTab = useCallback((event, row) => {
    event.stopPropagation();
    window.open(
      `/purchase-requisition-details/${row.id}`,
      "_blank",
      "noopener,noreferrer",
    );
  }, []);

const EDITABLE_STATUSES = ["draft", "submitted"];

const handleEditAction = useCallback(
  (event, row) => {
    event.stopPropagation();

    const currentStatus = String(row?.status || "").toLowerCase();
    const isEditable = EDITABLE_STATUSES.includes(currentStatus);

    if (isEditable) {
      navigate(`/purchase-requisition-update/${row.id}`);
      return;
    }

    const disabledReason =
      row?.cannotEditReason ||
      row?.editDisabledReason ||
      row?.editReason ||
      `Editing is allowed only in Draft or Submitted status. Current status: ${formatStatusLabel(row.status)}.`;

    showInfoToast(disabledReason);
  },
  [formatStatusLabel, navigate],
);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [selectedForPriority, setSelectedForPriority] = useState(null);

  const handleStatusUpdateError = useCallback(
    (error, actionKey) => {
      const message = resolvePurchaseRequisitionErrorMessage(
        error,
        purchaseRequisitionService,
      );
      if (actionKey === "cancel") {
        showErrorToast(message);
        return;
      }
      toast.error(message);
    },
    [purchaseRequisitionService],
  );

  // Expandable row

  const PurchaseRequisitionExpandedRow = useCallback(({ data }) => {
    const detailsUrl = `/purchase-requisition-details/${data.id}`;
    const items = data?.items || [];
    const requestRefs = Array.isArray(data?.productRequestReferences)
      ? data.productRequestReferences
      : [];
    // `Name (SectorCode)` — the code is HRM-assigned and read-only.
    const mainSectorName = sectorLabel(
      data?.sector,
      data?.sector?.name || data?.sector?.salesPointName || "Main inventory",
    );
    const productGroups = groupExpandedItemsByProduct(items);
    const primaryItemName =
      productGroups[0]?.standardItems[0]?.product?.productName ||
      productGroups[0]?.excessItems[0]?.product?.productName ||
      "Product";

    return (
       <div
      className="sticky left-0 border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
      style={{ width: tableViewportWidth, maxWidth: "100%" }}
    >
        {/*  HEADER */}
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Purchase Requisition Items
            </div>
            <div className="truncate text-xs text-slate-500">
              {data?.prNo || "Purchase requisition"} • {primaryItemName}
            </div>
            {data?.note ? (
              <div className="mt-1 flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold uppercase tracking-[0.1em] text-slate-500 dark:text-slate-400">
                  Note:
                </span>
                <span className="min-w-0 break-words">{data.note}</span>
              </div>
            ) : null}
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
              {items.length} Item{items.length === 1 ? "" : "s"}
            </div>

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

        <div className="min-w-0 overflow-x-auto p-4">
          <table className="w-full min-w-0 table-fixed border-collapse text-sm">
            <thead>
              <tr>
                <Th className="w-[140px] text-left">Status</Th>

                <Th className="min-w-[280px] text-left">Product</Th>

                <Th className="w-[140px] whitespace-nowrap">
                  Requeste Qty / UOM
                </Th>

                <Th className="w-[170px] whitespace-nowrap text-right">
                  Unit Price
                </Th>

                <Th className="w-[160px] whitespace-nowrap text-right">
                  Total Est. Amount
                </Th>

                <Th className="w-[140px] text-left">Remarks</Th>
              </tr>
            </thead>

            <tbody>
              {/* EMPTY */}
              {items.length === 0 && (
                <tr>
                  <Td colSpan={6} className="py-4 text-center text-slate-400">
                    No Purchase Requisition items found
                  </Td>
                </tr>
              )}

              {productGroups.map((group) => {
                const productId = group.productId;

                // Merge all items
                const allItems = [
                  ...(group.standardItems || []),
                  ...(group.excessItems || []),
                ];

                if (allItems.length === 0) return null;

                // First item
                const firstItem = allItems[0];

                // Product Name
                const productName =
                  firstItem.product?.productName ||
                  firstItem.productName ||
                  "Product";

                // Category
                const categoryName =
                  firstItem.product?.category?.name ||
                  firstItem.category?.name ||
                  firstItem.categoryName ||
                  "Uncategorized";

                // Sub Category
                const subCategoryName =
                  firstItem.product?.subCategory?.subCategoryName ||
                  firstItem.subCategory?.subCategoryName ||
                  firstItem.subCategoryName ||
                  "Unassigned";

                // Product Code
                const productCode =
                  firstItem.product?.productId || firstItem.productId || "-";

                // Total Qty
                const totalQty = allItems.reduce(
                  (sum, item) =>
                    sum + Number(item.requestedQty || item.quantity || 0),
                  0,
                );

                // Total Amount
                const totalAmount = allItems.reduce(
                  (sum, item) =>
                    sum + Number(item.estimatedAmount || item.totalAmount || 0),
                  0,
                );

                // Unit
                const unit = formatUomLabel(firstItem);

                // Unit Price
                const unitPrice = Number(
                  firstItem.estimatedUnitPrice || firstItem.estimatedPrice || 0,
                );

                // Reference prices (attached by the backend per item)
                const lastPoPrice = Number(firstItem.lastPoPrice || 0);

                // Remarks (deduped, joined across items sharing this product)
                const remarksText = Array.from(
                  new Set(
                    allItems
                      .map((item) => (item.remarks || "").trim())
                      .filter(Boolean),
                  ),
                ).join(" | ");

                return (
                  <tr
                    key={`product-group-${productId}`}
                    className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                  >
                    <Td className="text-left font-medium">
                      <ScmStatusBadge status={firstItem.status} />
                    </Td>

                    <Td className="min-w-0 text-left font-medium">
                      <span className="block min-w-0 whitespace-normal break-words">
                        {[
                          categoryName,
                          subCategoryName,
                          productName,
                          productCode,
                        ].join(" - ")}
                      </span>
                    </Td>

                    <Td className="whitespace-nowrap">
                      {totalQty.toLocaleString()} {unit}
                    </Td>

                    <Td className="whitespace-nowrap text-right">
                      <div className="font-medium">
                      Avg. price ৳{unitPrice.toLocaleString()}
                      </div>
                      <div className="mt-0.5 text-[12px] leading-tight text-slate-500 dark:text-slate-400">
                        PO price:{" "}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {lastPoPrice > 0
                            ? `৳${lastPoPrice.toLocaleString()}`
                            : "-"}
                        </span>
                      </div>
                    </Td>

                    <Td className="whitespace-nowrap text-right font-semibold">
                      ৳{totalAmount.toLocaleString()}
                    </Td>

                    <Td className="min-w-0 text-left">
                      <span
                        className="block min-w-0 truncate text-slate-600 dark:text-slate-300"
                        title={remarksText || "N/A"}
                      >
                        {remarksText || "N/A"}
                      </span>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }, [tableViewportWidth ]);

  const columns = useMemo(
    () => [
      {
        name: "#",
        selector: (_, index) => (page - 1) * perPage + index + 1,
        width: "60px",
        sortable: false,
        hide: "sm",
      },
      {
        name: "Status / Priority",
        selector: (row) => `${row.status || ""} ${row.priority || ""}`,
        sortable: true,
        minWidth: "140px",
        grow: 0.6,
        style: { flexShrink: 1 },
        cell: (row) => {
          const isCancelled =
            String(row?.status || "").toLowerCase() === "cancelled";
          const cancelledBy =
            row?.cancelledBy || row?.canceller || row?.updater || null;
          const cancelledByName =
            cancelledBy?.name ||
            cancelledBy?.username ||
            (typeof cancelledBy === "string" ? cancelledBy : "Unknown user");
          const cancelledAt = row?.cancelledAt || row?.updatedAt;

          return (
          <div className="flex min-w-0 flex-col items-start gap-1.5 py-1 text-left text-[10px]">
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
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setSelectedForPriority({ action: "priority", data: row });
              }}
              className="inline-flex cursor-pointer border-0 bg-transparent p-0 transition-opacity hover:opacity-80"
              title="Update priority"
            >
              {row.priority ? (
                <ScmPriorityBadge priority={row.priority} />
              ) : (
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  No priority
                </span>
              )}
            </button>

            {isCancelled && (
              <div
                className="w-full min-w-0 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-1 leading-4 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/30 dark:text-rose-300"
                title={`Cancelled by ${cancelledByName}${
                  cancelledAt
                    ? ` on ${formatDateValue(cancelledAt, true)}`
                    : ""
                }`}
              >
                <div className="truncate font-semibold">
                  Cancelled by: {cancelledByName}
                </div>
                {cancelledAt && (
                  <div className="truncate text-[9px] opacity-80">
                    {formatDateValue(cancelledAt, true)}
                  </div>
                )}
              </div>
            )}
          </div>
          );
        },
      },
      {
        name: "Procurement",
        selector: (row) =>
          Number(
            row.procurementProgressPercentage ?? row.orderedPercentage ?? 0,
          ),
        sortable: true,
        minWidth: "120px",
        grow: 0.6,
        style: { flexShrink: 1, textAlign: "left" },
        cell: (row) => {
          const pct = Number(
            row.procurementProgressPercentage ?? row.orderedPercentage ?? 0,
          );
          const orderedPct = Number(row.orderedPercentage ?? 0);
          const w = Math.min(100, Math.max(0, pct));
          return (
            <div
              className="flex w-full min-w-0 flex-col items-stretch gap-1 py-1 text-left"
              title={`Procurement progress ${pct}% (PO ordered: ${orderedPct}%)`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Requisition utilized
              </div>
              <div className="h-2 w-full min-w-0 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className="h-2 rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${w}%` }}
                />
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {Number.isFinite(pct) ? `${pct.toFixed(0)}%` : "—"}
              </div>
            </div>
          );
        },
      },
      {
        name: "Requisition",
        selector: (row) => row.prNo,
        sortable: true,
        grow: 1.2,
        minWidth: "160px",
        style: { flexShrink: 1 },
        cell: (row) => {
          const isFromRecheck = Boolean(row.isFromRecheck);
          const isFromRequest = !isFromRecheck && Boolean(row.isFromRequests);

          return (
            <div className="min-w-0 py-1 text-[10px] leading-4 text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-2">
                {printView.renderIdentifierButton(
                  { ...row, code: row.prNo },
                  "text-sm font-black text-sky-700 hover:text-sky-900 hover:underline dark:text-sky-300 dark:hover:text-sky-100",
                )}
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  {row.requestType || "requisition"}
                </span>
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] ${
                    isFromRecheck
                      ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300"
                      : isFromRequest
                        ? "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                  }`}
                  title={
                    isFromRecheck
                      ? "Created from recheck (quarantine) line(s)"
                      : isFromRequest
                        ? "Created from approved product request(s)"
                        : "Created directly, not linked to a product request"
                  }
                >
                  {isFromRecheck
                    ? "From Recheck"
                    : isFromRequest
                      ? "From Request"
                      : "Direct"}
                </span>
              </div>
              <div className="mt-1 truncate">
                <ScmSectorBadge name={row.sector} />
              </div>
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Created:
                </span>{" "}
                {formatDateValue(row.createdAt, true)}
              </div>
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Required:
                </span>{" "}
                {formatDateValue(row.requiredDate)}
              </div>
            </div>
          );
        },
      },
      {
        name: "Requested Items",
        selector: (row) => row.totalAmount,
        sortable: true,
        grow: 1.8,
        minWidth: "320px",
        style: { flexShrink: 1 },

        cell: (row) => {
          const loadedItems = Array.isArray(row.items) ? row.items : [];
          const categoryGroups = groupRequestedItemsByCategory(loadedItems);

          // Index items by every id form (numeric id + product code) so the
          // lookup works no matter which one the grouping helper returns.
          const itemByProductKey = new Map();
          loadedItems.forEach((it) => {
            [it?.productId, it?.product?.id, it?.product?.productId]
              .filter((v) => v !== null && v !== undefined && v !== "")
              .forEach((k) => {
                if (!itemByProductKey.has(String(k))) {
                  itemByProductKey.set(String(k), it);
                }
              });
          });

          const findItemForProduct = (product) => {
            const keys = [product?.productId, product?.id, product?.product?.id]
              .filter((v) => v !== null && v !== undefined && v !== "")
              .map(String);

            for (const key of keys) {
              const hit = itemByProductKey.get(key);
              if (hit) return hit;
            }

            // last-resort fallback: match by name
            return loadedItems.find(
              (it) =>
                it?.product?.productName &&
                it.product.productName === (product?.name ?? product?.productName),
            );
          };

          return (
            <div className="flex min-w-0 flex-col py-1 text-[10px] leading-4 text-slate-700 dark:text-slate-200">
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {categoryGroups.length ? (
                  categoryGroups.map(({ categoryName, products }) => (
                    <div key={categoryName} className="space-y-1">
                      <div
                        className={`text-[11px] font-extrabold tracking-[0.02em] ${getCategoryHeaderColor(
                          categoryName,
                        )}`}
                      >
                        {categoryName}
                      </div>

                      <div className="space-y-1.5 pl-2">
                        {products.map((product, index) => {
                          const item = findItemForProduct(product);

                          const sectorStocks = Array.isArray(
                            item?.availableSectorStocks,
                          )
                            ? item.availableSectorStocks.filter(
                                (stock) => Number(stock?.availableQty || 0) > 0,
                              )
                            : [];

                          return (
                            <div
                              key={`${categoryName}-${product.name}-${index}`}
                              className="min-w-0"
                            >
                              {/* Product + requested quantity */}
                              <div
                                className="truncate"
                                title={`${product.name} ${Number(
                                  product.qty,
                                ).toLocaleString()} ${product.unit}`}
                              >
                                <span className="font-semibold text-slate-800 dark:text-slate-100">
                                  {product.name}
                                </span>

                                <span className="ml-1 text-slate-500 dark:text-slate-400">
                                  {Number(product.qty).toLocaleString()}{" "}
                                  {product.unit}
                                </span>
                              </div>

                              {/* Available sector stock */}
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 pl-1">
                                <span className="text-[9px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                                  Available:
                                </span>

                                {sectorStocks.length > 0 ? (
                                  sectorStocks.map((stock) => (
                                    <span
                                      key={`${stock.sectorId}-${stock.availableQty}`}
                                      title={`${stock.sectorName}: ${Number(
                                        stock.availableQty,
                                      ).toLocaleString()} ${stock.unit || product.unit}`}
                                      className="inline-flex items-center rounded-md bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-900/20 dark:text-emerald-300 dark:ring-emerald-800"
                                    >
                                      {stock.sectorName}:{" "}
                                      {Number(stock.availableQty).toLocaleString()}{" "}
                                      {stock.unit || product.unit}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-[9px] font-medium text-slate-400 dark:text-slate-500">
                                    No available stock
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-600 dark:text-slate-400">
                    No requisition items loaded
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        name: "Source Requests",
        selector: (row) => row.productRequestReferences?.length || 0,
        sortable: false,
        grow: 1.2,
        minWidth: "160px",
        style: { flexShrink: 1 },
        cell: (row) => {
          const requestRefs = Array.isArray(row.productRequestReferences)
            ? row.productRequestReferences
            : [];

          if (!requestRefs.length) {
            return (
              <div className="py-1 text-[10px] text-slate-500 dark:text-slate-400">
                —
              </div>
            );
          }

          const isRecheckRow =
            Boolean(row.isFromRecheck) ||
            requestRefs.some((ref) => ref?.recheckId != null);

          return (
            <div className="min-w-0 w-full py-1 text-left text-[10px] leading-4 text-slate-700 dark:text-slate-200">              
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-orange-500 dark:text-orange-400">
                {isRecheckRow ? "From rechecks" : "From product requests"}
              </div>
                <div className="mt-0.5 space-y-1">                
                  {requestRefs.map((ref, refIdx) => {
                  if (ref?.recheckId != null && ref.recheckId !== "") {
                    const recheckLine = [
                      ref.recheckNo || `Recheck #${ref.recheckId}`,
                      ref.sectorName ||
                        (ref.sectorId != null ? `Sector #${ref.sectorId}` : null),
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    return (
                      <div
                        key={`rc-ref-${ref.recheckId}-${ref?.sectorId ?? refIdx}-${refIdx}`}
                        className="break-words whitespace-normal text-[12px] leading-snug text-slate-600 dark:text-slate-400"
                        title={recheckLine}
                      >
                        {recheckLine}
                      </div>
                    );
                  }
                  const { title, line, requestId } =
                    renderSourceRequestLine(ref);
                  return (
                    <div
                      key={`req-ref-${requestId ?? "legacy"}-${ref?.sectorId ?? refIdx}-${refIdx}`}
                      className="break-words whitespace-normal border-b border-slate-100 pb-1 text-[12px] leading-snug text-slate-600 last:border-0 dark:border-slate-800 dark:text-slate-400"
                      title={title}
                    >
                      {line}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        },
      },
      {
        id: "department",
        name: "Department / Project",
        selector: (row) => row.department?.name || "",
        sortable: true,
        grow: 0.8,
        minWidth: "140px",
        style: { flexShrink: 1 },
        cell: (row) => {
          const departmentName =
            row.department?.name ||
            (Array.isArray(row.items)
              ? row.items.find((item) => item?.department?.name)?.department
                  ?.name
              : "") ||
            "No department";

          return (
            <div className="min-w-0 py-1 text-left text-[10px] leading-4 text-slate-700 dark:text-slate-200">
              <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                {departmentName}
              </div>
              <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                {row.project?.projectName ||
                  row.project?.name ||
                  row.project?.projectCode ||
                  row.projectName ||
                  row.projectCode ||
                  "No project"}
              </div>
              <div className="mt-1 truncate border-t border-slate-200/70 pt-1 text-sm font-bold text-slate-800 dark:border-slate-700/70 dark:text-slate-100">
                Estimated Value: ৳
                {Number(row.totalAmount || 0).toLocaleString()}
              </div>
            </div>
          );
        },
      },
      {
        id: "approval",
        name: "Approval",
        selector: (row) => row.currentApprovalStep || row.creator?.name || "",
        sortable: false,
        grow: 0.8,
        minWidth: "140px",
        style: { flexShrink: 1 },
        cell: (row) => (
          <div className="min-w-0 py-1 text-left text-[10px] leading-4 text-slate-600 dark:text-slate-300">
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
        minWidth: "150px",
        cell: (row) => <ScmAttributionCell record={row} />,
      },
      {
  name: "Actions",
  cell: (row) => {
    const isEditable = ["draft", "submitted"].includes(String(row?.status || "").toLowerCase());

    return (
      <div className="flex items-center gap-0.5">
        <Renderer permissions={[permissions.purchaseRequisition.read]}>
          <button
            type="button"
            onClick={(event) => handleOpenDetailsInNewTab(event, row)}
            className="rounded p-1 text-blue-400 transition-colors hover:bg-blue-500/10"
            title="View"
          >
            <Icon icon="heroicons:eye" className="text-base" />
          </button>
        </Renderer>
        
        <Renderer permissions={[permissions.purchaseRequisition.update]}>
          <button
            type="button"
            onClick={(event) => handleEditAction(event, row)}
            className={`rounded p-1 text-amber-400 transition-colors ${
              isEditable
                ? "hover:bg-amber-500/10"
                : "cursor-not-allowed opacity-40"
            }`}
            title={isEditable ? "Edit" : "Edit unavailable"}
            aria-disabled={!isEditable}
          >
            <Icon icon="heroicons:pencil-square" className="text-base" />
          </button>
        </Renderer>
        
        {isEditable && canDelete && (
          <button
            onClick={() => handleDelete(row)}
            className="rounded p-1 text-red-400 transition-colors hover:bg-red-500/10"
            title="Delete"
          >
            <Icon icon="heroicons:trash" className="text-base" />
          </button>
        )}
      </div>
    );
  },
  width: "96px",
  center: true,
},
    ],
    [
      canDelete,
      handleDelete,
      handleEditAction,
      handleOpenDetailsInNewTab,
      page,
      perPage,
      printView.renderIdentifierButton,
    ],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Purchase requisition access required"
        message="This account does not have purchase-requisition read permission, so the live purchase-requisition workspace is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 space-y-5 pb-8">
      <ScmPageHeader
        title="Purchase Requisitions"
        subtitle={`Manage consolidated procurement requests${meta.total ? ` • ${meta.total} total` : ""}`}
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
              variant="secondary"
              onClick={printView.toggleSummaryView}
            />
          )}

          <Renderer permissions={[permissions.purchaseRequisition.create]}>
            <ScmActionButton
              icon="heroicons:plus"
              label="New Requisition"
              variant="info"
              onClick={() => navigate("/purchase-requisition-create")}
            />
          </Renderer>
        </div>
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="purchase_requisition_summary_report"
          rows={resolvePrintRows(printView, visibleRequests)}
          printRecord={printView.generatedPrintRecord}
          orientation={printView.printOrientation}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : visibleRequests,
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
                  Procurement planning
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    Requisition queue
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
                      filters.sectorId
                        ? "Location scope is narrowed for this list."
                        : "All visible locations are currently included."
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

          {/* Category-Wise Requisition Status Section */}
          <section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-800 dark:bg-[#0f172a]">
            <div className="flex flex-col gap-2 border-b border-slate-200/80 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400">
                  Category Overview
                </div>
                <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
                  Category-Wise Requisition Status
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-600 dark:text-amber-500">
                  <span>Total Draft:</span>
                  <span className="text-sm font-bold">
                    {categoryOverview.totals.draft}
                  </span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <span>Total Approved:</span>
                  <span className="text-sm font-bold">
                    {categoryOverview.totals.approved}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
              {categoryOverview.categories.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  {loading
                    ? "Loading sector overview..."
                    : "No draft or approved requisitions found."}
                </div>
              ) : (
                <div className="flex flex-nowrap gap-4">
                  {categoryOverview.categories.map((category) => (
                    <div
                      key={category.categoryKey}
                      className="flex w-[340px] flex-shrink-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 text-slate-800 shadow-sm dark:border-slate-700/60 dark:bg-[#0b1329] dark:text-slate-100 dark:shadow-lg"
                    >
                      <div className="mb-3">
                        <span
                          title={category.categoryName}
                          className="inline-flex max-w-full items-center truncate rounded-full border border-emerald-500/20 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                        >
                          {category.categoryName}
                        </span>
                      </div>

                      <div className="mb-2 grid grid-cols-[1fr_64px_96px] gap-2 border-b border-slate-200 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:text-slate-400">
                        <span>Requisition</span>
                        <span className="text-center text-amber-600 dark:text-amber-500">
                          Draft
                        </span>
                        <span className="text-center text-emerald-600 dark:text-emerald-400">
                          Approved
                        </span>
                      </div>

                      <div className="max-h-[190px] min-h-[80px] space-y-1.5 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
                        {category.entries.map((entry) => (
                          <div
                            key={entry.id}
                            className="grid grid-cols-[1fr_64px_96px] items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs dark:border-slate-800/80 dark:bg-slate-900/60"
                          >
                            <button
                              type="button"
                              onClick={() => handleSectorEntryClick(entry)}
                              title={`Go to ${entry.prNo} in the main table`}
                              className="flex min-w-0 flex-col items-start text-left transition hover:opacity-80"
                            >
                              <span className="w-full truncate font-semibold text-slate-800 dark:text-slate-200">
                                {entry.prNo}
                              </span>
                              <span className="w-full truncate text-[10px] text-slate-500 dark:text-slate-400">
                                {entry.productLabel}
                                {entry.totalQty != null
                                  ? ` • Qty ${Number(entry.totalQty).toLocaleString()}`
                                  : ""}
                              </span>
                            </button>

                            <SectorStatusCountCell
                              count={entry.draftCount}
                              tone="amber"
                              onClick={() => handleSectorEntryClick(entry)}
                            />
                            <SectorStatusCountCell
                              count={entry.approvedCount}
                              tone="emerald"
                              onClick={() => handleSectorEntryClick(entry)}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <div className="min-w-0 space-y-6">
            <div className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmFilterBar
                title={
                  <span className="grid grid-cols-5 gap-4">
                    Purchase Requisition Filters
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
                  <LabelField htmlFor="sectorId">Sector</LabelField>
                  <SearchableSelect
                    id="sectorId"
                    name="sectorId"
                    placeholder="All Sectors"
                    value={filters.sectorId}
                    options={sectorOptions}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                    filterOption={(option, input) =>
                    (option.data.searchLabel || "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
                  />
                </div>

                <div>
                  <LabelField htmlFor="categoryId">Category</LabelField>
                  <SearchableSelect
                    id="categoryId"
                    name="categoryIds"
                    isMultiple
                    placeholder="All Categories"
                    value={
                      filters.categoryIds.length
                        ? filters.categoryIds
                        : [ALL_CATEGORY_OPTION.value]
                    }
                    options={categoryFilterOptions}
                    onChange={handleCategoryFilterChange}
                    formatOptionLabel={renderCategoryOptionLabel}
                    closeMenuOnSelect={false}
                    hideSelectedOptions={false}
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
                    options={filteredSubCategories}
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
                    options={filteredProducts}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                    formatOptionLabel={(option) => (
                      <span className="flex items-center gap-1.5 truncate">
                        <span className="text-slate-800 dark:text-slate-100">
                          {option.productName || option.label}
                        </span>
                        {option.productIdLabel && (
                          <span className="text-sky-600 dark:text-sky-400 font-medium text-xs whitespace-nowrap">
                            ID: {option.productIdLabel}
                          </span>
                        )}
                      </span>
                    )}
                  />
                </div>
                <div>
                  <LabelField htmlFor="search">Search</LabelField>
                  <InputField
                    id="search"
                    name="search"
                    placeholder="Code, reason, company, sector, product..."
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
                     className="z-[9999]"
                      content={
                        <>
                          <div className="-[9999] max-h-72 overflow-y-auto">Status Guide</div>

                          <ul className="space-y-1 text-xs leading-5">
                            <li>
                              <strong>Draft</strong> – Request is being prepared
                              and has not been submitted.
                            </li>

                            <li>
                              <strong>Transfer</strong> – Request is in transfer
                              mode and ready for submission.
                            </li>

                            <li>
                              <strong>Submitted</strong> – Request has been
                              submitted and is awaiting approval.
                            </li>

                            <li>
                              <strong>Pending Approval</strong> – Request is
                              awaiting approval from the assigned approver.
                            </li>

                            <li>
                              <strong>Pending Sector Approval</strong> – Waiting
                              for the Sector authority's approval.
                            </li>

                            <li>
                              <strong>Pending Procurement Approval</strong> –
                              Waiting for the Procurement team's approval.
                            </li>

                            <li>
                              <strong>Pending Final Approval</strong> – Waiting
                              for the final level of approval.
                            </li>

                            <li>
                              <strong>Approved</strong> – Request has been fully
                              approved and is ready for processing.
                            </li>

                            <li>
                              <strong>RFQ Created</strong> – A Request for
                              Quotation (RFQ) has been generated.
                            </li>

                            <li>
                              <strong>Partially Ordered</strong> – Purchase
                              Orders have been created for some requested items.
                            </li>

                            <li>
                              <strong>Fully Ordered / PO Created</strong> –
                              Purchase Orders have been created for all
                              requested items.
                            </li>

                            <li>
                              <strong>Rejected</strong> – The request was
                              rejected during the approval process.
                            </li>

                            <li>
                              <strong>Cancelled</strong> – The request was
                              cancelled before completion.
                            </li>

                            <li>
                              <strong>Closed</strong> – The request has been
                              completed and closed.
                            </li>
                          </ul>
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
                <div>
                  <LabelField htmlFor="priority">Priority</LabelField>
                  <SearchableSelect
                    id="priority"
                    name="priority"
                    placeholder="All Priorities"
                    value={filters.priority}
                    options={priorityOptions}
                    onChange={handleFilterChange}
                    className="col-span-2"
                  />
                </div>
                <div className="sm:col-span-1">
                  <LabelField>Date Range Type</LabelField>
                  <div className="inline-flex h-[30px] w-full items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950/40">
                    {[
                      { label: "Required Date", value: "required" },
                      { label: "Created Date", value: "created" },
                    ].map((option) => {
                      const active = (filters.dateRangeType || "created") === option.value;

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
                      : "Required From"
                  }
                  endDateLabel={
                    filters.dateRangeType === "created"
                      ? "Created To"
                      : "Required To"
                  }
                  startDateId="purchase-requisition-start-date"
                  endDateId="purchase-requisition-end-date"
                  className="col-span-2"
                />
              </ScmFilterBar>
            </div>

            <section
              id="purchase-requisition-main-table"
              ref={tableSectionRef}
              className="min-w-0 rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90"
            >
              <ScmDataTable
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Purchase Requisition List
                    <InfoTooltip content="Use the chevron on any row to preview requisition items inline. Use the View action to open full details in a new browser tab. Refreshing re-fetches from the server using the active filters. Department and Approval are hidden by default so the grid fits the viewport — enable them via Columns if needed." />
                  </span>
                }
                columns={columns}
                data={visibleRequests}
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
                onSync={() => loadRequests(activeListFilters)}
                syncing={loading}
                tableKey="purchase-requisitions-index-v3"
                defaultHiddenColumnIds={["department", "approval"]}
                responsive={false}
                expandableRows
                expandableRowsComponent={PurchaseRequisitionExpandedRow}
                conditionalRowStyles={mainTableRowStyles}
              />
            </section>
          </div>
          <PriorityUpdateForm
            selected={selectedForPriority}
            setSelected={setSelectedForPriority}
            service={purchaseRequisitionService}
            priorityOptions={priorityOptions}
            handleReload={handleReload}
            fields={[
              {
                name: "requiredDate",
                label: "Required Date",
                type: "date",
              },
            ]}
          />

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={purchaseRequisitionService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              steps={steps}
              rules={TRANSITION_RULES}
              onSuccess={handleReload}
              onError={handleStatusUpdateError}
              title="Update Status"
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="purchase_requisition_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}