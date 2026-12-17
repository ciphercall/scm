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
import RfqService from "@/services/RfqService";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import { filterSectorOptionsByAccess, resolveAccessibleSectorIdSet, sectorIdIsAllowed } from "@/utils/scmSectorAccess";
import { showInfoToast } from "@/utils/sweetAlertToast";
import { toast } from "react-toastify";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import RequisitionRequestIdLines from "@/components/scm/RequisitionRequestIdLines";
import Tooltip from "@/components/ui/Tooltip";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import PriorityUpdateForm from "@/components/common/PriorityUpdateForm";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { allSectorsForForms } from "@/utils/scmLocation";
import { formatUomLabel } from "@/utils/uomUtils";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import { toDateOnly, toDateTime } from "@/utils/dateOnly";
import { useGlobalData } from "@/context/GlobalDataContext.jsx";

const statusOptions = [
  { label: "Draft", value: "draft" },
  { label: "Sent", value: "sent" },
  { label: "Quotations Received", value: "quotations_received" },
  { label: "Under Evaluation", value: "under_evaluation" },
  { label: "Evaluated", value: "evaluated" },
  { label: "PO Created", value: "po_created" },
  { label: "Closed", value: "closed" },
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
  rfqId: "",
  search: "",
  status: "",
  priority: "",
  categoryId: "",
  subCategoryId: "",
  productId: "",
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

function sanitizeFilters(source = {}) {
  return {
    rfqId: String(source?.rfqId || ""),
    search: String(source?.search || "").trim(),
    status: String(source?.status || ""),
    priority: String(source?.priority || ""),
    categoryId: String(source?.categoryId || ""),
    subCategoryId: String(source?.subCategoryId || ""),
    productId: String(source?.productId || ""),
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
  return requests.filter((request) => {
    const companyId = Number(request?.company?.id);
    const sectorId = Number(request?.sector?.id);
    const projectId = Number(request?.project?.id);

    const companyAllowed =
      !scope.enforced ||
      !scope.companyIds.size ||
      scope.companyIds.has(companyId);
    const sectorAllowed = sectorIdIsAllowed(sectorId, scope.sectorIds);
    const projectAllowed =
      !scope.enforced ||
      !scope.projectIds.size ||
      scope.projectIds.has(projectId);

    return companyAllowed && sectorAllowed && projectAllowed;
  });
}

export default function RfqIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [snapshotSectors, setSnapshotSectors] = useState([]);
  const { fetchData, sectorData, categoryData, subCategoryData, productData } =
    useGlobalData();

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
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [selectedForPriority, setSelectedForPriority] = useState(null);

  if (!serviceRef.current) {
    serviceRef.current = new RfqService();
  }

  const rfqService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.rfq.read],
    user?.permissions || [],
  );
  const canReadPrice = authorizationService.canRender(
    [permissions.rfq.price],
    user?.permissions || [],
  );
  const canDelete = authorizationService.canRender(
    [permissions.rfq.delete],
    user?.permissions || [],
  );
  const canSubmit = authorizationService.canRender(
    [permissions.rfq.submit],
    user?.permissions || [],
  );
  const canClose = authorizationService.canRender(
    [permissions.rfq.close],
    user?.permissions || [],
  );
  const canCancel = authorizationService.canRender(
    [permissions.rfq.cancel],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.rfq.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("rfq_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: activeListFilters.search || undefined,
      status: activeListFilters.status || undefined,
      priority: activeListFilters.priority || undefined,
      categoryId: activeListFilters.categoryId || undefined,
      subCategoryId: activeListFilters.subCategoryId || undefined,
      productId: activeListFilters.productId || undefined,
      rfqId: activeListFilters.rfqId || undefined,
      sectorId: activeListFilters.sectorId || undefined,
      dateRangeType:
        activeListFilters.startDate || activeListFilters.endDate
          ? activeListFilters.dateRangeType || "created"
          : undefined,
      startDate: activeListFilters.startDate || undefined,
      endDate: activeListFilters.endDate || undefined,
    }),
    fetchListPage: (params) => rfqService.getAll(params),
    applyClientFilter: (rows) => filterRequestsByScope(rows, scope),
  });

  const scope = useMemo(() => {
    const rfqIds = getScopedIds(records, "rfq");
    const companyIds = getScopedIds(records, "company");
    const sectorIds = resolveAccessibleSectorIdSet(user, records);
    const projectIds = getScopedIds(records, "project");

    return {
      companyIds,
      sectorIds,
      projectIds,
      rfqIds,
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

  const rfqOptions = useMemo(() => {
    const availableRfqs = workspaceFilters.products || [];

    return filterOptionsByScope(
      availableRfqs.map((rfq) =>
        toSelectOption(rfq, ["rfqName", "label", "rfqId"]),
      ),
      scope.rfqIds,
    );
  }, [scope.rfqIds, workspaceFilters.products]);

  // const sectorOptions = useMemo(
  //   () => allSectorsForForms(scopedSectorOptions),
  //   [scopedSectorOptions],
  // );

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
    if (!filters.categoryId) {
      return subCategoryOptions;
    }

    return subCategoryOptions.filter(
      (item) => String(item.categoryId) === String(filters.categoryId),
    );
  }, [subCategoryOptions, filters.categoryId]);

  const filteredProducts = useMemo(() => {
    let data = productOptions;

    if (filters.categoryId) {
      data = data.filter(
        (product) =>
          String(product.categoryId) === String(filters.categoryId),
      );
    }

    if (filters.subCategoryId) {
      data = data.filter(
        (product) =>
          String(product.subCategoryId) === String(filters.subCategoryId),
      );
    }

    return data;
  }, [productOptions, filters.categoryId, filters.subCategoryId]);

  const categoryNameById = useMemo(() => {
    const map = new Map();
    (categoryOptions || []).forEach((category) => {
      map.set(String(category.value), category.label);
    });
    return map;
  }, [categoryOptions]);

  const subCategoryNameById = useMemo(() => {
    const map = new Map();
    (subCategoryOptions || []).forEach((subCategory) => {
      map.set(String(subCategory.value), subCategory.label);
    });
    return map;
  }, [subCategoryOptions]);

  const resolveItemCategoryName = useCallback(
    (item = {}) => {
      const direct =
        item?.product?.category?.name ||
        item?.category?.name ||
        item?.categoryName ||
        item?.product?.categoryName;
      if (direct) return direct;

      const categoryId = item?.product?.categoryId ?? item?.categoryId;
      if (categoryId !== undefined && categoryId !== null) {
        const resolved = categoryNameById.get(String(categoryId));
        if (resolved) return resolved;
      }

      return "Uncategorized";
    },
    [categoryNameById],
  );

  const resolveItemSubCategoryName = useCallback(
    (item = {}) => {
      const direct =
        item?.product?.subCategory?.subCategoryName ||
        item?.subCategory?.subCategoryName ||
        item?.subCategoryName;
      if (direct) return direct;

      const subCategoryId = item?.product?.subCategoryId ?? item?.subCategoryId;
      if (subCategoryId !== undefined && subCategoryId !== null) {
        const resolved = subCategoryNameById.get(String(subCategoryId));
        if (resolved) return resolved;
      }

      return "Unassigned";
    },
    [subCategoryNameById],
  );

  const sectorOptions = useMemo(() => {
    const baseSectors = sectorData?.length ? sectorData : snapshotSectors || [];

    return baseSectors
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
            <div className="flex w-full items-center justify-between gap-2">
              <span className="truncate">{sectorName}</span>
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
  }, [sectorData, snapshotSectors]);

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
      const response = await rfqService.getWorkspace({
        limit: FILTER_SELECTOR_LIMIT,
      });
      setWorkspaceFilters(response?.filters || EMPTY_WORKSPACE_FILTERS);
    } catch (err) {
      setWorkspaceError(
        rfqService.getErrorMessage(err, "Failed to load RFQ workspace"),
      );
      setWorkspaceFilters(EMPTY_WORKSPACE_FILTERS);
    } finally {
      setWorkspaceLoading(false);
    }
  }, [canRead, rfqService]);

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
        "sent",
        "quotations_received",
        "under_evaluation",
        "evaluated",
      ].reduce((sum, key) => sum + Number(statusCounts[key] || 0), 0),
      closed: Number(statusCounts.closed || 0),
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
          "Total RFQs loaded from the server for the active filter window.",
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
        tooltip: "RFQs saved as draft and not yet sent to vendors.",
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
        label: "Pipeline",
        value: metrics.pending,
        subtext: "sent or awaiting vendor responses",
        gradient: "from-sky-500 to-cyan-600",
        iconBg: "bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-300",
        tooltip: "RFQs currently in the vendor response pipeline.",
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
        label: "Closed",
        value: metrics.closed,
        subtext: "completed workflow",
        gradient: "from-emerald-500 to-teal-600",
        iconBg:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300",
        tooltip: "RFQs that have completed the bidding workflow.",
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
          "RFQs flagged as Urgent or High priority that may need fast-tracked processing.",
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
      ...(canReadPrice
  ? [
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
        tooltip: "Sum of estimated costs across currently loaded RFQs.",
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
      ]
  : []),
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
          rfqId: activeFilters.rfqId || undefined,
          sectorId: activeFilters.sectorId || undefined,
          dateRangeType:
            activeFilters.startDate || activeFilters.endDate
              ? activeFilters.dateRangeType || "created"
              : undefined,
          startDate: activeFilters.startDate || undefined,
          endDate: activeFilters.endDate || undefined,
        };
        const response = await rfqService.getAll(query);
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
        setError(rfqService.getErrorMessage(err, "Failed to load RFQs"));
        setRequests([]);
        setSummary(EMPTY_SUMMARY);
        setMeta({});
        setTotalRows(0);
      } finally {
        setLoading(false);
      }
    },
    [canRead, page, perPage, rfqService],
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
    setFilters((prev) => {
      if (name === "categoryId" && prev.categoryId !== value) {
        // Category changed — drop any sub-category/product selection that
        // no longer belongs to the newly selected category.
        const subCategoryStillValid = subCategoryOptions.some(
          (item) =>
            String(item.value) === String(prev.subCategoryId) &&
            String(item.categoryId) === String(value),
        );
        const nextSubCategoryId = subCategoryStillValid
          ? prev.subCategoryId
          : "";
        const productStillValid = productOptions.some(
          (item) =>
            String(item.value) === String(prev.productId) &&
            String(item.categoryId) === String(value) &&
            (!nextSubCategoryId ||
              String(item.subCategoryId) === String(nextSubCategoryId)),
        );

        return {
          ...prev,
          categoryId: value,
          subCategoryId: nextSubCategoryId,
          productId: productStillValid ? prev.productId : "",
        };
      }

      if (name === "subCategoryId" && prev.subCategoryId !== value) {
        // Sub-category changed — drop a product selection that no longer
        // belongs to it.
        const productStillValid = productOptions.some(
          (item) =>
            String(item.value) === String(prev.productId) &&
            (!value || String(item.subCategoryId) === String(value)),
        );

        return {
          ...prev,
          subCategoryId: value,
          productId: productStillValid ? prev.productId : "",
        };
      }

      return { ...prev, [name]: value };
    });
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
      if (!window.confirm(`Delete ${record.code}?`)) {
        return;
      }

      try {
        await rfqService.delete(record.id);
        toast.success("RFQ deleted");
        await Promise.all([loadWorkspace(), loadRequests(activeListFilters)]);
      } catch (err) {
        toast.error(rfqService.getErrorMessage(err, "Failed to delete RFQ"));
      }
    },
    [activeListFilters, loadRequests, loadWorkspace, rfqService],
  );

  const ACTION_MAP = {
    send: "send",
    close: "close",
    cancel: "cancel",
  };

  const STATUS_OPTIONS = [
    { label: "Send RFQ", value: "send" },
    { label: "Close Bidding", value: "close" },
    { label: "Cancel RFQ", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["send", "cancel"],
    sent: ["close", "cancel"],
    quotations_received: ["close", "cancel"],
    under_evaluation: ["close", "cancel"],
    evaluated: ["close"],
    po_created: [],
    closed: [],
    cancelled: [],
  };

  const ACTION_PERMISSION_GUARDS = useMemo(
    () => ({
      send: canSubmit,
      close: canClose,
      cancel: canCancel,
    }),
    [canCancel, canClose, canSubmit],
  );

  const getAllowedActionsForStatus = useCallback(
    (status) => {
      const statusKey = String(status || "").toLowerCase();
      const statusActions = TRANSITION_RULES[statusKey] || [];
      return statusActions.filter((action) =>
        Boolean(ACTION_PERMISSION_GUARDS[action]),
      );
    },
    [ACTION_PERMISSION_GUARDS, TRANSITION_RULES],
  );

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "sent", label: "Sent" },
    { key: "quotations_received", label: "Quotes In" },
    { key: "under_evaluation", label: "Evaluate" },
    { key: "evaluated", label: "Finalize" },
    { key: "po_created", label: "PO Created" },
    { key: "closed", label: "Closed" },
    { key: "cancelled", label: "Cancelled" },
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
    window.open(`/rfq-details/${row.id}`, "_blank", "noopener,noreferrer");
  }, []);

  const handleEditAction = useCallback(
    (event, row) => {
      event.stopPropagation();

      const canEditRow =
        row?.canEdit ?? String(row?.status || "").toLowerCase() === "draft";

      if (canEditRow) {
        navigate(`/rfq-update/${row.id}`);
        return;
      }

      const disabledReason =
        row?.cannotEditReason ||
        row?.editDisabledReason ||
        row?.editReason ||
        (row?.status
          ? `Editing is allowed only in Draft status. Current status: ${formatStatusLabel(row.status)}.`
          : "This RFQ can no longer be edited.");

      showInfoToast(disabledReason);
    },
    [formatStatusLabel, navigate],
  );

  // Expandable row
  const RfqExpandedRow = useCallback(({ data }) => {
    const detailsUrl = `/rfq-details/${data.id}`;
    const items = data?.items || [];
    const primaryItemName = items[0]?.product?.productName || "Product";

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              RFQ Items
            </div>
            <div className="truncate text-xs text-slate-500">
              {data?.code || "RFQ"} • {primaryItemName}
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
                {canReadPrice && (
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
                    No RFQ items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {items.map((item, index) => (
                <tr
                  key={
                    item.id ||
                    item.rfqItemId ||
                    item.product?.id ||
                    item.productId ||
                    `${item.product?.productName || "rfq-item"}-${index}`
                  }
                  className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                >
                  <Td className="text-left font-medium">
                    <ScmStatusBadge status={item.status} />
                  </Td>
                  <Td className="text-left font-medium">
                    {[
                      resolveItemCategoryName(item),
                      resolveItemSubCategoryName(item),
                      item.product?.productName ||
                        item.productName ||
                        "Product",
                      item.product?.productId || item.productId || "-",
                    ].join("-")}
                  </Td>
                  <Td className="whitespace-nowrap">{item.quantity}</Td>
                  <Td className="whitespace-nowrap">{formatUomLabel(item)}</Td>
                  <Td className="whitespace-nowrap text-right">
                    ৳{Number(item.estimatedPrice || 0).toLocaleString()}
                  </Td>
                  <Td className="whitespace-nowrap text-right font-semibold">
                    ৳{Number(item.estimatedAmount || 0).toLocaleString()}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }, [resolveItemCategoryName, resolveItemSubCategoryName]);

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
                const allowedActions = getAllowedActionsForStatus(row?.status);
                if (!allowedActions.length) {
                  showInfoToast(
                    "No status actions are available for this RFQ or your permissions.",
                  );
                  return;
                }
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
          </div>
        ),
      },
      {
        name: "RFQ",
        selector: (row) => row.code,
        sortable: true,
        grow: 1.35,
        minWidth: "240px",
        cell: (row) => {
          return (
            <div className="min-w-0 py-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-2">
                {printView.renderIdentifierButton(
                  { ...row, code: row.code },
                  "text-sm font-black text-sky-700 hover:text-sky-900 hover:underline dark:text-sky-300 dark:hover:text-sky-100",
                )}
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  RFQ
                </span>
              </div>
              <RequisitionRequestIdLines
                purchaseRequisition={row.purchaseRequisition}
                prNoOverride={row.sourcePR || row.purchaseRequisition?.prNo}
              />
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
                  Deadline:
                </span>{" "}
                {formatDateValue(row.deadline)}
              </div>
            </div>
          );
        },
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
              <div className="max-h-[80px] flex-1 space-y-0.5 overflow-y-auto pr-1">
                {loadedItems.length ? (
                  loadedItems.map((item, index) => {
                    const catName = resolveItemCategoryName(item);
                    return (
                      <div
                        key={
                          item.id ||
                          item.rfqItemId ||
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
                    No RFQ items loaded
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
              {canReadPrice && (
                  <>
              <div className="mt-1 border-t border-slate-200/70 pt-1 text-sm font-bold text-slate-800 dark:border-slate-700/70 dark:text-slate-100">
                Estimated Value: ৳
                {Number(row.totalAmount || 0).toLocaleString()}
              </div>
              </>
              )}
            </div>
          );
        },
      },
      {
        name: "Vendor Response",
        selector: (row) => row.currentApprovalStep || row.creator?.name || "",
        sortable: false,
        grow: 1.15,
        minWidth: "240px",
        cell: (row) => (
          <div className="py-2 text-left text-xs leading-6 text-slate-600 dark:text-slate-300">
            <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
              {row.vendorsInvited || 0} invited • {row.responsesReceived || 0}{" "}
              responded
            </div>
            <div className="truncate">
              Source: {row.sourcePR || "Direct RFQ"}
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
        cell: (row) => (
          <div className="flex items-center gap-1">
            <Renderer permissions={[permissions.rfq.read]}>
              <button
                type="button"
                onClick={(event) => handleOpenDetailsInNewTab(event, row)}
                className="rounded p-1 text-blue-400 transition-colors hover:bg-blue-500/10"
                title="View"
              >
                <Icon icon="heroicons:eye" className="text-base" />
              </button>
            </Renderer>
            <Renderer permissions={[permissions.rfq.update]}>
              {(() => {
                const canEditRow =
                  row?.canEdit ??
                  String(row?.status || "").toLowerCase() === "draft";
                return (
                  <button
                    type="button"
                    onClick={(event) => handleEditAction(event, row)}
                    className={`rounded p-1 text-amber-400 transition-colors ${
                      canEditRow
                        ? "hover:bg-amber-500/10"
                        : "cursor-not-allowed opacity-40"
                    }`}
                    title={canEditRow ? "Edit" : "Edit unavailable"}
                    aria-disabled={!canEditRow}
                  >
                    <Icon
                      icon="heroicons:pencil-square"
                      className="text-base"
                    />
                  </button>
                );
              })()}
            </Renderer>
            {(row?.canEdit ??
              String(row?.status || "").toLowerCase() === "draft") &&
              canDelete && (
                <button
                  onClick={() => handleDelete(row)}
                  className="rounded p-1 text-red-400 transition-colors hover:bg-red-500/10"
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
    ],
    [
      canDelete,
      getAllowedActionsForStatus,
      handleDelete,
      handleEditAction,
      handleOpenDetailsInNewTab,
      page,
      perPage,
      printView.renderIdentifierButton,
      resolveItemCategoryName,
    ],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="RFQ access required"
        message="This account does not have RFQ read permission, so the live RFQ workspace is hidden."
      />
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title="Request for Quotation"
        subtitle={`Manage live RFQ entries from sectors${meta.total ? ` • ${meta.total} total` : ""}`}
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

          <Renderer permissions={[permissions.rfq.create]}>
            <ScmActionButton
              icon="heroicons:plus"
              label="New RFQ"
              variant="info"
              onClick={() => navigate("/rfq-create")}
            />
          </Renderer>
        </div>
      </ScmPageHeader>

      {/* Conditional Rendering: PDF Viewer vs Table */}
      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="rfq_summary_report"
          rows={resolvePrintRows(printView, visibleRequests)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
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
                  Bidding intake
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                    RFQ queue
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
                    RFQ Filters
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
                    placeholder="All Products"
                    value={filters.productId}
                    options={filteredProducts}
                    onChange={handleFilterChange}
                    disabled={workspaceLoading}
                    className="col-span-2"
                    filterOption={(option, input) =>
                      (option.data.label || "")
                        .toLowerCase()
                        .includes(input.toLowerCase())
                    }
                  />
                </div>
                <div>
                  <LabelField htmlFor="rfqId">RFQ</LabelField>
                  <SearchableSelect
                    id="rfqId"
                    name="rfqId"
                    placeholder={
                      workspaceLoading ? "Loading RFQs..." : "All RFQs"
                    }
                    value={filters.rfqId}
                    options={rfqOptions}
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
                    placeholder="Code, title, sector, product..."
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

                          <div className="overflow-y-auto">
                            <ul className="space-y-1 text-xs leading-5">
                              <li>
                                <strong>Draft</strong> – RFQ is being prepared
                                and has not yet been sent to vendors.
                              </li>

                              <li>
                                <strong>Sent</strong> – RFQ has been sent to one
                                or more vendors and is awaiting quotations.
                              </li>

                              <li>
                                <strong>Quotations Received</strong> – One or
                                more vendor quotations have been received.
                              </li>

                              <li>
                                <strong>Under Evaluation</strong> – Received
                                quotations are being reviewed and compared.
                              </li>

                              <li>
                                <strong>Evaluated</strong> – Quotation
                                evaluation has been completed and the selected
                                vendor is ready for Purchase Order creation.
                              </li>

                              <li>
                                <strong>PO Created</strong> – A Purchase Order
                                has been created from the selected quotation(s).
                              </li>

                              <li>
                                <strong>Closed</strong> – The RFQ process has
                                been completed and closed.
                              </li>

                              <li>
                                <strong>Cancelled</strong> – The RFQ was
                                cancelled before completion.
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
                      { label: "Deadline Date", value: "required" },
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
                      : "Deadline From"
                  }
                  endDateLabel={
                    filters.dateRangeType === "created"
                      ? "Created To"
                      : "Deadline To"
                  }
                  startDateId="rfq-start-date"
                  endDateId="rfq-end-date"
                  className="col-span-2"
                />
              </ScmFilterBar>
            </div>

            <section className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
              <ScmDataTable
                tableKey="rfq-index-v2"
                title={
                  <span className="inline-flex items-center gap-1.5">
                    RFQ List
                    <InfoTooltip content="Use the chevron on any row to preview RFQ items inline. Use the View action to open full details in a new browser tab. Refreshing re-fetches from the server using the active filters." />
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
                expandableRowsComponent={RfqExpandedRow}
              />
            </section>
          </div>
          <PriorityUpdateForm
            selected={selectedForPriority}
            setSelected={setSelectedForPriority}
            service={rfqService}
            priorityOptions={priorityOptions}
            handleReload={handleReload}
            fields={[
              {
                name: "deadline",
                label: "Deadline Date",
                type: "date",
              },
            ]}
          />

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={rfqService}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS.filter(
                (option) => ACTION_PERMISSION_GUARDS[option.value],
              )}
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
        documentType="rfq_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}
