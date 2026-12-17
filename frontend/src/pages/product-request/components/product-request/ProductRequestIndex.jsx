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
import ProductRequestService from "@/services/ProductRequestService";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import { showInfoToast } from "@/utils/sweetAlertToast";
import { allSectorsForForms } from "@/utils/scmLocation";
import { formatUomLabel } from "@/utils/uomUtils";
import { toDateOnly, toDateTime } from "@/utils/dateOnly";
import { toast } from "react-toastify";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useDocumentPrintView from "@/hooks/useDocumentPrintView";
import Tooltip from "@/components/ui/Tooltip";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import PriorityUpdateForm from "@/components/common/PriorityUpdateForm";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";

const statusOptions = [
  { label: "Draft", value: "draft" },
  // { label: "Submitted", value: "submitted" },
  // { label: "Pending Approval", value: "pending_approval" },
  { label: "Pending  Approval", value: "pending_sector_approval" },
  // {
  //   label: "Pending Procurement Approval",
  //   value: "pending_procurement_approval",
  // },
  // {
  //   label: "Pending Finance Approval",
  //   value: "pending_finance_approval",
  // },
  { label: "Approved", value: "approved" },
  { label: "Acknowledged (procurement)", value: "acknowledged" },
  { label: "Partially fulfilled", value: "partially_fulfilled" },
  { label: "Fulfilled", value: "fulfilled" },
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
  categoryId: "",
  subCategoryId: "",
  sectorId: "",
  toSectorId: "",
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

function formatDateValue(value, includeTime = false) {
  if (!value) {
    return "-";
  }

  return includeTime
    ? toDateTime(value, "MMM D, YYYY h:mm A")
    : toDateOnly(value, "MMM D, YYYY");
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

function sanitizeFilters(source = {}) {
  return {
    productId: String(source?.productId || ""),
    search: String(source?.search || "").trim(),
    status: String(source?.status || ""),
    priority: String(source?.priority || ""),
    categoryId: String(source?.categoryId || ""),
    subCategoryId: String(source?.subCategoryId || ""),
    sectorId: String(source?.sectorId || ""),
    toSectorId: String(source?.toSectorId || ""),
    dateRangeType:
      source?.dateRangeType === "required" ||
      source?.dateRangeType === "created"
        ? source.dateRangeType
        : "created",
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

// function filterOptionsByScope(options = [], allowedIds) {
//   if (!allowedIds.size) {
//     return options;
//   }

//   return options.filter((option) => allowedIds.has(Number(option.value)));
// }

function filterOptionsByScope(options = [], allowedIds) {
  if (!allowedIds || allowedIds.size === 0) {
    return options;
  }

  return options.filter((option) => allowedIds.has(Number(option.value)));
}

function filterRequestsByScope(requests = [], scope) {
  if (!scope.enforced) {
    return requests;
  }

  return requests.filter((request) => {
    const companyId = Number(request?.company?.id);
    const sectorId = Number(request?.sector?.id);
    const toSectorId = Number(request?.toSector?.id);
    const projectId = Number(request?.project?.id);

    const companyAllowed =
      !scope.companyIds.size || scope.companyIds.has(companyId);
    const sectorAllowed =
      !scope.sectorIds.size || scope.sectorIds.has(sectorId);
    const toSectorAllowed =
      !scope.toSectorIds.size || scope.toSectorIds.has(toSectorId);
    const projectAllowed =
      !scope.projectIds.size || scope.projectIds.has(projectId);

    return companyAllowed && sectorAllowed && toSectorAllowed && projectAllowed;
  });
}

export default function ProductRequestIndex() {
  const navigate = useNavigate();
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
    const { fetchData, sectorData, categoryData, subCategoryData, productData } =
      useGlobalData();
    const [snapshotSectors, setSnapshotSectors] = useState([]);
  
  if (!serviceRef.current) {
    serviceRef.current = new ProductRequestService();
  }

  const productRequestService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.productRequest.read],
    user?.permissions || [],
  );
  const canReadUnitPrice = authorizationService.canRender(
    [permissions.productRequest.unitPrice],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.productRequest.delete],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.productRequest.print],
    user?.permissions || [],
  );
  const printView = useDocumentPrintView("product_request_summary_report", {
    canPrint,
  });

  const scope = useMemo(() => {
    const productIds = getScopedIds(records, "product");
    const companyIds = getScopedIds(records, "company");
    const sectorIds = getScopedIds(records, "sector");
    const projectIds = getScopedIds(records, "project");

    return {
      companyIds,
      sectorIds,
      projectIds,
      productIds,
      enforced: rowAccessStatus === "scoped" && !isAdminBypass,
    };
  }, [records, rowAccessStatus, isAdminBypass]);

  const scopedSectorOptions = useMemo(
    () =>
      filterOptionsByScope(
        (workspaceFilters.sectors || []).map((sector) =>
          toSelectOption(sector, ["name", "salesPointName"]),
        ),
        scope.sectorIds,
      ),
    [scope.sectorIds, workspaceFilters.sectors],
  );

  const scopedToSectorOptions = useMemo(
    () =>
      filterOptionsByScope(
        (workspaceFilters.sectors || []).map((sector) =>
          toSelectOption(sector, ["name", "salesPointName"]),
        ),
        scope.toSectorIds,
      ),
    [scope.toSectorIds, workspaceFilters.sectors],
  );

  // const categoryOptions = useMemo(
  //   () =>
  //     (workspaceFilters.categories || []).map((category) =>
  //       toSelectOption(category, ["name", "categoryName"]),
  //     ),
  //   [workspaceFilters.categories],
  // );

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
    
      const productOptions = useMemo(() => {
        return (productData || []).map((product) => ({
          value: String(product.value ?? product.id),
          label: product.label ?? product.name ?? product.productName,
          categoryId: product.categoryId,
          subCategoryId: product.subCategoryId,
        }));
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
    

  // // const subCategoryOptions = useMemo(() => {
  // //   return (workspaceFilters.subCategories || []).map((subCategory) =>
  // //     toSelectOption(subCategory, ["subCategoryName", "name"]),
  // //   );
  // // }, [workspaceFilters.subCategories]);

  // // const productOptions = useMemo(() => {
  // //   const availableProducts = workspaceFilters.products || [];

  //   return filterOptionsByScope(
  //     availableProducts.map((product) =>
  //       toSelectOption(product, ["productName", "label", "productId"]),
  //     ),
  //     scope.productIds,
  //   );
  // }, [scope.productIds, workspaceFilters.products]);


  const formatSectorOptions = (sectors = []) => {
  return sectors
    .filter((sector) => sector && (sector.id || sector.value))
    .map((sector) => {
      const sectorId = String(sector.id || sector.value);
      const sectorName = sector.name || sector.label || `Sector #${sectorId}`;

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
        searchLabel: `${sectorName} ${storeType}`,
        label: (
          <div className="flex w-full items-start justify-between gap-2">
            <span
              className="flex-1 whitespace-normal break-words leading-5"
              style={{
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {sectorName}
            </span>

            {storeType && (
              <span
                className={`shrink-0 rounded px-1.5 py-[2px] text-[10px] font-bold uppercase tracking-wide ${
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
};

  const sectorOptions = useMemo(() => {
  const baseSectors =
    sectorData?.length ? sectorData : snapshotSectors || [];

  return formatSectorOptions(baseSectors);
}, [sectorData, snapshotSectors]);


const toSectorOptions = useMemo(() => {
  return formatSectorOptions(scopedSectorOptions);
}, [scopedSectorOptions]);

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
    

  // const toSectorOptions = useMemo(
  //   () => allSectorsForForms(scopedToSectorOptions),
  //   [scopedSectorOptions],
  // );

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
      const response = await productRequestService.getWorkspace({
        limit: FILTER_SELECTOR_LIMIT,
      });
      setWorkspaceFilters(response?.filters || EMPTY_WORKSPACE_FILTERS);
    } catch (err) {
      setWorkspaceError(
        productRequestService.getErrorMessage(
          err,
          "Failed to load product request workspace",
        ),
      );
      setWorkspaceFilters(EMPTY_WORKSPACE_FILTERS);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [canRead, productRequestService]);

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
        "pending_finance_approval",
        "pending_final_approval",
      ].reduce((sum, key) => sum + Number(statusCounts[key] || 0), 0),
      approved: Number(statusCounts.approved || 0),
      urgent:
        Number(priorityCounts.urgent || 0) + Number(priorityCounts.high || 0),
      totalValue: Number(summary?.totalEstimatedAmount || 0),
      overdue: Number(summary?.overdueCount || 0),
    };
  }, [meta?.total, summary, totalRows, visibleRequests.length]);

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
          "Total product requests loaded from the server for the active filter window.",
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
        tooltip: "Requests saved as draft and not yet submitted for approval.",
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
          "Submitted requests currently in the approval pipeline (submitted, pending sector/procurement approval).",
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
        tooltip: "Requests that have completed the approval workflow.",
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
          "Requests flagged as Urgent or High priority that may need fast-tracked processing.",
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
          "Sum of estimated costs across currently loaded product requests.",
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

  const activeFilterCount = Object.entries(filters).filter(
    ([key, value]) => key !== "dateRangeType" && Boolean(value),
  ).length;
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
          categoryId: activeFilters.categoryId || undefined,
          subCategoryId: activeFilters.subCategoryId || undefined,
          productId: activeFilters.productId || undefined,
          sectorId: activeFilters.sectorId || undefined,
          dateRangeType:
            activeFilters.startDate || activeFilters.endDate
              ? activeFilters.dateRangeType || "required"
              : undefined,
          startDate: activeFilters.startDate || undefined,
          endDate: activeFilters.endDate || undefined,
        };
        const response = await productRequestService.getAll(query);
        const nextMeta = response.meta || {};

        setRequests(response.items || []);
        setSummary(response.summary || EMPTY_SUMMARY);
        setMeta(nextMeta);
        setTotalRows(nextMeta.total ?? response.items?.length ?? 0);
      } catch (err) {
        setError(
          productRequestService.getErrorMessage(
            err,
            "Failed to load product requests",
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
    [canRead, page, perPage, productRequestService],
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
    const nextFilters = { ...DEFAULT_FILTERS };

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
      if (!window.confirm(`Delete ${record.requestNo}?`)) {
        return;
      }

      try {
        await productRequestService.delete(record.id);
        toast.success("Product request deleted");
        await Promise.all([loadWorkspace(), loadRequests(activeListFilters)]);
      } catch (err) {
        toast.error(
          productRequestService.getErrorMessage(
            err,
            "Failed to delete product request",
          ),
        );
      }
    },
    [activeListFilters, loadRequests, loadWorkspace, productRequestService],
  );

  // staus update handler
  const getStatusOptions = (request) => {
    const stepName = request.currentApprovalStep;

    return [
      request.status !== "draft" && stepName
        ? { label: `Approve (${stepName})`, value: "approve" }
        : { label: "Approve Request", value: "approve" },

      { label: "Reject Request", value: "reject" },
      { label: "Cancel Request", value: "cancel" },
    ].filter(Boolean);
  };

  const ACTION_MAP = {
    submit: "submit", // draft -> submitted
    sectorApprove: "sectorApprove", // draft -> submitted
    approve: "approve", // pending_x_approval -> approved (or next tier)
    reject: "reject", // any pending state -> rejected
    cancel: "cancel", // draft/submitted -> cancelled
  };
  const STATUS_OPTIONS = [
    { label: "Submit for Approval", value: "submit" },
    { label: "Sector Approve Request", value: "sectorApprove" },
    { label: "Approve Request", value: "approve" },
    { label: "Reject Request", value: "reject" },
    { label: "Cancel Request", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],

    submitted: ["approve", "reject", "cancel"],

    pending_sector_approval: ["approve", "reject", "cancel"],
    pending_procurement_approval: ["approve", "reject", "cancel"],
    pending_finance_approval: ["approve", "reject", "cancel"],

    approved: ["cancel"],
    partially_fulfilled: [],
    fulfilled: [],
    rejected: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },

    {
      key: "submitted",
      label: "Submitted",
      aliases: ["submitted"],
    },

    {
      key: "approval",
      label: "initial Approval",
      aliases: [
        "pending_sector_approval",
        "pending_procurement_approval",
        "pending_finance_approval",
        "pending_final_approval",
      ],
    },

    // {
    //   key: "approved",
    //   label: "Final Approved",
    //   aliases: ["approved"],
    // },

    {
      key: "approved",
      label: "Approved",
      aliases: ["approved"],
    },

    {
      key: "acknowledged",
      label: "Acknowledged",
      aliases: ["acknowledged"],
    },

     {
      key: "partially_fulfilled",
      label: "Partially Fullfilled",
      aliases: ["partially_fulfilled"],
    },

     {
      key: "fulfilled",
      label: "Fullfilled",
      aliases: ["fulfilled"],
    },

    {
      key: "rejected",
      label: "Rejected",
      aliases: ["rejected"],
    },

    {
      key: "cancelled",
      label: "Cancelled",
      aliases: ["cancelled"],
    },
  ];

  const handleReload = useCallback(() => {
    loadRequests(activeListFilters);
  }, [activeListFilters, loadRequests]);

  const formatStatusLabel = useCallback((status) => {
    return String(status || "")
      .replace(/_/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }, []);

  /** When aggregate status repeats across workflow steps, show the pending step name on the badge. */
  const productRequestStatusBadgeLabel = useCallback((row) => {
    const step = String(row?.currentApprovalStep || "").trim();
    const st = row?.status;
    const inFlight =
      st &&
      [
        "submitted",
        "pending_approval",
        "pending_sector_approval",
        "pending_procurement_approval",
        "pending_finance_approval",
      ].includes(st);
    if (inFlight && step) {
      return step;
    }
    return null;
  }, []);

  const handleOpenDetailsInNewTab = useCallback((event, row) => {
    event.stopPropagation();
    window.open(
      `/product-request-details/${row.id}`,
      "_blank",
      "noopener,noreferrer",
    );
  }, []);

  const handleEditAction = useCallback(
    (event, row) => {
      event.stopPropagation();

      if (row?.canEdit) {
        navigate(`/product-request-update/${row.id}`);
        return;
      }

      const disabledReason =
        row?.cannotEditReason ||
        row?.editDisabledReason ||
        row?.editReason ||
        (row?.status
          ? `Editing is allowed only in Draft status. Current status: ${formatStatusLabel(row.status)}.`
          : "This request can no longer be edited.");

      showInfoToast(disabledReason);
    },
    [formatStatusLabel, navigate],
  );

  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [selectedForPriority, setSelectedForPriority] = useState(null);

  // Expandable row

  const ProductRequestExpandedRow = useCallback(({ data }) => {
    const detailsUrl = `/product-request-details/${data.id}`;
    const items = data?.items || [];
    const primaryItemName = items[0]?.product?.productName || "Product";

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Product Request Items
            </div>
            <div className="truncate text-xs text-slate-500">
              {data?.requestNo || "Product request"} • {primaryItemName}
            </div>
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
        <div className="overflow-x-auto p-4">
          <table className="min-w-full table-fixed border-collapse text-sm">
            <thead>
              <tr>
                <Th className="w-[140px] max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th className="w-[120px] whitespace-nowrap">Requested Qty</Th>

                <Th className="w-[100px] whitespace-nowrap">UOM</Th>
                {canReadUnitPrice && (
                  <>
                    <Th className="w-[140px] whitespace-nowrap text-right">
                      Unit Price
                    </Th>

                    <Th className="w-[160px] whitespace-nowrap text-right">
                      Total Est. Amount
                    </Th>
                  </>
                )}
              </tr>
            </thead>

            <tbody>
              {/* EMPTY */}
              {items.length === 0 && (
                <tr>
                  <Td colSpan={6} className="py-4 text-center text-slate-400">
                    No Product Request items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {items.map((item, index) => (
                <tr
                  key={
                    item.id ||
                    item.requestItemId ||
                    item.product?.id ||
                    item.productId ||
                    `${item.product?.productName || "product-request-item"}-${index}`
                  }
                  className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                >
                  <Td className="text-left font-medium">
                    <ScmStatusBadge status={item.status} />
                  </Td>
                  <Td className="text-left font-medium">
                    {[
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
                  <Td className="whitespace-nowrap">{item.requestedQty}</Td>
                  <Td className="whitespace-nowrap">{formatUomLabel(item)}</Td>
                  {canReadUnitPrice && (
                    <>
                      <Td className="whitespace-nowrap text-right">
                        ৳{Number(item.estimatedUnitPrice || 0).toLocaleString()}
                      </Td>

                      <Td className="whitespace-nowrap text-right font-semibold">
                        ৳{Number(item.estimatedAmount || 0).toLocaleString()}
                      </Td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }, []);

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
        width: "150px",
        cell: (row) => (
          <div className="flex flex-col items-start gap-2 py-2 text-left text-xs">
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setSelectedForStatus({ action: "status", data: row });
              }}
              className="inline-flex max-w-full cursor-pointer border-0 bg-transparent p-0 text-left transition-opacity hover:opacity-80"
              title={
                productRequestStatusBadgeLabel(row)
                  ? `${formatStatusLabel(row.status)} — ${row.currentApprovalStep}`
                  : "Update status"
              }
            >
              <ScmStatusBadge
                status={row.status}
                label={productRequestStatusBadgeLabel(row) || undefined}
              />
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
          </div>
        ),
      },
      {
        name: "Request",
        selector: (row) => row.requestNo,
        sortable: true,
        grow: 1.35,
        minWidth: "240px",
        cell: (row) => (
          <div className="w-full py-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              {printView.renderIdentifierButton(
                { ...row, code: row.requestNo },
                "text-sm font-black text-sky-700 hover:text-sky-900 hover:underline dark:text-sky-300 dark:hover:text-sky-100 break-all",
              )}

              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                {row.requestType || "request"}
              </span>
            </div>

            {/* FROM / TO */}
            <div className="mt-1 flex flex-wrap items-center gap-2 break-words text-sm font-bold leading-5 text-slate-900 dark:text-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                From:
              </span>
              <ScmSectorBadge name={row.sector} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 break-words text-sm font-bold leading-5 text-slate-900 dark:text-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                To:
              </span>
              <ScmSectorBadge name={row.toSector} variant="destination" />
            </div>

            {/* CREATED */}
            <div className="break-words text-slate-700 dark:text-slate-200">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                Created:
              </span>{" "}
              {formatDateValue(row.createdAt, true)}
            </div>

            {/* REQUIRED */}
            <div className="break-words text-slate-700 dark:text-slate-200">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                Required:
              </span>{" "}
              {formatDateValue(row.requiredDate)}
            </div>
          </div>
        ),
      },
      {
        name: "Associated Items",
        selector: (row) => row.totalAmount,
        sortable: true,
        grow: 2.8,
        minWidth: "460px",
        cell: (row) => {
          const loadedItems = Array.isArray(row.items) ? row.items : [];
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
              <div className="flex-1 space-y-0.5 overflow-y-auto pr-1">
                {loadedItems.length ? (
                  loadedItems.map((item, index) => {
                    const catName =
                      item?.product?.category?.name ||
                      item?.category?.name ||
                      item?.categoryName ||
                      "Uncategorized";
                    return (
                      <div
                        key={
                          item.id ||
                          item.requestItemId ||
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
                          | {Number(item.requestedQty || 0).toLocaleString()}{" "}
                          {formatUomLabel(item, "")}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-slate-600 dark:text-slate-400">
                    No request items loaded
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        name: "Department / Project",
        selector: (row) => row.department?.name || "",
        sortable: true,
        grow: 1.2,
        minWidth: "220px",
        cell: (row) => {
          const departmentName =
            row.department?.name ||
            (Array.isArray(row.items)
              ? row.items.find((item) => item?.department?.name)?.department
                  ?.name
              : "") ||
            "No department";

          return (
            <div className="py-2 text-left text-xs leading-6 text-slate-700 dark:text-slate-200">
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
              <div className="mt-1 border-t border-slate-200/70 pt-1 text-sm font-bold text-slate-800 dark:border-slate-700/70 dark:text-slate-100">
                Estimated Value: ৳
                {Number(row.totalAmount || 0).toLocaleString()}
              </div>
            </div>
          );
        },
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
            {/* disabled={workspaceLoading} */}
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
        name: "Actions",
        cell: (row) => (
          <div className="flex items-center gap-2">
            <Renderer permissions={[permissions.productRequest.read]}>
              <button
                type="button"
                onClick={(event) => handleOpenDetailsInNewTab(event, row)}
                className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
                title="View"
              >
                <Icon icon="heroicons:eye" className="text-lg" />
              </button>
            </Renderer>

            <Renderer permissions={[permissions.productRequest.update]}>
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
                <Icon icon="heroicons:pencil-square" className="text-lg" />
              </button>
            </Renderer>

            {row.canEdit && canDelete && (
              <button
                onClick={() => handleDelete(row)}
                className="rounded-md bg-red-100 p-2 font-semibold text-red-600 shadow-sm transition-all hover:bg-red-600 hover:text-white"
                title="Delete"
              >
                <Icon icon="heroicons:trash" className="text-lg" />
              </button>
            )}
          </div>
        ),
        width: "140px",
        center: true,
      },
    ],
    [
      canDelete,
      formatStatusLabel,
      handleDelete,
      handleEditAction,
      handleOpenDetailsInNewTab,
      page,
      perPage,
      printView.renderIdentifierButton,
      productRequestStatusBadgeLabel,
    ],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Product request access required"
        message="This account does not have product-request read permission, so the live product-request workspace is hidden."
      />
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title="Product Requests"
        subtitle={`Manage live demand entries from sectors${meta.total ? ` • ${meta.total} total` : ""}`}
      >
        <div className="flex gap-2">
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

          <Renderer permissions={[permissions.productRequest.create]}>
            <ScmActionButton
              icon="heroicons:plus"
              label="New Request"
              variant="info"
              onClick={() => navigate("/product-request-create")}
            />
          </Renderer>
        </div>
      </ScmPageHeader>

      {/* Conditional Rendering: PDF Viewer vs Table */}
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="product_request_summary_report"
          rows={visibleRequests}
          printRecord={printView.generatedPrintRecord}
          loading={printView.printLoading}
          fetchProgress={printView.printFetchProgress}
          filters={appliedFilters}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(visibleRequests)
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
                  Demand intake
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    Request queue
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

          <div className="space-y-6">
            <div className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmFilterBar
                title={
                  <span className="grid grid-cols-5 gap-4">
                    Product Request Filters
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
                <div className="sm:col-span-2">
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
                  />
                </div>
                <div className="sm:col-span-2">
                  <LabelField htmlFor="toSectorId">To Sector</LabelField>
                  <SearchableSelect
                    id="toSectorId"
                    name="toSectorId"
                    placeholder="All To Sectors"
                    value={filters.toSectorId}
                    options={toSectorOptions}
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
    content={
      <>
        <div className="font-semibold mb-1">Status Guide</div>
        <ul className="space-y-1 text-xs">
          <li><strong>Draft</strong>  Request is being prepared and not yet submitted.</li>
          <li><strong>Submitted</strong>  Request has been submitted for approval.</li>
          <li><strong>Pending Approval</strong>  Waiting for one or more approval levels.</li>
          <li><strong>Approved</strong>  Request has been fully approved.</li>
          <li><strong>Acknowledged</strong>  Approved request has been acknowledged.</li>
          <li><strong>Partially Fulfilled</strong>  Some requested items have been fulfilled.</li>
          <li><strong>Fulfilled</strong>  All requested items have been fulfilled.</li>
          <li><strong>Rejected</strong>  Request was rejected during approval.</li>
          <li><strong>Cancelled</strong>  Request was cancelled before completion.</li>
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
                <div className="sm:col-span-2">
                  <LabelField>Date Range Type</LabelField>
                  <div className="inline-flex h-[30px] w-full items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-950/40">
                    {[
                      { label: "Required Date", value: "required" },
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
                      : "Required From"
                  }
                  endDateLabel={
                    filters.dateRangeType === "created"
                      ? "Created To"
                      : "Required To"
                  }
                  startDateId="product-request-start-date"
                  endDateId="product-request-end-date"
                  className="col-span-2"
                />
              </ScmFilterBar>
            </div>

            <section className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmDataTable
                title={
                  <span className="inline-flex items-center gap-1.5">
                    Product Request List
                    <InfoTooltip content="Use the chevron on any row to preview requested items inline. Use the View action to open full details in a new browser tab. Refreshing re-fetches from the server using the active filters." />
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
                expandableRows
                expandableRowsComponent={ProductRequestExpandedRow}
              />
            </section>
          </div>
          <PriorityUpdateForm
            selected={selectedForPriority}
            setSelected={setSelectedForPriority}
            service={productRequestService}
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
              service={productRequestService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              steps={steps}
              rules={TRANSITION_RULES}
              onSuccess={handleReload}
              title="Update Status"
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="product_request_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
