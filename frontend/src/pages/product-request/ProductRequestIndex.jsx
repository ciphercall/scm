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
import TransportService from "@/services/TransportService";
import useScmRowLevelAccess from "@/hooks/useScmRowLevelAccess";
import { filterSectorOptionsByAccess, resolveAccessibleSectorIdSet, sectorIdIsAllowed } from "@/utils/scmSectorAccess";
import { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import { showInfoToast } from "@/utils/sweetAlertToast";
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
import StockService from "@/services/StockService";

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
  { label: "Transfer", value: "transfer" },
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

// Same secret-product rule used by BOM:
// - normal product => always show the normal name
// - secret product + access OFF => show secretCode
// - secret product + permitted access ON => show the real productName
function secretAwareProductName(
  product,
  fallbackName,
  canViewSecretName,
  revealSecretNames,
) {
  if (!product?.isSecretCode) {
    return fallbackName || product?.productName || product?.name || "Unknown Product";
  }

  if (canViewSecretName && revealSecretNames) {
    return product?.productName || product?.name || fallbackName || "Unknown Product";
  }

  return product?.secretCode || "Secret-coded product";
}

// Orders request items by requested qty: "desc" = highest first, "asc" = lowest first.
function sortItemsByRequestedQty(items = [], order = "desc") {
  return [...items].sort((a, b) => {
    const diff = (Number(a?.requestedQty) || 0) - (Number(b?.requestedQty) || 0);
    return order === "desc" ? -diff : diff;
  });
}

function filterRequestsByScope(requests = [], scope) {
  return requests.filter((request) => {
    const companyId = Number(request?.company?.id);
    const sectorId = Number(request?.sector?.id);
    const toSectorId = Number(request?.toSector?.id);
    const projectId = Number(request?.project?.id);

    const companyAllowed =
      !scope.enforced ||
      !scope.companyIds.size ||
      scope.companyIds.has(companyId);

    // Sector-wise visibility: a request is visible if the user has access
    // to EITHER end (from OR to) — same "touching managed sectors" rule
    // the backend applies for transfers/receives (SectorFilter::
    // applyTouchingManagedSectors). Requiring access to BOTH ends would
    // hide requests a user clearly has standing on via just one side —
    // including their own requests, if the other side happens to be a
    // sector they don't manage.
    const allowedSectorIds = scope.sectorIds;
    const sectorTouchAllowed =
      allowedSectorIds == null ||
      sectorIdIsAllowed(sectorId, allowedSectorIds) ||
      sectorIdIsAllowed(toSectorId, scope.toSectorIds ?? allowedSectorIds);

    const projectAllowed =
      !scope.enforced ||
      !scope.projectIds.size ||
      scope.projectIds.has(projectId);

    return companyAllowed && sectorTouchAllowed && projectAllowed;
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

  const stockServiceRef = useRef(null);
if (!stockServiceRef.current) {
  stockServiceRef.current = new StockService();
}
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
  const [vehicleLookup, setVehicleLookup] = useState({});
  const [workspaceFilters, setWorkspaceFilters] = useState(
    EMPTY_WORKSPACE_FILTERS,
  );
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspaceError, setWorkspaceError] = useState("");
  const [filterSyncing, setFilterSyncing] = useState(false);
    const { fetchData, sectorData, allSectorsData, categoryData, subCategoryData, productData } =
      useGlobalData();
    const [snapshotSectors, setSnapshotSectors] = useState([]);

    // Sector tabs: derived from the real sector list (allSectorsData) rather
    // than hardcoded labels, and matched against the request's TO sector —
    // i.e. the sector the request was routed to for fulfillment — not the
    // requesting sector. "Central" is pinned to a specific sector id (not
    // storeType === "Main Store") because more than one sector can share
    // that storeType — e.g. "Feed Mill-1 (Farm)" is also a Main Store —
    // and a name/storeType match could pick the wrong one. All sectors
    // whose name contains "Engineering" (Department/Workshop/Warehouse/
    // etc.) are grouped under a single "Engineering" tab. Feed Mill tabs
    // are pinned to an explicit id whitelist (not a "Feed Mill" name
    // match) because other sectors also contain "Feed Mill" in their name
    // — "Feed Mill SalesPoint (Sanebandhi)", "Feed Mill-2 (Mono)", "Feed
    // Mill-2 Depot (Mono)" — and should NOT get their own tab.
    const CENTRAL_SECTOR_ID = 3; // "Central Office(Farm)"
    const FEED_MILL_SECTOR_IDS = [59, 42]; // "Feed Mill-1 (Farm)", "Feed Mill-3 (Mono)"

    const [activeSectorTab, setActiveSectorTab] = useState('all');

    const sectorTabs = useMemo(() => {
      const allSectors = Array.isArray(allSectorsData) ? allSectorsData : [];

      const centralSector = allSectors.find(
        (sector) => Number(sector?.id) === CENTRAL_SECTOR_ID,
      );

      const engineeringSectors = allSectors.filter((sector) =>
        /engineering/i.test(String(sector?.name || "")),
      );

      const feedMillSectors = FEED_MILL_SECTOR_IDS.map((id) =>
        allSectors.find((sector) => Number(sector?.id) === id),
      ).filter(Boolean);

      const tabs = [{ key: "all", label: "All Requests", toSectorIds: [] }];

      if (centralSector) {
        tabs.push({
          key: "central",
          // `Name (SectorCode)` — the code is HRM-assigned and read-only.
          label: sectorLabel(centralSector, centralSector.name),
          toSectorIds: [Number(centralSector.id)].filter(Number.isFinite),
        });
      }

      if (engineeringSectors.length) {
        tabs.push({
          key: "engineering",
          label: "Engineering",
          toSectorIds: engineeringSectors
            .map((sector) => Number(sector?.id))
            .filter(Number.isFinite),
        });
      }

      // Each feed mill sector gets its own tab (not grouped together),
      // keyed by sector id so multiple feed mills stay distinct.
      feedMillSectors.forEach((sector) => {
        const sectorId = Number(sector?.id);

        if (!Number.isFinite(sectorId)) {
          return;
        }

        tabs.push({
          key: `feed_mill_${sectorId}`,
          // `Name (SectorCode)` — the code is HRM-assigned and read-only.
          label: sectorLabel(sector, sector.name),
          toSectorIds: [sectorId],
        });
      });

      return tabs;
    }, [allSectorsData]);

    const activeSectorTabConfig = useMemo(
      () =>
        sectorTabs.find((tab) => tab.key === activeSectorTab) || sectorTabs[0],
      [sectorTabs, activeSectorTab],
    );

    const handleTabChange = (tabKey) => {
      setActiveSectorTab(tabKey);
      setPage(1); // Reset to first page
    };
  
  if (!serviceRef.current) {
    serviceRef.current = new ProductRequestService();
  }

  const transportServiceRef = useRef(null);
  if (!transportServiceRef.current) {
    transportServiceRef.current = new TransportService();
  }

  const productRequestService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.productRequest.read],
    user?.permissions || [],
  );
  const canReadPrice = authorizationService.canRender(
    [permissions.productRequest.price],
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
  // Add `viewSecretName` under permissions.productRequest and grant it only
  // to users who are allowed to unmask secret-coded products.
  const canViewSecretName = Boolean(permissions.productRequest?.viewSecretName) &&
    authorizationService.canRender(
      [permissions.productRequest.viewSecretName],
      user?.permissions || [],
    );
  // On by default for permitted users; users without viewSecretName still only see the secretCode.
  const [revealSecretNames, setRevealSecretNames] = useState(true);
  // Items lists: "desc" = highest requested qty first, "asc" = lowest first.
  const [qtySortOrder, setQtySortOrder] = useState("desc");
  const resolveProductName = useCallback(
    (product, fallbackName) =>
      secretAwareProductName(
        product,
        fallbackName,
        canViewSecretName,
        revealSecretNames,
      ),
    [canViewSecretName, revealSecretNames],
  );
  const canReadStock =
    authorizationService.canRender(
      [permissions.stockManagement.read],
      user?.permissions || [],
    ) &&
    authorizationService.canRender(
      [permissions.sectorStock.read],
      user?.permissions || [],
    );
  const printView = useScmSummaryPrint("product_request_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: activeListFilters.search || undefined,
      status: activeListFilters.status || undefined,
      priority: activeListFilters.priority || undefined,
      categoryId: activeListFilters.categoryId || undefined,
      subCategoryId: activeListFilters.subCategoryId || undefined,
      productId: activeListFilters.productId || undefined,
      sectorId: activeListFilters.sectorId || undefined,
      dateRangeType:
        activeListFilters.startDate || activeListFilters.endDate
          ? activeListFilters.dateRangeType || "required"
          : undefined,
      startDate: activeListFilters.startDate || undefined,
      endDate: activeListFilters.endDate || undefined,
    }),
    fetchListPage: (params) => productRequestService.getAll(params),
    applyClientFilter: (rows) => filterRequestsByScope(rows, scope),
    transformRows: (rows) =>
      rows.map((row) =>
        row.vehicleId
          ? {
              ...row,
              vehicleName:
                vehicleLookup[String(row.vehicleId)] || `#${row.vehicleId}`,
            }
          : row,
      ),
  });
  const scope = useMemo(() => {
    const productIds = getScopedIds(records, "product");
    const companyIds = getScopedIds(records, "company");
    const sectorIds = resolveAccessibleSectorIdSet(user, records);
    const projectIds = getScopedIds(records, "project");

    return {
      companyIds,
      sectorIds,
      toSectorIds: sectorIds,
      projectIds,
      productIds,
      enforced: rowAccessStatus === "scoped" && !isAdminBypass,
    };
  }, [records, rowAccessStatus, isAdminBypass, user]);

  // Sector filter options are derived directly below from the raw sector
  // list (see sectorOptions / toSectorOptions), so the row-level scope only
  // needs sectorIds/toSectorIds here for filtering table rows.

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
    
    //  const productOptions = useMemo(() => {
    //   return (productData || []).map((product) => {
    //     // `value` stays the internal numeric id — that's what the backend
    //     // filter (`productId` query param) actually matches against
    //     // (see ProductRequestController: ->where('id', $request->input('productId'))).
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



//     const productOptions = useMemo(() => {
//   return (productData || []).map((product) => {
//     // Set value to the unique product code instead of the primary key ID
//     const productCode = product.productId ?? String(product.value ?? product.id);
//     const value = productCode; 
    
//     const productName = resolveProductName(
//       product,
//       product.label ?? product.name ?? product.productName ?? "Product",
//     );

//     return {
//       value,
//       label: `${productName}  |  ID: ${productCode}`,
//       productName,
//       productIdLabel: productCode,
//       categoryId: product.categoryId,
//       subCategoryId: product.subCategoryId,
//     };
//   });
// }, [productData, resolveProductName]);

const productOptions = useMemo(() => {
  return (productData || []).map((product) => {
    // Human-readable product code (e.g. "P261159") - display / search only.
    const productCode =
      product.productId ?? String(product.value ?? product.id);

    // The backend filter matches on the internal numeric id
    // (ProductRequestController: ->where('id', $request->input('productId'))),
    // so that is what the select must send as its value.
    const productValue = String(product.id ?? product.value ?? productCode);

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
          value: productValue,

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
        value: productValue,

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
      value: productValue,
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
      (product) => String(product.categoryId) === String(filters.categoryId),
    );
  }

  if (filters.subCategoryId) {
    data = data.filter(
      (product) => String(product.subCategoryId) === String(filters.subCategoryId),
    );
  }

  return data;
}, [productOptions, filters.categoryId, filters.subCategoryId]);
    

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
        Boolean(sector.isMainInventory) 
        // nameLower.includes("central office") ||
        // nameLower.includes("central store")
      ) {
        storeType = "Main Store";
        isMainStore = true;
      } else if (
        typeLower === "sub store" ||
        typeLower === "sub_store" ||
        // nameLower.includes("depot") ||
        sector.isSalesPoint
      ) {
        storeType = "Sub Store";
      }

      return {
        value: sectorId,
        searchLabel: `${sectorName} ${sectorCode} ${storeType}`,
        code: sectorCode,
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
              {sectorDisplay}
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

  const baseSectors = useMemo(
    () => (sectorData?.length ? sectorData : snapshotSectors || []),
    [sectorData, snapshotSectors],
  );

  // "Sector" filter = From Sector: only sectors assigned to this user
  // (UserManagesSectors), admin/superadmin bypass to everything — same
  // Stage A rule as SectorController::getSectorFilterList() on the backend.
  const sectorOptions = useMemo(() => {
    const assignedSectors = filterSectorOptionsByAccess(
      baseSectors,
      user,
      records,
    );

    return formatSectorOptions(assignedSectors);
  }, [baseSectors, user, records]);

  // "To Sector" filter: all approved sectors, no user-assignment filter —
  // sourced from allSectorsData (SectorController::getSectorList(), truly
  // unfiltered), not sectorData (which is assignment-scoped for everyone,
  // by design, everywhere else it's used).
  const toSectorOptions = useMemo(() => {
    return formatSectorOptions(allSectorsData || []);
  }, [allSectorsData]);

      useEffect(() => {
        fetchData("sectors");
        fetchData("allSectors");
        fetchData("categories");
        fetchData("subCategories");
        fetchData("products");
      }, [fetchData]);
    
      const handleSyncFilters = async () => {
        setFilterSyncing(true);
        try {
          await Promise.all([
            fetchData("sectors", { force: true }),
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


  // Same as Stock Issues: resolve vehicleId → number plate once on mount
  // via transport active list (value → label). Avoid request-gated lookup races.
  useEffect(() => {
    let active = true;

    transportServiceRef.current
      .getVehicleActiveList()
      .then((vehicles) => {
        if (!active) return;
        setVehicleLookup(
          Object.fromEntries(
            (vehicles || []).map((vehicle) => [
              String(vehicle.value),
              vehicle.label,
            ]),
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load vehicle list for name resolution:", err);
        if (active) setVehicleLookup({});
      });

    return () => {
      active = false;
    };
  }, []);

  // Consistent "#<id>" fallback wherever a request references a vehicle but the
  // lookup hasn't resolved a plate number yet.
  const getVehicleDisplayName = useCallback(
    (row) => {
      if (!row?.vehicleId) return "";
      return vehicleLookup[String(row.vehicleId)] || `#${row.vehicleId}`;
    },
    [vehicleLookup],
  );
    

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

  // Rows enriched with a resolved vehicle plate/name, used for print output
  // (list rows themselves resolve the name inline via getVehicleDisplayName).
  const printRequests = useMemo(
    () =>
      visibleRequests.map((row) =>
        row.vehicleId
          ? {
              ...row,
              vehicleName: vehicleLookup[String(row.vehicleId)] || `#${row.vehicleId}`,
            }
          : row,
      ),
    [visibleRequests, vehicleLookup],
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
          toSectorId: activeFilters.toSectorId || undefined,
          toSectorIds: activeSectorTabConfig?.toSectorIds?.length
            ? activeSectorTabConfig.toSectorIds.join(",")
            : undefined,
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
        setTotalRows(
          resolveServerPaginationTotal({
            meta: nextMeta,
            summary: response.summary,
            items: response.items,
          }),
        );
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
    [canRead, page, perPage, productRequestService, activeSectorTabConfig],
  );

  useEffect(() => {
    loadRequests(activeListFilters);
  }, [activeListFilters, activeSectorTabConfig, loadRequests]);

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

  // const handleFilterChange = (event) => {
  //   const { name, value } = event.target;
  //   setFilters((prev) => ({ ...prev, [name]: value }));
  // };

  //  handle filter change with cascading resets for dependent filters
  
  const handleFilterChange = (event) => {
  const { name, value } = event.target;

  setFilters((prev) => {
    const next = { ...prev, [name]: value };

    if (name === "categoryId") {
      next.subCategoryId = "";
      next.productId = "";
    } else if (name === "subCategoryId") {
      next.productId = "";
    }

    return next;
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
    transfer: "transfer", 
    reject: "reject", // any pending state -> rejected
    cancel: "cancel", // draft/submitted -> cancelled
  };
  const STATUS_OPTIONS = [
    { label: "Submit for Approval", value: "submit" },
    { label: "Sector Approve Request", value: "sectorApprove" },
    { label: "Approve Request", value: "approve" },
    { label: "Transfer Request", value: "transfer" },
    { label: "Reject Request", value: "reject" },
    { label: "Cancel Request", value: "cancel" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],

    submitted: ["approve", "reject", "cancel"],

    pending_sector_approval: ["approve", "reject", "cancel"],
    pending_procurement_approval: ["approve", "reject", "cancel"],
    pending_finance_approval: ["approve", "reject", "cancel"],

    approved: ["transfer", "cancel"],
    transfer: ["cancel"],
    acknowledged: [],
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
      key: "transfer",
      label: "Transfer",
      aliases: ["transfer"],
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


  const ITEM_STATUS_OPTIONS = [
  { label: "Pending", value: "pending" },
  // { label: "Approved", value: "approved" },
  { label: "Transfer", value: "transfer" },
  // { label: "Partially Issued", value: "partially_issued" },
  { label: "Partial Transfer", value: "partial_transfer" },
  { label: "Partial Purchase", value: "partial_purchase" },
  // { label: "Issued", value: "issued" },
  // { label: "Rejected", value: "rejected" },
  // { label: "Cancelled", value: "cancelled" },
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
    const sortedItems = sortItemsByRequestedQty(items, qtySortOrder);
const primaryItemName = resolveProductName(
  items[0]?.product,
  items[0]?.product?.productName || items[0]?.productName || "Product",
);

const [stockByProduct, setStockByProduct] = useState({});
const [stockLoading, setStockLoading] = useState(false);

const [stockByProductTo, setStockByProductTo] = useState({});
const [stockLoadingTo, setStockLoadingTo] = useState(false);

// Stock at the "FROM" sector (source of the request)
useEffect(() => {
  if (!canReadStock) return;
  const sectorId = data?.sector?.id;
  if (!sectorId) return;

  let cancelled = false;
  setStockLoading(true);

  stockServiceRef.current
    .getCurrentSnapshot({ sectorId, stockPool: "available" })
    .then((rows) => {
      if (cancelled) return;
      const totals = {};
      rows.forEach((row) => {
        const pid = row.productId;
        if (pid == null) return;
        totals[pid] = (totals[pid] || 0) + Number(row.availableQty || 0);
      });
      setStockByProduct(totals);
    })
    .catch((err) => console.error("Failed to load stock snapshot (from sector):", err))
    .finally(() => !cancelled && setStockLoading(false));

  return () => {
    cancelled = true;
  };
}, [data?.sector?.id]);

// Stock at the "TO" sector (destination of the request)
useEffect(() => {
  if (!canReadStock) return;
  const toSectorId = data?.toSector?.id;
  if (!toSectorId) return;

  let cancelled = false;
  setStockLoadingTo(true);

  stockServiceRef.current
    .getCurrentSnapshot({ sectorId: toSectorId, stockPool: "available" })
    .then((rows) => {
      if (cancelled) return;
      const totals = {};
      rows.forEach((row) => {
        const pid = row.productId;
        if (pid == null) return;
        totals[pid] = (totals[pid] || 0) + Number(row.availableQty || 0);
      });
      setStockByProductTo(totals);
    })
    .catch((err) => console.error("Failed to load stock snapshot (to sector):", err))
    .finally(() => !cancelled && setStockLoadingTo(false));

  return () => {
    cancelled = true;
  };
}, [data?.toSector?.id]);

// ----- Inline item status editing (dropdown per row + bulk "Update" button) -----

// draft[itemId] = status currently selected in that row's dropdown (defaults to item.status)
const [itemStatusDraft, setItemStatusDraft] = useState({});
const [itemStatusSaving, setItemStatusSaving] = useState(false);

// Re-sync the draft whenever the underlying item statuses actually change
// (e.g. after a reload), without wiping out in-progress edits on every render.
const itemsStatusFingerprint = items
  .map((it) => `${it.id}:${it.status}`)
  .join("|");

useEffect(() => {
  const initial = {};
  items.forEach((it) => {
    initial[it.id] = it.status;
  });
  setItemStatusDraft(initial);
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [itemsStatusFingerprint]);

// A product's "to sector" stock is insufficient when it's 0 or less than the requested qty.
const isToSectorStockInsufficient = (item) => {
  if (!canReadStock || stockLoadingTo) return false; // unknown yet — don't block
  const pid = item.product?.id ?? item.productId;
  if (pid == null) return false;
  const requestedQty = Number(item.requestedQty || 0);
  const toAvailable = stockByProductTo[pid] ?? 0;
  return toAvailable <= 0 || toAvailable < requestedQty;
};


const ITEM_STATUS_INELIGIBLE_REQUEST_STATUSES = [
  "draft",
  "pending_sector_approval",
  "rejected",
  "cancelled",
  "fulfilled",
];
const isRequestApprovedForItemStatus = !ITEM_STATUS_INELIGIBLE_REQUEST_STATUSES.includes(
  data?.status,
);

// Items whose dropdown value differs from the saved status AND are eligible to be saved
const changedItems = items.filter((it) => {
  const draftValue = itemStatusDraft[it.id];
  if (draftValue === undefined || draftValue === it.status) return false;
  if (!isRequestApprovedForItemStatus) return false;
  return !isToSectorStockInsufficient(it);
});

const handleItemStatusDraftChange = (itemId, nextStatus) => {
  if (!isRequestApprovedForItemStatus) {
    showInfoToast(
      `Item status can only be updated after the request has been approved. Current status: ${formatStatusLabel(data?.status)}.`,
    );
    return;
  }
  setItemStatusDraft((prev) => ({ ...prev, [itemId]: nextStatus }));
};

const handleBulkItemStatusUpdate = async () => {
  if (!isRequestApprovedForItemStatus) {
    showInfoToast(
      `Item status can only be updated after the request has been approved. Current status: ${formatStatusLabel(data?.status)}.`,
    );
    return;
  }
  if (changedItems.length === 0 || itemStatusSaving) return;

  setItemStatusSaving(true);
  try {
    const results = await Promise.allSettled(
      changedItems.map((it) =>
        productRequestService.updateItemStatus(
          data.id,
          it.id,
          itemStatusDraft[it.id],
        ),
      ),
    );

    const failedCount = results.filter((r) => r.status === "rejected").length;
    const successCount = results.length - failedCount;

    if (successCount > 0) {
      toast.success(
        `Updated status for ${successCount} item${successCount === 1 ? "" : "s"}.`,
      );
    }
    if (failedCount > 0) {
      toast.error(
        `${failedCount} item status update${failedCount === 1 ? "" : "s"} failed. Please try again.`,
      );
    }
  } catch (err) {
    toast.error(
      typeof productRequestService.getErrorMessage === "function"
        ? productRequestService.getErrorMessage(err)
        : "Failed to update item statuses.",
    );
  } finally {
    setItemStatusSaving(false);
    handleReload();
  }
};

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
            {changedItems.length > 0 && (
              <button
                type="button"
                disabled={itemStatusSaving}
                onClick={handleBulkItemStatusUpdate}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {itemStatusSaving ? (
                  <>
                    <Icon
                      icon="heroicons:arrow-path"
                      className="animate-spin text-sm"
                    />
                    Updating…
                  </>
                ) : (
                  <>
                    <Icon icon="heroicons:check" className="text-sm" />
                    Update {changedItems.length} Item
                    {changedItems.length === 1 ? "" : "s"}
                  </>
                )}
              </button>
            )}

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
          {(() => {
            const columnCount =
              5 + (canReadStock ? 1 : 0) + (canReadPrice ? 2 : 0);

            return (
          <table className="min-w-full table-fixed border-collapse text-sm">
            <thead>
              <tr>
                <Th className="w-[140px] max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                {canReadStock && canReadPrice && (
                    <Th className="w-[220px] whitespace-nowrap text-right">
                      Available Stock
                    </Th>
                  )}
                <Th className="w-[120px] whitespace-nowrap">Requested Qty</Th>

                <Th className="w-[100px] whitespace-nowrap">UOM</Th>
                <Th className="w-[90px] whitespace-nowrap text-center">Sample</Th>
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
                  <Td colSpan={columnCount} className="py-4 text-center text-slate-400">
                    No Product Request items found
                  </Td>
                </tr>
              )}

              {/*  ITEMS */}
              {sortedItems.map((item, index) => (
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
                    {canReadStock && canReadPrice && (
                  <Td className="text-left font-medium">
                    {(() => {
                      const insufficientStock = isToSectorStockInsufficient(item);
                      const currentValue = itemStatusDraft[item.id] ?? item.status;
                      const hasCurrentAsOption = ITEM_STATUS_OPTIONS.some(
                        (opt) => opt.value === item.status,
                      );
                      const isDisabled =
                        stockLoadingTo ||
                        insufficientStock ||
                        !isRequestApprovedForItemStatus;

                      return (
                        <div className="flex flex-col items-start gap-1">
                          <select
                            value={currentValue}
                            disabled={isDisabled}
                            onChange={(event) =>
                              handleItemStatusDraftChange(item.id, event.target.value)
                            }
                            title={
                              !isRequestApprovedForItemStatus
                                ? `Item status can only be updated after the request has been approved. Current status: ${formatStatusLabel(data?.status)}.`
                                : insufficientStock
                                ? "Insufficient stock at the To Sector — status can't be changed"
                                : "Select item status"
                            }
                            className={`rounded-full border px-2 py-1 text-xs font-semibold capitalize ${
                              isDisabled
                                ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500"
                                : "cursor-pointer border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-400"
                            }`}
                          >
                            {!hasCurrentAsOption && (
                              <option
                                value={item.status}
                                className="bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {formatStatusLabel(item.status)}
                              </option>
                            )}

                            {ITEM_STATUS_OPTIONS.map((opt) => (
                              <option
                                key={opt.value}
                                value={opt.value}
                                className="bg-white text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              >
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          {!isRequestApprovedForItemStatus ? (
                            <span className="text-[10px] font-medium text-red-500">
                              Not approved yet / Request fulfilled
                            </span>
                          ) : (
                            insufficientStock && (
                              <span className="text-[10px] font-medium text-red-500">
                                Insufficient stock
                              </span>
                            )
                          )}
                        </div>
                      );
                    })()}
                  </Td>   
                    )}               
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
                      resolveProductName(
                        item.product,
                        item.product?.secretCode ||
                          item.secretCode ||
                        item.product?.productName || item.productName || "Product",
                      ),
                      item.product?.productId || item.productId || "-",
                    ].join("-")}
                  </Td>
                    {canReadStock && (
                    <Td className="whitespace-nowrap text-right">
                {(() => {
                  const pid = item.product?.id ?? item.productId;
                  if (pid == null) return "—";

                  const requestedQty = Number(item.requestedQty || 0);
                  const uom = formatUomLabel(item);

                  // `Name (SectorCode)` — the code is HRM-assigned and read-only.
                  const fromSectorName = sectorLabel(
                    data?.sector,
                    data?.sector?.name || data?.sector?.salesPointName || "From Sector",
                  );
                  const toSectorName = sectorLabel(
                    data?.toSector,
                    data?.toSector?.name || data?.toSector?.salesPointName || "To Sector",
                  );

                  const fromAvailable = stockByProduct[pid] ?? 0;
                  const fromShort = fromAvailable < requestedQty;
                  const fromDisplay = stockLoading
                    ? "…"
                    : fromAvailable.toLocaleString();

                  const toAvailable = stockByProductTo[pid] ?? 0;
                  const toShort = toAvailable < requestedQty;
                  const toDisplay = stockLoadingTo
                    ? "…"
                    : toAvailable.toLocaleString();

                  return (
                    <span className="inline-flex flex-col items-end gap-0.5 leading-tight">
                      <span
                        className={
                          fromShort && !stockLoading
                            ? "font-semibold text-red-500"
                            : "text-slate-700 dark:text-slate-200"
                        }
                        title="Available stock at From Sector"
                      >
                        {fromSectorName}: {fromDisplay}
                        {uom ? ` ${uom}` : ""}
                      </span>
                      <span
                        className={
                          toShort && !stockLoadingTo
                            ? "font-semibold text-red-500"
                            : "text-slate-700 dark:text-slate-200"
                        }
                        title="Available stock at To Sector"
                      >
                        {toSectorName}: {toDisplay}
                        {uom ? ` ${uom}` : ""}
                      </span>
                    </span>
                  );
                })()}
              </Td>
                    )}

                  <Td className="whitespace-nowrap">{item.requestedQty}</Td>
                  <Td className="whitespace-nowrap">{formatUomLabel(item)}</Td>
                  <Td className="whitespace-nowrap text-center">
                    {item.withSample ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                        Yes
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-slate-500">
                        No
                      </span>
                    )}
                  </Td>
                  {canReadPrice && (
                    <>
                      <Td className="whitespace-nowrap text-right">
                        {Number(item.estimatedUnitPrice || 0).toLocaleString()}
                      </Td>

                      <Td className="whitespace-nowrap text-right font-semibold">
                        {Number(item.estimatedAmount || 0).toLocaleString()}
                      </Td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
            );
          })()}
        </div>
      </div>
    );
  }, [
    canReadPrice,
    canReadStock,
    formatStatusLabel,
    handleReload,
    productRequestService,
    resolveProductName,
    qtySortOrder,
  ]);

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
                {
                  ...row,
                  code: row.requestNo,
                  vehicleName: getVehicleDisplayName(row) || null,
                },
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
        name: "Vehicle",
        selector: (row) => row.vehicleId || "",
        sortable: true,
        width: "150px",
        hide: "sm",
        cell: (row) =>
          row.vehicleId ? (
            <div className="py-2 text-xs leading-5 text-slate-700 dark:text-slate-200">
              <div className="font-semibold">
                {getVehicleDisplayName(row)}
              </div>
              <div className="text-[10px] uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
                {row.requestType === "vehicle_maintenance"
                  ? "Maintenance"
                  : row.requestType === "transport"
                    ? "Transport"
                    : ""}
              </div>
            </div>
          ) : (
            <span className="text-xs text-slate-400 dark:text-slate-600">—</span>
          ),
      },
      {
        name: "Associated Items",
        selector: (row) => row.totalAmount,
        sortable: true,
        grow: 2.8,
        minWidth: "460px",
        cell: (row) => {
          const loadedItems = sortItemsByRequestedQty(
            Array.isArray(row.items) ? row.items : [],
            qtySortOrder,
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
                          {resolveProductName(
                            item.product,
                            item.product?.productName || item.productName || "Product",
                          )}{" "}
                          | {Number(item.requestedQty || 0).toLocaleString()}{" "}
                          {formatUomLabel(item, "")}
                        </span>
                        {item.withSample && (
                          <span
                            title="Sample required"
                            className="inline-flex flex-shrink-0 items-center rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                          >
                            Sample
                          </span>
                        )}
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
           {canReadPrice && (
              <div className="mt-1 border-t border-slate-200/70 pt-1 text-sm font-bold text-slate-800 dark:border-slate-700/70 dark:text-slate-100">
                Estimated Value: 
                {Number(row.totalAmount || 0).toLocaleString()}
              </div>
           )}
            </div>
          );
        },
      },
      
      {
        name: "Request Users",
        selector: (row) =>
          `${row.creator?.name || ""} ${row.submitter?.name || ""} ${row.approver?.name || ""}`,
        sortable: false,
        grow: 1.15,
        minWidth: "240px",
        cell: (row) => (
          <div className="py-2 text-left text-xs leading-6 text-slate-600 dark:text-slate-300 space-y-1">
            <div className="truncate">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Creator:
              </span>{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {row.creator?.name || "-"}
              </span>
            </div>

            <div className="truncate">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Submitter:
              </span>{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-100">
                {row.submitter?.name || "-"}
              </span>
            </div>

            <div className="truncate">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Approver:
              </span>{" "}
              <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                {row.approver?.name || "Pending"}
              </span>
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
      getVehicleDisplayName,
      handleDelete,
      handleEditAction,
      handleOpenDetailsInNewTab,
      page,
      perPage,
      printView.renderIdentifierButton,
      productRequestStatusBadgeLabel,
      resolveProductName,
      qtySortOrder,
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
     <ScmPageHeader title="Product Requests">
                {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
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

        <ScmActionButton
          icon={qtySortOrder === "desc" ? "heroicons:bars-arrow-down" : "heroicons:bars-arrow-up"}
          label={qtySortOrder === "desc" ? "Qty: Highest first" : "Qty: Lowest first"}
          variant="secondary"
          onClick={() => setQtySortOrder((prev) => (prev === "desc" ? "asc" : "desc"))}
        />

        {canViewSecretName && (
          <ScmActionButton
            icon={revealSecretNames ? "heroicons:eye-slash" : "heroicons:eye"}
            label={revealSecretNames ? "Hide Secret Names" : "Reveal Secret Names"}
            variant="secondary"
            onClick={() => setRevealSecretNames((prev) => !prev)}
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
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="product_request_summary_report"
          rows={resolvePrintRows(printView, printRequests)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : printRequests,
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
                    filterOption={(option, input) =>
                    (option.data.searchLabel || "")
                      .toLowerCase()
                      .includes(input.toLowerCase())
                  }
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
    content={
      <>
        <div className="font-semibold mb-1">Status Guide</div>
        <ul className="space-y-1 text-xs">
          <li><strong>Draft</strong>  Request is being prepared and not yet submitted.</li>
          <li><strong>Submitted</strong>  Request has been submitted for approval.</li>
          <li><strong>Pending Approval</strong>  Waiting for one or more approval levels.</li>
          <li><strong>Approved</strong>  Request has been fully approved.</li>
          <li><strong>Acknowledged</strong>  Approved request has been acknowledged for purchase fulfillment.</li>
          <li><strong>Transfer</strong>  Planner marked the request for stock transfer fulfillment.</li>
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
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      Product Request List
                      <InfoTooltip content="Use the chevron on any row to preview requested items inline. Use the View action to open full details in a new browser tab. Refreshing re-fetches from the server using the active filters." />
                    </span>
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800/60">
                      {sectorTabs.map((tab) => (
                        <button
                          key={tab.key}
                          type="button"
                          onClick={() => handleTabChange(tab.key)}
                          className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                            activeSectorTab === tab.key
                              ? "bg-white text-primary-600 shadow-sm dark:bg-slate-900 dark:text-primary-400"
                              : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  </div>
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
