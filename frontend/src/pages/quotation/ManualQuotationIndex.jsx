import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmFilterField,
  SCM_DEFAULT_PAGE_SIZE,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSectorBadge,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import {
  InputField,
  LabelField,
  SearchableSelect,
} from "@/components/ui/FromField";
import Icon from "@/components/ui/Icon";
import Tooltip from "@/components/ui/Tooltip";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import AuthorizationService from "@/services/AuthorizationService";
import QuotationService from "@/services/QuotationService";
import UserService from "@/services/UserService";
import VendorService from "@/services/VendorService";
import SectorService, { sectorLabel } from "@/services/SectorService";
import permissions from "@/constant/permissions";
import RequisitionRequestIdLines from "@/components/scm/RequisitionRequestIdLines";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import { toDateOnly, toDateTime } from "@/utils/dateOnly";

// Document type key registered in documentPrintComponentLoaders.js for
// ManualQuotationPrint / ManualQuotationSinglePrint. Update this if your
// registry uses a different key.
const MANUAL_QUOTATION_DOCUMENT_TYPE = "manual_quotation_summary_report";

const DEFAULT_FILTERS = {
  search: "",
  status: "",
  startDate: "",
  endDate: "",
  vendorId: "",
  sectorId: "",
};

const EMPTY_SUMMARY = {
  totalMatchingRows: 0,
  totalEstimatedAmount: 0,
  statusCounts: {},
};

const STATUS_OPTIONS = [
  { label: "All Statuses", value: "" },
  { label: "Draft", value: "draft" },
  { label: "Pending approval", value: "pending_approval" },
  { label: "Approved", value: "approved" },
  { label: "Selected", value: "selected" },
  { label: "Rejected", value: "rejected" },
  { label: "Submitted", value: "submitted" },
  { label: "Under review", value: "under_review" },
  { label: "Cancelled", value: "cancelled" },
];

// const STATUS_OPTIONS = [
//   { label: "All Statuses", value: "" },
//   { label: "Draft", value: "draft" },
//   { label: "Submitted", value: "submitted" },
//   { label: "Under Review", value: "under_review" },
//   { label: "Shortlisted", value: "shortlisted" },
//   { label: "Selected", value: "selected" },
//   { label: "Rejected", value: "rejected" },
//   { label: "Expired", value: "expired" },

// ];

function formatDateValue(value, includeTime = false) {
  return includeTime ? toDateTime(value) : toDateOnly(value);
}

function sanitizeFilters(source = {}) {
  return {
    search: String(source?.search || "").trim(),
    status: String(source?.status || ""),
    startDate: String(source?.startDate || ""),
    endDate: String(source?.endDate || ""),
    vendorId: String(source?.vendorId || ""),
    sectorId: String(source?.sectorId || ""),
  };
}

function unwrapSelector(res) {
  return Array.isArray(res) ? res : res?.data || [];
}

function mapVendorOptions(res) {
  return unwrapSelector(res).map((item) => ({
    value: String(item.id),
    label:
      item.display_name ||
      item.displayName ||
      item.legal_name ||
      item.legalName ||
      item.vendor_code ||
      item.name ||
      `Vendor ${item.id}`,
  }));
}

function mapSectorOptions(res) {
  return unwrapSelector(res).map((item) => ({
    value: String(item.id),
    label: sectorLabel(item, `Sector ${item.id}`),
  }));
}

function areFiltersEqual(left, right) {
  return (
    JSON.stringify(sanitizeFilters(left)) ===
    JSON.stringify(sanitizeFilters(right))
  );
}

function getItemCategoryName(item = {}) {
  return String(
    item?.product?.category?.name ||
      item?.category?.name ||
      item?.categoryName ||
      "",
  ).trim();
}

function mergeUniqueItems(quotations = []) {
  const seen = new Set();
  const list = [];
  for (const q of quotations) {
    for (const item of q.items || []) {
      const key = `${item.prItemId || ""}:${item.productId || item.product?.id || item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(item);
    }
  }
  return list;
}
function groupQuotationLinesByProduct(quotations = []) {
  const productMap = new Map();

  for (const quotation of quotations) {
    const items = Array.isArray(quotation.items) ? quotation.items : [];

    for (const item of items) {
      const productId = item?.productId || item?.product?.id || item?.id;

      const productName =
        item?.productName ||
        item?.product?.productName ||
        item?.product?.name ||
        `Product #${productId || "?"}`;

      const productGroupKey =
        productId != null ? `id:${productId}` : `name:${productName}`;

      // create product group
      if (!productMap.has(productGroupKey)) {
        productMap.set(productGroupKey, {
          productGroupKey,
          productId,
          productName,
          lines: [],
        });
      }

      const productGroup = productMap.get(productGroupKey);

      // MERGE SAME VENDOR + SAME QUOTATION
      const vendorKey = `${
        quotation.vendorId || quotation.vendorName
      }-${quotation.id}`;

      let existingLine = productGroup.lines.find(
        (line) => line.vendorMergeKey === vendorKey,
      );

      if (existingLine) {
        // cumulative quantity
        existingLine.quantity += Number(item?.quantity || 0);
        existingLine.warrantyDays = Math.max(
          existingLine.warrantyDays || 0,
          Number(item?.warrantyDays || 0),
        );
        // cumulative amount
        existingLine.amount += Number(item?.amount || 0);
      } else {
        productGroup.lines.push({
          vendorMergeKey: vendorKey,
          productGroupKey,

          quotation,
          item,

          vendorName: quotation.vendorName || "-",

          quotationCode: quotation.code || quotation.quotationNo || "-",

          quantity: Number(item?.quantity || 0),
          warrantyDays: Number(item?.warrantyDays || 0),

          uom: item?.uom || item?.unit || "",

          unitPrice: Number(item?.unitPrice || 0),

          taxRate: Number(item?.taxRate || 0),

          discount: Number(item?.discount || 0),

          leadTimeDays: Number(item?.leadTimeDays || 0),

          amount: Number(item?.amount || 0),

          status: quotation.status,
        });
      }
    }
  }

  return Array.from(productMap.values()).sort((a, b) =>
    String(a.productName).localeCompare(String(b.productName)),
  );
}
function getLineVendorKey(line) {
  const id = line?.quotation?.vendorId;
  if (id != null && id !== "") return `id:${id}`;
  return `name:${String(line?.vendorName || "").trim()}`;
}

function prepareLinesForVendorRowspan(lines = []) {
  const sorted = [...lines].sort((a, b) => {
    const v = getLineVendorKey(a).localeCompare(getLineVendorKey(b));
    if (v !== 0) return v;
    return String(a.quotationCode).localeCompare(String(b.quotationCode));
  });
  const counts = new Map();
  for (const line of sorted) {
    const key = getLineVendorKey(line);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const started = new Set();
  return sorted.map((line) => {
    const key = getLineVendorKey(line);
    const isFirst = !started.has(key);
    if (isFirst) started.add(key);
    return {
      line,
      showVendorCell: isFirst,
      vendorRowSpan: isFirst ? counts.get(key) : 0,
    };
  });
}

function getProductRequestedQty(productGroup) {
  const seen = new Set();
  let total = 0;
  for (const line of productGroup?.lines || []) {
    const prItem = line?.item?.prItem;
    const prItemId = prItem?.id ?? line?.item?.prItemId;
    if (prItemId == null || seen.has(prItemId)) continue;
    seen.add(prItemId);
    const qty = Number(prItem?.quantity);
    if (Number.isFinite(qty) && qty > 0) total += qty;
  }
  return total > 0 ? total : null;
}

function getPrSelectionKey(group) {
  return group?._groupKey || (group?.prId != null ? `pr:${group.prId}` : `group:${group?.id}`);
}

/**
 * Groups quotations by PR. The API returns quotations newest-first, and Map
 * keeps first-seen order, so a PR group is ranked by its newest quotation:
 * a freshly created quotation always puts its PR group at the top.
 */
function groupQuotationsByPr(quotations = []) {
  const map = new Map();
  for (const q of quotations) {
    const prId = q.prId;
    const key = prId != null && prId !== "" ? `pr:${prId}` : `q:${q.id}`;
    if (!map.has(key)) {
      map.set(key, {
        id: `group-${key.replace(/[^a-zA-Z0-9]+/g, "-")}`,
        _groupKey: key,
        prId: prId ?? null,
        prNo: q.purchaseRequisition?.prNo || q.prRef || null,
        quotations: [],
        purchaseRequisition: null,
      });
    }
    const g = map.get(key);
    g.quotations.push(q);
    if (!g.purchaseRequisition && q.purchaseRequisition) {
      g.purchaseRequisition = q.purchaseRequisition;
      if (!g.prNo) {
        g.prNo = q.purchaseRequisition?.prNo || null;
      }
    }
  }
  return Array.from(map.values());
}

function pickSector(row) {
  const prs = row.purchaseRequisition;
  if (prs?.sector) return prs.sector;
  const first = row.quotations?.[0];
  if (first?.sector) return first.sector;
  return null;
}

function pickSectorLabel(row) {
  const sector = pickSector(row);
  return sector?.name || sector?.salesPointName || "No sector";
}

export default function ManualQuotationIndex() {
  const navigate = useNavigate();
  const quotationServiceRef = useRef(null);
  const vendorServiceRef = useRef(null);
  const sectorServiceRef = useRef(null);
  const { user } = useSelector((state) => state.auth);
  const [quotationRows, setQuotationRows] = useState([]);
  /** @type {[{[prKey: string]: {[itemId: number]: {quotationId: number, productGroupKey: string, awardedQty: number}}}]} */
  const [selectedLinesByPr, setSelectedLinesByPr] = useState({});
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
  const [approvers, setApprovers] = useState([]);
  const [selectedApproverId, setSelectedApproverId] = useState("");
  const [filterSyncing, setFilterSyncing] = useState(false);
  const [actionLoadingKey, setActionLoadingKey] = useState("");
  const [vendorOptions, setVendorOptions] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const userServiceRef = useRef(null);
  const hierarchy = useProductHierarchyFilters();

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.quotation.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.quotation.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.quotation.update],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.quotation.approve],
    user?.permissions || [],
  );
  const canReject = authorizationService.canRender(
    [permissions.quotation.reject],
    user?.permissions || [],
  );
  const canViewPr = authorizationService.canRender(
    [permissions.purchaseRequisition.read],
    user?.permissions || [],
  );
  const canCreatePo = authorizationService.canRender(
    [permissions.purchaseOrder.create],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.quotation.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint(MANUAL_QUOTATION_DOCUMENT_TYPE, {
    canPrint,
    buildListParams: () => ({
      captureSource: "phone_pr",
      search: activeListFilters.search || undefined,
      status: activeListFilters.status || undefined,
      startDate: activeListFilters.startDate || undefined,
      endDate: activeListFilters.endDate || undefined,
      vendorId: activeListFilters.vendorId || undefined,
      sectorId: activeListFilters.sectorId || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => quotationService.getAll(params),
    transformRows: (rows) => groupQuotationsByPr(rows),
  });

  if (!quotationServiceRef.current) {
    quotationServiceRef.current = new QuotationService();
  }
  if (!vendorServiceRef.current) {
    vendorServiceRef.current = new VendorService();
  }
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }
  if (!userServiceRef.current) {
    userServiceRef.current = new UserService();
  }
  const quotationService = quotationServiceRef.current;
  const userService = userServiceRef.current;

  const activeListFilters = useMemo(
    () => sanitizeFilters(appliedFilters),
    [appliedFilters],
  );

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

  const loadQuotations = useCallback(
    async (activeFilters) => {
      if (!canRead) {
        setQuotationRows([]);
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
        const response = await quotationService.getAll({
          captureSource: "phone_pr",
          search: activeFilters.search || undefined,
          status: activeFilters.status || undefined,
          startDate: activeFilters.startDate || undefined,
          endDate: activeFilters.endDate || undefined,
          vendorId: activeFilters.vendorId || undefined,
          sectorId: activeFilters.sectorId || undefined,
          ...hierarchy.queryParams,
          page,
          limit: perPage,
        });
        setQuotationRows(response.items || []);
        setSelectedLinesByPr({});
        setSummary(
          response.summary && typeof response.summary === "object"
            ? { ...EMPTY_SUMMARY, ...response.summary }
            : EMPTY_SUMMARY,
        );
        const nextMeta = response.meta || {};
        setMeta(nextMeta);
        setTotalRows(resolveServerPaginationTotal({ meta: nextMeta, summary: response.summary, items: response.items ?? response.data ?? [] }));
      } catch (err) {
        setError(
          quotationService.getErrorMessage(
            err,
            "Failed to load manual quotations",
          ),
        );
        setQuotationRows([]);
        setSummary(EMPTY_SUMMARY);
        setMeta({});
        setTotalRows(0);
      } finally {
        setLoading(false);
      }
    },
    [canRead, page, perPage, quotationService, hierarchy.queryParams],
  );

  useEffect(() => {
    loadQuotations(activeListFilters);
  }, [loadQuotations, activeListFilters, hierarchy.appliedKey]);

  useEffect(() => {
    let active = true;

    Promise.all([
      vendorServiceRef.current.getSelector(),
      sectorServiceRef.current.getSelector(),
    ])
      .then(([vendorRes, sectorRes]) => {
        if (!active) {
          return;
        }
        setVendorOptions(mapVendorOptions(vendorRes));
        setSectorOptions(mapSectorOptions(sectorRes));
      })
      .catch((err) => {
        console.error("Failed to load manual quotation filter options:", err);
        if (active) {
          setVendorOptions([]);
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const loadApprovers = async () => {
      try {
        const users = await userService.getSelector();
        if (!mounted) return;
        const options = (users || []).map((entry) => ({
          value: String(entry.id),
          label: `${entry.username || entry.name || entry.email || `User ${entry.id}`}`,
        }));
        setApprovers(options);
        const currentUserId = user?.id != null ? String(user.id) : "";
        if (currentUserId && options.some((option) => String(option.value) === currentUserId)) {
          setSelectedApproverId(currentUserId);
        }
        // Do not auto-pick options[0] — that assigned the wrong approver.
      } catch (_err) {
        // keep self fallback
      }
    };
    loadApprovers();
    return () => {
      mounted = false;
    };
  }, [userService, user?.id]);

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const handleReset = () => {
    hierarchy.reset();
    const nextFilters = { ...DEFAULT_FILTERS };
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    if (
      page === 1 &&
      areFiltersEqual(activeListFilters, nextFilters) &&
      hierarchy.appliedKey === "|||"
    ) {
      loadQuotations(nextFilters);
      return;
    }
    setPage(1);
  };

  const handleSearch = () => {
    const draftHierarchyKey = `${hierarchy.categoryId}|${hierarchy.subCategoryId}|${hierarchy.childCategoryId}|${hierarchy.productId}`;
    hierarchy.apply();
    const nextFilters = sanitizeFilters(filters);
    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    if (
      page === 1 &&
      areFiltersEqual(activeListFilters, nextFilters) &&
      hierarchy.appliedKey === draftHierarchyKey
    ) {
      loadQuotations(nextFilters);
      return;
    }
    setPage(1);
  };

  const handleFilterSync = async () => {
    setFilterSyncing(true);
    try {
      await loadQuotations(activeListFilters);
    } finally {
      setFilterSyncing(false);
    }
  };

  const togglePrLineSelection = useCallback((prKey, line, checked) => {
    const itemId = Number(line?.item?.id);
    const quotationId = Number(line?.quotation?.id);
    if (!Number.isFinite(itemId) || itemId <= 0 || !prKey) return;
    const productGroupKey =
      line?.productGroupKey ||
      (line?.item?.productId != null
        ? `id:${line.item.productId}`
        : `name:${line?.item?.productName || ""}`);
    const quotedQty = Number(line?.quantity || 0);

    setSelectedLinesByPr((prev) => {
      const current = { ...(prev[prKey] || {}) };
      if (checked) {
        current[itemId] = {
          quotationId,
          productGroupKey,
          awardedQty: quotedQty > 0 ? quotedQty : 1,
        };
      } else {
        delete current[itemId];
      }
      const next = { ...prev };
      if (Object.keys(current).length) {
        next[prKey] = current;
      } else {
        delete next[prKey];
      }
      return next;
    });
  }, []);

  const setPrLineAwardQty = useCallback((prKey, itemId, awardedQty) => {
    const id = Number(itemId);
    if (!prKey || !Number.isFinite(id)) return;
    setSelectedLinesByPr((prev) => {
      const current = { ...(prev[prKey] || {}) };
      if (!current[id]) return prev;
      current[id] = {
        ...current[id],
        awardedQty: Number(awardedQty),
      };
      return { ...prev, [prKey]: current };
    });
  }, []);

  const clearPrSelection = useCallback((prKey) => {
    setSelectedLinesByPr((prev) => {
      if (!prev[prKey]) return prev;
      const next = { ...prev };
      delete next[prKey];
      return next;
    });
  }, []);

  const runQuotationAction = async (
    row,
    actionKey,
    actionFn,
    successMessage,
    errorMessage,
  ) => {
    const key = `${row.id}:${actionKey}`;
    setActionLoadingKey(key);
    try {
      await actionFn();
      toast.success(successMessage);
      await loadQuotations(activeListFilters);
    } catch (err) {
      toast.error(quotationService.getErrorMessage(err, errorMessage));
    } finally {
      setActionLoadingKey((current) => (current === key ? "" : current));
    }
  };

  const handleSubmitForApproval = (row) =>
    runQuotationAction(
      row,
      "submit",
      () =>
        quotationService.submitPhonePr(row.id, {
          assignedToUserId: selectedApproverId || user?.id,
        }),
      "Submitted for approval",
      "Failed to submit for approval",
    );

  const handleCancelAllForPr = useCallback(
    async (group) => {
      const cancellable = (group?.quotations || []).filter(
        (q) => !["cancelled", "rejected", "expired"].includes(q.status),
      );

      if (!cancellable.length) {
        toast.error("No cancellable quotations on this purchase requisition.");
        return;
      }

      const prLabel = group?.purchaseRequisition?.prNo || "this purchase requisition";
      const confirmed = window.confirm(
        `Cancel all ${cancellable.length} vendor quotation${cancellable.length === 1 ? "" : "s"} under ${prLabel}? This cannot be undone.`,
      );
      if (!confirmed) return;

      const prKey = getPrSelectionKey(group);
      const loadingKey = `${prKey}:cancel-all`;
      setActionLoadingKey(loadingKey);
      try {
        const results = await Promise.allSettled(
          cancellable.map((q) => quotationService.cancel(q.id, {})),
        );
        const failed = results.filter((r) => r.status === "rejected");

        if (failed.length === cancellable.length) {
          toast.error(
            quotationService.getErrorMessage(
              failed[0]?.reason,
              "Failed to cancel quotations. They may already have completed goods receiving.",
            ),
          );
        } else if (failed.length > 0) {
          toast.error(
            `${failed.length} of ${cancellable.length} quotation(s) could not be cancelled (goods receiving already completed).`,
          );
        } else {
          toast.success("All vendor quotations on this purchase requisition were cancelled.");
        }

        await loadQuotations(activeListFilters);
      } catch (err) {
        toast.error(quotationService.getErrorMessage(err, "Failed to cancel quotations"));
      } finally {
        setActionLoadingKey((current) => (current === loadingKey ? "" : current));
      }
    },
    [activeListFilters, loadQuotations, quotationService],
  );

  const handleSubmitAllForApproval = useCallback(
    async (group) => {
      const prId = group?.prId ?? group?.purchaseRequisition?.id;
      if (prId == null || prId === "") {
        toast.error("Purchase requisition is required to submit quotations.");
        return;
      }
      const prKey = getPrSelectionKey(group);
      const loadingKey = `${prKey}:submit-all`;
      setActionLoadingKey(loadingKey);
      try {
        await quotationService.submitAllPhonePr({
          prId: Number(prId),
          assignedToUserId: selectedApproverId || user?.id,
        });
        toast.success("All draft quotations submitted for approval.");
        await loadQuotations(activeListFilters);
      } catch (err) {
        toast.error(
          quotationService.getErrorMessage(
            err,
            "Failed to submit quotations for approval",
          ),
        );
      } finally {
        setActionLoadingKey((current) =>
          current === loadingKey ? "" : current,
        );
      }
    },
    [
      activeListFilters,
      loadQuotations,
      quotationService,
      selectedApproverId,
      user?.id,
    ],
  );

  const handleBatchApproveAndSubmit = useCallback(
    async (group, productGroups = []) => {
      const prKey = getPrSelectionKey(group);
      const selection = selectedLinesByPr[prKey] || {};
      const entries = Object.entries(selection);
      if (!entries.length) {
        toast.error("Select at least one quotation line to approve.");
        return;
      }

      const prId = group?.prId ?? group?.purchaseRequisition?.id;
      if (prId == null || prId === "") {
        toast.error("Purchase requisition is required to approve selections.");
        return;
      }

      const lineByItemId = new Map();
      for (const productGroup of productGroups) {
        for (const line of productGroup.lines || []) {
          const itemId = Number(line?.item?.id);
          if (Number.isFinite(itemId) && itemId > 0) {
            lineByItemId.set(itemId, { line, productGroup });
          }
        }
      }

      const awardedByProduct = new Map();
      for (const [itemIdRaw, meta] of entries) {
        const itemId = Number(itemIdRaw);
        const found = lineByItemId.get(itemId);
        const quotedQty = Number(found?.line?.quantity || 0);
        const awardedQty = Number(meta.awardedQty);
        if (!Number.isFinite(awardedQty) || awardedQty <= 0) {
          toast.error("Award quantity must be greater than zero for each selected line.");
          return;
        }
        if (quotedQty > 0 && awardedQty - quotedQty > 0.0001) {
          toast.error(
            `Award quantity cannot exceed quoted quantity (${quotedQty.toLocaleString()}).`,
          );
          return;
        }
        const pgKey =
          meta.productGroupKey || found?.productGroup?.productGroupKey || "";
        awardedByProduct.set(
          pgKey,
          (awardedByProduct.get(pgKey) || 0) + awardedQty,
        );
      }

      for (const productGroup of productGroups) {
        const pgKey = productGroup.productGroupKey;
        const selectedSum = awardedByProduct.get(pgKey);
        if (selectedSum == null) continue;
        const requested = getProductRequestedQty(productGroup);
        if (requested != null && selectedSum - requested > 0.0001) {
          toast.error(
            `Total award quantity for ${productGroup.productName} (${selectedSum.toLocaleString()}) exceeds requested quantity (${requested.toLocaleString()}).`,
          );
          return;
        }
      }

      const loadingKey = `${prKey}:batch-approve`;
      setActionLoadingKey(loadingKey);
      try {
        await quotationService.approvePhonePrBatch({
          prId: Number(prId),
          lines: entries.map(([itemId, meta]) => ({
            quotationItemId: Number(itemId),
            awardedQty: Number(meta.awardedQty),
          })),
        });
        toast.success(
          "Selected quotations approved; unselected pending quotations cancelled.",
        );
        clearPrSelection(prKey);
        await loadQuotations(activeListFilters);
      } catch (err) {
        toast.error(
          quotationService.getErrorMessage(
            err,
            "Failed to approve selected quotations",
          ),
        );
      } finally {
        setActionLoadingKey((current) =>
          current === loadingKey ? "" : current,
        );
      }
    },
    [
      activeListFilters,
      clearPrSelection,
      loadQuotations,
      quotationService,
      selectedLinesByPr,
    ],
  );

  const handleOpenQuotationDetails = useCallback((event, quotationId) => {
  event.stopPropagation();
  if (!quotationId) return;

  window.open(
    `/quotation-details/${quotationId}`,
    "_blank",
    "noopener,noreferrer",
  );
}, []);
  

  const groupedRows = useMemo(
    () => groupQuotationsByPr(quotationRows),
    [quotationRows],
  );

  const metrics = useMemo(() => {
    const statusCounts = summary?.statusCounts || {};
    const pendingApproval = Number(statusCounts.pending_approval || 0);
    const draft = Number(statusCounts.draft || 0);
    return {
      total: Number(
        summary?.totalMatchingRows ?? meta?.total ?? totalRows ?? 0,
      ),
      draft,
      pending: pendingApproval,
      approved:
        Number(statusCounts.approved || 0) + Number(statusCounts.selected || 0),
      actionQueue: draft + pendingApproval,
      totalValue: Number(summary?.totalEstimatedAmount || 0),
    };
  }, [summary, meta?.total, totalRows]);

  const statCards = useMemo(
    () => [
      {
        label: "Total",
        value: metrics.total,
        tooltip:
          "Total manual quotations matching the active filters (not grouped rows).",
        iconBg:
          "bg-violet-50 text-violet-600 dark:bg-violet-900/30 dark:text-violet-300",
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
              d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25z"
            />
          </svg>
        ),
      },
      {
        label: "Draft",
        value: metrics.draft,
        tooltip: "Quotations still in draft within the current filter window.",
        iconBg:
          "bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300",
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
        tooltip: "Quotations awaiting approval.",
        iconBg: "bg-sky-50 text-sky-600 dark:bg-sky-900/30 dark:text-sky-300",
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
        tooltip: "Approved or selected quotations matching filters.",
        iconBg:
          "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300",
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
        label: "Action queue",
        value: metrics.actionQueue,
        tooltip:
          "Draft plus pending approval — typically ready for submit or review.",
        iconBg:
          "bg-rose-50 text-rose-600 dark:bg-rose-900/30 dark:text-rose-300",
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
        label: "Total value",
        value: new Intl.NumberFormat("en-US", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(metrics.totalValue),
        tooltip:
          "Sum of grand totals for quotations matching the active filters.",
        iconBg:
          "bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300",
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
    [metrics],
  );

  const activeFilterCount = Object.entries(filters).filter(([, value]) =>
    Boolean(value),
  ).length;

  const ManualQuotationExpandedRow = useCallback(
    ({ data: group }) => {
      const qlist = group?.quotations || [];
      const productGroups = groupQuotationLinesByProduct(qlist);
      const prKey = getPrSelectionKey(group);
      const prSelection = selectedLinesByPr[prKey] || {};
      const selectionActive = Object.keys(prSelection).length > 0;
      const batchLoadingKey = `${prKey}:batch-approve`;
      const batchBusy = actionLoadingKey === batchLoadingKey;
      const hasDraftQuotations = qlist.some((q) => q.status === "draft");
      const submitAllLoadingKey = `${prKey}:submit-all`;
      const submitAllBusy = actionLoadingKey === submitAllLoadingKey;
      const cancelAllLoadingKey = `${prKey}:cancel-all`;
      const cancelAllBusy = actionLoadingKey === cancelAllLoadingKey;

      const renderActionButton = (
        row,
        actionKey,
        label,
        className,
        onClick,
        visible = true,
      ) => {
        if (!visible) return null;
        const loadingKey = `${row.id}:${actionKey}`;
        const busy = actionLoadingKey === loadingKey;
        return (
          <button
            type="button"
            disabled={Boolean(actionLoadingKey)}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
            onClick={onClick}
          >
            {busy ? (
              <Icon
                icon="heroicons:arrow-path"
                className="h-3.5 w-3.5 animate-spin"
              />
            ) : null}
            {busy ? "Working…" : label}
          </button>
        );
      };

      const renderQuotationLineActions = (row) => (
        <div
          className="flex flex-wrap gap-1 py-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {renderActionButton(
            row,
            "details",
            "Details",
            "border-sky-300 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-700 dark:bg-sky-900/30 dark:text-sky-200",
            () => navigate(`/quotation-details/${row.id}`),
            true,
          )}
          {renderActionButton(
            row,
            "edit",
            "Edit",
            "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-200",
            () => navigate(`/manual-quotations-update/${row.id}`),
            canUpdate && row.status === "draft",
          )}
          {/* {renderActionButton(
            row,
            "submit",
            "Submit",
            "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200",
            () => handleSubmitForApproval(row),
            canUpdate && row.status === "draft",
          )} */}
          {canCreatePo &&
          (row.status === "selected" || row.status === "approved") ? (
            <button
              type="button"
              disabled={Boolean(actionLoadingKey)}
              className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-violet-700 dark:bg-violet-900/30 dark:text-violet-200"
              onClick={() =>
                navigate(`/purchase-order-create?quotationId=${row.id}`)
              }
            >
              Create PO
            </button>
          ) : null}
        </div>
      );

      return (
        <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Manual quotations by product
              </div>
              <div className="truncate text-xs text-slate-500">
                {group?.purchaseRequisition?.prNo || "Purchase request"} ·{" "}
                {qlist.length} quotation
                {qlist.length === 1 ? "" : "s"} · {productGroups.length} product
                {productGroups.length === 1 ? "" : "s"}
                {selectionActive ? (
                  <span className="text-teal-600 dark:text-teal-300">
                    {" "}
                    · {Object.keys(prSelection).length} line
                    {Object.keys(prSelection).length === 1 ? "" : "s"} selected
                  </span>
                ) : null}
              </div>
            </div>
            {canUpdate ? (
              <div
                className="flex flex-wrap items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={Boolean(actionLoadingKey)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-rose-700 dark:bg-rose-900/40 dark:text-rose-200"
                  onClick={() => handleCancelAllForPr(group)}
                  title="Cancel every vendor quotation on this purchase requisition (blocked if goods receiving is already complete)"
                >
                  {cancelAllBusy ? (
                    <Icon
                      icon="heroicons:arrow-path"
                      className="h-3.5 w-3.5 animate-spin"
                    />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                  )}
                  {cancelAllBusy ? "Cancelling…" : "Cancel quotations"}
                </button>
              </div>
            ) : null}
            {canUpdate ? (
              <div
                className="flex flex-wrap items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={Boolean(actionLoadingKey)}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-100"
                  onClick={() => handleSubmitAllForApproval(group)}
                  title="Submit every draft vendor quotation on this purchase request for approval at once"
                >
                  {submitAllBusy ? (
                    <Icon
                      icon="heroicons:arrow-path"
                      className="h-3.5 w-3.5 animate-spin"
                    />
                  ) : null}
                  {submitAllBusy ? "Submitting…" : "Submit all for approval"}
                </button>
              </div>
            ) : null}
            {selectionActive ? (
              <div
                className="flex flex-wrap items-center gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={Boolean(actionLoadingKey)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  onClick={() => clearPrSelection(prKey)}
                >
                  Clear selection
                </button>
                {canApprove ? (
                  <button
                    type="button"
                    disabled={Boolean(actionLoadingKey)}
                    className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-teal-700 dark:bg-teal-900/40 dark:text-teal-100"
                    onClick={() =>
                      handleBatchApproveAndSubmit(group, productGroups)
                    }
                  >
                    {batchBusy ? (
                      <Icon
                        icon="heroicons:arrow-path"
                        className="h-3.5 w-3.5 animate-spin"
                      />
                    ) : null}
                    {batchBusy ? "Working…" : "Approve & Submit"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="space-y-4 p-4">
            {productGroups.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-400">
                No quotation line items in this group
              </p>
            ) : (
              productGroups.map((productGroup) => {
                const prepared = prepareLinesForVendorRowspan(
                  productGroup.lines,
                );
                const requestedQty = getProductRequestedQty(productGroup);
                const selectedInGroup = prepared.filter(({ line }) => {
                  const itemId = Number(line?.item?.id);
                  return (
                    Number.isFinite(itemId) &&
                    itemId > 0 &&
                    Boolean(prSelection[itemId])
                  );
                }).length;
                const showAwardQtyInputs = selectedInGroup >= 2;

                return (
                  <section
                    key={
                      productGroup.productGroupKey ||
                      productGroup.productId ||
                      productGroup.productName
                    }
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950/40"
                  >
                    <div className="border-b border-slate-200 bg-slate-100/80 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60">
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {productGroup.productName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {productGroup.lines.length} vendor quotation
                        {productGroup.lines.length === 1 ? "" : "s"}
                        {requestedQty != null
                          ? ` · Requested qty ${requestedQty.toLocaleString()}`
                          : ""}
                        {selectedInGroup > 0
                          ? ` · ${selectedInGroup} selected`
                          : ""}
                      </p>
                    </div>
                    <div className="overflow-x-auto p-3 pt-2">
                      <table className="min-w-full border-collapse text-sm">
                        <thead>
                          <tr>
                            <Th className="w-[56px] text-center">
                              <span className="inline-flex items-center justify-center gap-0.5">
                                Select
                                <InfoTooltip content="Select pending-approval vendor lines for this purchase request. Actions appear on the Manual quotations by product header. Approve & Submit awards selected lines and cancels other pending quotations on this PR." />
                              </span>
                            </Th>
                            <Th className="text-left">Vendor</Th>
                            <Th className="w-[110px] text-left">Quotation</Th>
                            <Th className="w-[70px] text-right">
                              Warranty Days
                            </Th>
                            <Th className="w-[70px] text-right">Qty</Th>
                            <Th className="w-[90px] text-right">Award qty</Th>
                            <Th className="w-[90px] text-right">Unit price</Th>
                            <Th className="w-[60px] text-right">Tax %</Th>
                            <Th className="w-[60px] text-right">Disc</Th>
                            <Th className="w-[60px] text-right">Lead</Th>
                            <Th className="w-[90px] text-right">Line amt</Th>
                            <Th className="w-[120px] text-left">Status</Th>
                            {!selectionActive ? (
                              <Th className="w-[220px] text-left">Actions</Th>
                            ) : null}
                          </tr>
                        </thead>
                        <tbody>
                          {prepared.map(
                            (
                              { line, showVendorCell, vendorRowSpan },
                              lineIndex,
                            ) => {
                              const row = line.quotation;
                              const item = line.item;
                              const itemId =
                                item?.id != null ? Number(item.id) : null;
                              const hasItemId =
                                itemId != null && Number.isFinite(itemId);
                              const selectable =
                                canApprove &&
                                row?.status === "pending_approval" &&
                                hasItemId;
                              const selectedMeta = hasItemId
                                ? prSelection[itemId]
                                : null;
                              const isSelected = Boolean(selectedMeta);
                              const awardQtyValue = isSelected
                                ? Number(selectedMeta.awardedQty)
                                : item?.awardedQty != null
                                  ? Number(item.awardedQty)
                                  : null;
                              const displayAmount =
                                isSelected &&
                                Number.isFinite(awardQtyValue) &&
                                line.quantity > 0
                                  ? (line.amount * awardQtyValue) /
                                    line.quantity
                                  : line.amount;

                              return (
                                <tr
                                  key={`${row.id}-${item?.id ?? lineIndex}`}
                                  className={`border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40 ${
                                    isSelected
                                      ? "bg-teal-50/40 dark:bg-teal-950/20"
                                      : ""
                                  }`}
                                >
                                  <Td className="text-center align-middle">
                                    {selectable ? (
                                      <input
                                        type="checkbox"
                                        className="h-4 w-4"
                                        checked={isSelected}
                                        onChange={(e) =>
                                          togglePrLineSelection(
                                            prKey,
                                            line,
                                            e.target.checked,
                                          )
                                        }
                                      />
                                    ) : hasItemId ? (
                                      <input
                                        type="checkbox"
                                        className="h-4 w-4 opacity-40"
                                        checked={item?.isAwarded !== false}
                                        disabled
                                        title={
                                          item?.isAwarded !== false
                                            ? "Line is awarded"
                                            : "Line is not awarded"
                                        }
                                      />
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </Td>
                                  {showVendorCell ? (
                                    <Td
                                      rowSpan={vendorRowSpan}
                                      className="text-left align-top font-medium"
                                    >
                                      {line.vendorName}
                                    </Td>
                                  ) : null}
                                  <Td className="text-left">
                                    <button
                                      type="button"
                                      className="text-left font-medium text-sky-700 hover:underline dark:text-sky-300"
                                      onClick={(e) =>
                                        handleOpenQuotationDetails(e, row.id)
                                      }
                                    >
                                      {line.quotationCode}
                                    </button>
                                  </Td>
                                  <Td className="whitespace-nowrap text-right">
                                    {line.warrantyDays || "—"}
                                  </Td>
                                  <Td className="whitespace-nowrap text-right">
                                    {line.quantity.toLocaleString()} {line.uom}
                                  </Td>
                                  <Td className="whitespace-nowrap text-right">
                                    {isSelected ? (
                                      <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        max={line.quantity}
                                        className="w-[5.5rem] rounded border border-slate-300 bg-white px-1.5 py-0.5 text-right text-xs dark:border-slate-600 dark:bg-slate-900"
                                        value={
                                          Number.isFinite(awardQtyValue)
                                            ? awardQtyValue
                                            : ""
                                        }
                                        onChange={(e) =>
                                          setPrLineAwardQty(
                                            prKey,
                                            itemId,
                                            e.target.value,
                                          )
                                        }
                                        title={
                                          showAwardQtyInputs
                                            ? "Allocate quantity from this vendor (can be split across selected vendors)"
                                            : "Edit to award less than the full quoted quantity"
                                        }
                                      />
                                    ) : awardQtyValue != null &&
                                      item?.isAwarded !== false ? (
                                      <span>
                                        {Number(awardQtyValue).toLocaleString()}
                                      </span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </Td>
                                  <Td className="whitespace-nowrap text-right">
                                    ৳{line.unitPrice.toLocaleString()}
                                  </Td>
                                  <Td className="text-right">
                                    {line.taxRate || "—"}
                                  </Td>
                                  <Td className="text-right">
                                    {line.discount || "—"}
                                  </Td>
                                  <Td className="text-right">
                                    {line.leadTimeDays || "—"}
                                  </Td>
                                  <Td className="whitespace-nowrap text-right font-semibold">
                                    ৳
                                    {Number(displayAmount || 0).toLocaleString()}
                                  </Td>
                                  <Td className="text-left">
                                    <ScmStatusBadge status={line.status} />
                                  </Td>
                                  {!selectionActive ? (
                                    <Td className="text-left">
                                      {renderQuotationLineActions(row)}
                                    </Td>
                                  ) : null}
                                </tr>
                              );
                            },
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                );
              })
            )}
          </div>
        </div>
      );
    },
    [
      actionLoadingKey,
      canApprove,
      canCreatePo,
      canUpdate,
      clearPrSelection,
      handleBatchApproveAndSubmit,
      handleOpenQuotationDetails,
      handleSubmitAllForApproval,
      handleSubmitForApproval,
      navigate,
      selectedLinesByPr,
      setPrLineAwardQty,
      togglePrLineSelection,
    ],
  );

  const columns = useMemo(
    () => [
      {
        name: "#",
        selector: (_, index) => (page - 1) * perPage + index + 1,
        width: "56px",
        sortable: false,
      },
      {
        name: "PR status",
        width: "130px",
        cell: (row) => {
          const st = row.purchaseRequisition?.status;
          return (
            <div className="py-2 text-xs">
              {st ? (
                <ScmStatusBadge status={st} />
              ) : (
                <span className="text-slate-500">—</span>
              )}
            </div>
          );
        },
      },
      {
        name: "Requisition",
        grow: 1.35,
        minWidth: "240px",
        cell: (row) => {
          const pr = row.purchaseRequisition;
          const prNo = pr?.prNo || row.quotations?.[0]?.prRef || "—";
          return (
            <div className="min-w-0 py-2 text-xs leading-6 text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-400 dark:text-slate-500">
                  PR
                </span>
                <span className="text-sm font-black text-sky-700 dark:text-sky-300">
                  {printView.renderIdentifierButton(
                    row,
                    "text-sm font-black text-sky-700 hover:underline dark:text-sky-300",
                  )}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                  manual PR
                </span>
              </div>
              <RequisitionRequestIdLines purchaseRequisition={pr} hidePrNo />
              <div className="mt-1 truncate">
                <ScmSectorBadge name={pickSector(row)} />
              </div>
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Created:
                </span>{" "}
                {formatDateValue(pr?.createdAt, true)}
              </div>
              <div className="truncate text-slate-700 dark:text-slate-200">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                  Required:
                </span>{" "}
                {formatDateValue(pr?.requiredDate)}
              </div>
            </div>
          );
        },
      },
      {
        name: "Line items",
        grow: 2.8,
        minWidth: "460px",
        cell: (row) => {
          const loadedItems = mergeUniqueItems(row.quotations || []);

          // GROUP ITEMS BY CATEGORY
          const groupedItems = loadedItems.reduce((acc, item) => {
            const categoryName = getItemCategoryName(item) || "Uncategorized";

            const productName = item.product?.productName || "Product";

            const qty = Number(item.quantity || 0);

            const unit = item.uom || "";

            if (!acc[categoryName]) {
              acc[categoryName] = {};
            }

            const uniqueKey = `${productName}-${unit}`;

            if (!acc[categoryName][uniqueKey]) {
              acc[categoryName][uniqueKey] = {
                name: productName,
                qty: 0,
                unit,
              };
            }

            acc[categoryName][uniqueKey].qty += qty;

            return acc;
          }, {});

          const categoryGroups = Object.entries(groupedItems).map(
            ([categoryName, products]) => ({
              categoryName,
              products: Object.values(products),
            }),
          );

          const categoryColors = {
            Electronics: "text-yellow-700 dark:text-yellow-300",
            Hardware: "text-yellow-700 dark:text-yellow-300",
            Software: "text-yellow-700 dark:text-yellow-300",
            Supplies: "text-yellow-700 dark:text-yellow-300",
            Services: "text-yellow-700 dark:text-yellow-300",
            Uncategorized: "text-yellow-700 dark:text-yellow-300",
          };

          const getCategoryColor = (catName) =>
            categoryColors[catName] || categoryColors.Uncategorized;

          return (
            <div className="flex min-w-0 flex-col py-2 text-xs leading-6 text-slate-700 dark:text-slate-200">
              <div className="flex-1 space-y-1 overflow-y-auto pr-1">
                {categoryGroups.length ? (
                  categoryGroups.map(({ categoryName, products }) => (
                    <div key={categoryName} className="space-y-0.5">
                      <div
                        className={`text-[11px] font-extrabold tracking-[0.02em] ${getCategoryColor(
                          categoryName,
                        )}`}
                      >
                        {categoryName}
                      </div>

                      {products.map((product, index) => (
                        <div
                          key={`${categoryName}-${product.name}-${index}`}
                          className="truncate pl-2 text-slate-700 dark:text-slate-200"
                        >
                          {product.name} |{" "}
                          {Number(product.qty).toLocaleString()} {product.unit}
                        </div>
                      ))}
                    </div>
                  ))
                ) : (
                  <div className="text-slate-600 dark:text-slate-400">
                    No line items loaded
                  </div>
                )}
              </div>
            </div>
          );
        },
      },
      {
        name: "Department / Project",
        grow: 1.1,
        minWidth: "200px",
        cell: (row) => {
          const pr = row.purchaseRequisition;
          const departmentName = pr?.department?.name || "No department";
          const projectLabel =
            pr?.project?.projectName ||
            pr?.project?.name ||
            pr?.project?.projectCode ||
            "No project";
          const sumAmt = (row.quotations || []).reduce(
            (s, q) => s + Number(q.totalAmount || 0),
            0,
          );
          return (
            <div className="py-2 text-left text-xs leading-6 text-slate-700 dark:text-slate-200">
              <div className="truncate font-semibold text-slate-800 dark:text-slate-100">
                {departmentName}
              </div>
              <div className="truncate text-[11px] text-slate-600 dark:text-slate-400">
                {projectLabel}
              </div>
              <div className="mt-1 border-t border-slate-200/70 pt-1 text-sm font-bold text-slate-800 dark:border-slate-700/70 dark:text-slate-100">
                Quotations value: ৳{sumAmt.toLocaleString()}
              </div>
            </div>
          );
        },
      },
      {
        name: "Quotations",
        grow: 1,
        minWidth: "200px",
        cell: (row) => {
          const vendorNames = [];
          const seen = new Set();
          for (const q of row.quotations || []) {
            const name = String(q.vendorName || "").trim();
            if (!name || seen.has(name)) continue;
            seen.add(name);
            vendorNames.push(name);
          }
          const MAX_INLINE = 3;
          const inline = vendorNames.slice(0, MAX_INLINE).join(", ");
          const overflow = vendorNames.length - MAX_INLINE;
          const summary = overflow > 0 ? `${inline} +${overflow}` : inline;
          const fullTitle = vendorNames.join(", ");
          return (
            <div className="py-1 text-left text-[10px] leading-tight text-slate-600 dark:text-slate-300">
              <div
                className="truncate font-medium text-slate-800 dark:text-slate-100"
                title={fullTitle}
              >
                {vendorNames.length} · {summary || "—"}
              </div>
              <div
                className="truncate text-[9px] text-slate-500"
                title="Expand row for product-wise quotes"
              >
                Expand for details
              </div>
            </div>
          );
        },
      },
      {
        id: "attribution",
        name: "Attribution",
        sortable: false,
        grow: 1,
        minWidth: "150px",
        cell: (row) => (
          <ScmAttributionCell record={row.purchaseRequisition || row} />
        ),
      },
      {
        name: "Actions",
        width: "100px",
        center: true,
        cell: (row) => (
          <div className="flex items-center justify-center gap-1">
            {canViewPr && row.prId ? (
              <button
                type="button"
                onClick={(e) => handleOpenQuotationDetails(e, row.prId)}
                className="rounded p-1 text-blue-400 transition-colors hover:bg-blue-500/10"
                title="View purchase requisition"
              >
                <Icon icon="heroicons:eye" className="text-base" />
              </button>
            ) : null}
          </div>
        ),
      },
    ],
    [canViewPr, handleOpenQuotationDetails, page, perPage, printView],
  );

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Manual quotation access required"
        message="This account does not have permission to read manual/PR quotation records."
      />
    );
  }

  return (
    <div className="space-y-5 pb-8">
      <ScmPageHeader
        title="Manual Quotations"
        subtitle={`Capture and approve PR-based verbal quotations${meta.total ? ` • ${meta.total} quotation rows` : ""}`}
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint ? (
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
        ) : null}
        {canCreate ? (
          <ScmActionButton
            icon="heroicons:document-plus"
            label="Create Manual Quotation"
            variant="primary"
            onClick={() => navigate("/manual-quotations-create")}
          />
        ) : null}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType={MANUAL_QUOTATION_DOCUMENT_TYPE}
          rows={resolvePrintRows(printView, groupedRows)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : groupedRows,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
      <>
      {error ? (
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
      ) : null}

      <div className="space-y-6">
        <div className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="space-y-2">
              <div className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.22em] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                Manual PR quotations
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Quotation queue
                </h3>
                <InfoTooltip content="Summary counts reflect all quotations matching your saved filters. Use the search and filter fields in this card, then click Search to apply." />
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

          <div className="mt-6 border-t border-slate-200/80 pt-5 dark:border-slate-700/80">
            <ScmFilterBar
              title={
                <span className="inline-flex items-center gap-2">
                  Search and filters
                  <InfoTooltip content="Filters apply when you click Search. Date range matches quotation date on each vendor quotation." />
                </span>
              }
              description={
                activeFilterCount
                  ? `${activeFilterCount} field(s) filled — click Search to apply to the list.`
                  : "Use search, status, vendor, sector, product hierarchy, and quotation dates, then click Search."
              }
              onSearch={handleSearch}
              onReset={handleReset}
              onSync={handleFilterSync}
              syncing={filterSyncing || loading}
            >
              <div className="sm:col-span-1">
                <LabelField htmlFor="phone-qt-search">Search</LabelField>
                <InputField
                  id="phone-qt-search"
                  name="search"
                  placeholder="Quotation no., vendor, RFQ, PR no…"
                  value={filters.search}
                  onChange={handleFilterChange}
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
                              <strong>All Statuses</strong> – Shows records from
                              all workflow stages.
                            </li>

                            <li>
                              <strong>Draft</strong> – Record is created but not
                              yet submitted.
                            </li>

                            <li>
                              <strong>Submitted</strong> – Record has been
                              submitted for processing or review.
                            </li>

                            <li>
                              <strong>Under Review</strong> – Record is
                              currently being evaluated or checked.
                            </li>

                            <li>
                              <strong>Shortlisted</strong> – Record has been
                              shortlisted after review.
                            </li>

                            <li>
                              <strong>Selected</strong> – Record has been
                              selected for next stage (approval / PO /
                              finalization).
                            </li>

                            <li>
                              <strong>Rejected</strong> – Record did not meet
                              requirements and was rejected.
                            </li>

                            <li>
                              <strong>Expired</strong> – Record is no longer
                              valid due to time limit or inactivity.
                            </li>
                          </ul>
                        </div>
                      </>
                    }
                  />
                </div>
                <SearchableSelect
                  id="phone-qt-status"
                  name="status"
                  placeholder="All statuses"
                  value={filters.status}
                  options={STATUS_OPTIONS}
                  onChange={handleFilterChange}
                />
              </div>
              <ScmFilterField label="Vendor">
                <SearchableSelect
                  id="phone-qt-vendor"
                  name="vendorId"
                  placeholder="All vendors"
                  value={filters.vendorId}
                  options={[
                    { value: "", label: "All vendors" },
                    ...vendorOptions,
                  ]}
                  onChange={handleFilterChange}
                />
              </ScmFilterField>
              <ScmFilterField label="Sector">
                <SearchableSelect
                  id="phone-qt-sector"
                  name="sectorId"
                  placeholder="All sectors"
                  value={filters.sectorId}
                  options={[
                    { value: "", label: "All sectors" },
                    ...sectorOptions,
                  ]}
                  onChange={handleFilterChange}
                />
              </ScmFilterField>
              <ScmProductHierarchyFields
                hierarchy={hierarchy}
                onChange={() => setPage(1)}
              />
              <ScmDateRangeFields
                startDate={filters.startDate}
                endDate={filters.endDate}
                onStartDateChange={(value) =>
                  handleFilterChange({ target: { name: "startDate", value } })
                }
                onEndDateChange={(value) =>
                  handleFilterChange({ target: { name: "endDate", value } })
                }
                startDateLabel="Quotation from"
                endDateLabel="Quotation to"
                startDateId="manual-quotation-start-date"
                endDateId="manual-quotation-end-date"
                className="sm:col-span-2"
              />
            </ScmFilterBar>
          </div>
        </div>

        <div className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
          <div className="mb-3 flex flex-col gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-700/80 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Submit for approval
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Draft submissions assign the selected approver.
              </p>
            </div>
            <div className="min-w-[220px] max-w-md flex-1">
              <LabelField>Approval assignee</LabelField>
              <SearchableSelect
                options={approvers}
                value={selectedApproverId}
                onChange={(event) => setSelectedApproverId(event.target.value)}
                placeholder="Select approver"
              />
            </div>
          </div>
        </div>

        <section className="rounded-[30px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_24px_55px_-36px_rgba(15,23,42,0.5)] dark:border-slate-700/80 dark:bg-slate-900/90">
          <ScmDataTable
            tableKey="manual-quotations-index-v2"
            title={
              <span className="inline-flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-1.5">
                <span className="inline-flex items-center gap-1.5">
                  Manual quotations by purchase request
                  <InfoTooltip content="Rows are grouped by purchase request. Pagination applies to quotation records; expand a row to manage each vendor quotation." />
                </span>
              </span>
            }
            columns={columns}
            data={groupedRows}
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
            onSync={() => loadQuotations(activeListFilters)}
            syncing={loading}
            expandableRows
            expandableRowsComponent={ManualQuotationExpandedRow}
            keyField="id"
          />
        </section>
      </div>
      </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType={MANUAL_QUOTATION_DOCUMENT_TYPE}
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}