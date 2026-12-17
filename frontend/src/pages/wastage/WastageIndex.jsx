import React, { useEffect, useMemo, useState,useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
  StockReturnModal,
} from "@/components/scm";
import { toast } from "react-toastify";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import WastageService from "@/services/WastageService";
import SectorService from "@/services/SectorService";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import useSidebar from "@/hooks/useSidebar";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";

const wastageService = new WastageService();
const sectorService = new SectorService();

const WASTAGE_TYPE_FILTER_OPTIONS = [
  { value: "", label: "All types" },
  { value: "damaged", label: "Damaged" },
  { value: "expired", label: "Expired" },
  { value: "spoilage", label: "Spoilage" },
  { value: "obsolete", label: "Obsolete" },
  { value: "production_waste", label: "Production Waste" },
  { value: "handling_damage", label: "Handling Damage" },
  { value: "natural_loss", label: "Natural Loss" },
  { value: "other", label: "Other" },
];

const FILTER_LABEL_CLASSNAME = "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "pending_approval", label: "Pending Approval" },
  { value: "approved", label: "Approved" },
  { value: "pending_disposal", label: "Pending Disposal" },
  { value: "disposed", label: "Disposed" },
  { value: "cancelled", label: "Cancelled" },
];

const WORKFLOW_ACTION_OPTIONS = [
  { label: "Submit for Approval", value: "submit" },
  { label: "Approve Wastage", value: "approve" },
  { label: "Return to Stock", value: "stock" },
  { label: "Cancel Record", value: "cancel" },
];

const ACTION_MAP = {
  submit: "submit",
  approve: "approve",
  stock: "returnToStock",
  cancel: "cancel",
};

const BULK_ACTIONS = ["submit", "approve", "stock", "cancel"];
const BULK_ACTION_LABELS = {
  submit: "Submit for Approval",
  approve: "Approve",
  stock: "Return to Stock (all remaining, to source sector)",
  cancel: "Cancel",
};

const TRANSITION_RULES = {
  draft: ["submit", "stock", "cancel"],
  pending_approval: ["approve", "stock", "cancel"],
  approved: ["stock"],
  pending_disposal: ["stock"],
  disposed: [],
  cancelled: [],
};

const WORKFLOW_STEPS = [
  { key: "draft", label: "Draft" },
  { key: "pending_approval", label: "Pending Approval" },
  { key: "approved", label: "Approved" },
  { key: "pending_disposal", label: "Pending Disposal" },
  { key: "disposed", label: "Disposed" },
  { key: "cancelled", label: "Cancelled" },
];

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan:
      "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
    emerald:
      "border-emerald-200 bg-emerald-50/70 dark:border-emerald-500/20 dark:bg-emerald-500/10",
    amber:
      "border-amber-200 bg-amber-50/70 dark:border-amber-500/20 dark:bg-amber-500/10",
  };

  return (
    <div
      className={`group relative rounded-3xl border px-4 py-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
        toneClasses[tone] || toneClasses.slate
      }`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>

      <p className="mt-2 truncate text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>

      {/* Tooltip */}
<div className="pointer-events-none absolute left-4 right-4 bottom-[calc(100%+12px)] z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}
function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatLabel(value, fallback = "-") {
  if (!value) {
    return fallback;
  }

  return String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function buildSourceLabel(record = {}) {
  if (record.quarantineCode) {
    return record.quarantineCode;
  }

  if (record.sourceReference) {
    return record.sourceReference;
  }

  return record.sectorName || "Manual sector trace";
}

function buildPriority(record = {}) {
  const weights = {
    pending_approval: 4,
    draft: 3,
    approved: 2,
    pending_disposal: 1,
    disposed: 0,
    cancelled: -1,
  };

  return weights[record.status] ?? 0;
}

function isQuarantineRecord(record = {}) {
  return Boolean(
    record?.quarantineCode ||
      record?.quarantineEntryId ||
      record?.referenceType === "App\\Models\\QuarantineEntry",
  );
}

function SourceBadge({ isQuarantine, label }) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold ${
        isQuarantine
          ? "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
      }`}
    >
      {label || (isQuarantine ? "Quarantine" : "Manual")}
    </span>
  );
}

function ExpandIcon({ expanded }) {
  return (
    <span
      className={`flex h-6 w-6 items-center justify-center rounded-full border transition-colors duration-150 ${
        expanded
          ? "border-emerald-300 bg-emerald-50 text-emerald-600 dark:border-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
          : "border-slate-200 bg-white text-slate-400 hover:border-emerald-300 hover:text-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500"
      }`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 20 20"
        fill="currentColor"
        className={`h-3.5 w-3.5 transition-transform duration-150 ${expanded ? "rotate-90" : ""}`}
      >
        <path
          fillRule="evenodd"
          d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
          clipRule="evenodd"
        />
      </svg>
    </span>
  );
}

export default function WastageIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState([]);
  const [sectorOptions, setSectorOptions] = useState([]);
  const [wastageTypeFilter, setWastageTypeFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [bulkSelected, setBulkSelected] = useState({});
  const [bulkAction, setBulkAction] = useState("");
  const [bulkRunning, setBulkRunning] = useState(false);
  const [bulkNotice, setBulkNotice] = useState("");
  const [bulkFailures, setBulkFailures] = useState([]);
  const [returnRecord, setReturnRecord] = useState(null);
  const [returnLoadingId, setReturnLoadingId] = useState(null);
  const [returnRunning, setReturnRunning] = useState(false);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.wastage.read], user?.permissions || []);
  const canCreate = authorizationService.canRender([permissions.wastage.create], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.wastage.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.wastage.approve], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.wastage.print], user?.permissions || []);
  const canDelete = authorizationService.canRender([permissions.wastage.delete], user?.permissions || []);
  const printView = useScmSummaryPrint("wastage_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      sectorIds: sectorFilter.length ? sectorFilter.join(",") : undefined,
      wastageType: wastageTypeFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => wastageService.getAll(params),
  });

 const [sidebarCollapsed, setSidebarCollapsed] = useSidebar();
  const sidebarCollapsedOnEnterRef = useRef(sidebarCollapsed);

  // Default the sidebar to collapsed 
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

  const WastageExpandedRow = ({ data }) => {
    const rawItems = data?.items || [];
    const quarantine = isQuarantineRecord(data);

    // Keep lines of the same product together so the Product Name cell can
    // be merged (rowSpan) across them. First-seen order is preserved.
    const productGroups = new Map();
    rawItems.forEach((item, idx) => {
      const name = item.productName || item.product?.productName || "—";
      const key = item.productId != null ? `id-${item.productId}` : `name-${name}`;
      if (!productGroups.has(key)) productGroups.set(key, []);
      productGroups.get(key).push({ item, idx, name });
    });
    const items = [];
    productGroups.forEach((entries) => {
      entries.forEach((entry, position) => {
        items.push({ ...entry.item, __idx: entry.idx, __name: entry.name, __span: position === 0 ? entries.length : 0 });
      });
    });

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Wastage Items ({items.length})
          </h4>
          <a
            href={`/wastage-details/${data.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
          >
            View Full Details →
          </a>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-200 text-left text-xs dark:border-slate-700">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100 text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                <th className="border border-slate-200 py-2 px-3 dark:border-slate-700">Product Name</th>
                <th className="border border-slate-200 py-2 px-3 dark:border-slate-700">Batch / Source</th>
                <th className="border border-slate-200 py-2 px-3 text-right dark:border-slate-700">Qty (UOM)</th>
                <th className="border border-slate-200 py-2 px-3 text-right dark:border-slate-700">Unit Cost</th>
                <th className="border border-slate-200 py-2 px-3 text-right dark:border-slate-700">Total Cost</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={5} className="border border-slate-200 py-3 text-center text-slate-400 dark:border-slate-700">
                    No item details found.
                  </td>
                </tr>
              ) : (
                items.map((item, idx) => (
                  <tr
                    key={item.id || item.__idx}
                    className="border-b border-slate-100 hover:bg-slate-100/50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                  >
                    {item.__span > 0 ? (
                      <td
                        rowSpan={item.__span}
                        className="border border-slate-200 py-2 px-3 align-middle font-medium text-slate-800 dark:border-slate-700 dark:text-slate-200"
                      >
                        {item.__name}
                      </td>
                    ) : null}
                    <td className="border border-slate-200 py-2 px-3 dark:border-slate-700">
                      <div className="flex items-center gap-1.5">
                        {(() => {
                          const itemCode = item.quarantineCode || item.batchNo || "";
                          const code = itemCode || (quarantine ? data.quarantineCode : "");
                          const isItemQuarantine = Boolean(itemCode) || quarantine;

                          return (
                            <>
                              <SourceBadge isQuarantine={isItemQuarantine} />
                              {isItemQuarantine && code ? (
                                <span className="text-slate-500 dark:text-slate-400">{code}</span>
                              ) : null}
                            </>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="border border-slate-200 py-2 px-3 text-right font-semibold dark:border-slate-700">
                      {Number(item.quantity || 0).toLocaleString("en-BD")}
                      {item.uom ? ` ${item.uom}` : ""}
                    </td>
                    <td className="border border-slate-200 py-2 px-3 text-right dark:border-slate-700">{formatCurrency(item.unitCost)}</td>
                    <td className="border border-slate-200 py-2 px-3 text-right font-semibold text-rose-600 dark:border-slate-700 dark:text-rose-400">
                      {formatCurrency(item.totalCost)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const workflowOptions = useMemo(() => {
    const nextOptions = [];

    if (canUpdate) {
      nextOptions.push(WORKFLOW_ACTION_OPTIONS[0], WORKFLOW_ACTION_OPTIONS[3]);
    }

    if (canApprove) {
      nextOptions.splice(1, 0, WORKFLOW_ACTION_OPTIONS[1]);
      // Return to Stock is no longer in this modal: it returned every line in full.
      // It has its own per-line (partial) modal, opened from the row's Return button.
    }

    return nextOptions;
  }, [canApprove, canUpdate]);

  const loadRecords = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const response = await wastageService.getAll({
        limit: perPage,
        page,
        search: search || undefined,
        status: statusFilter || undefined,
        sectorIds: sectorFilter.length ? sectorFilter.join(",") : undefined,
        wastageType: wastageTypeFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        ...hierarchy.queryParams,
      });

      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (loadError) {
      setError(wastageService.getErrorMessage(loadError, "Failed to load wastage records."));
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const syncWastageTable = async () => {
    setTableSyncing(true);
    try {
      await loadRecords({ showLoading: false });
    } finally {
      setTableSyncing(false);
    }
  };

  const handleDelete = async (recordId) => {
    if (!window.confirm("Are you sure you want to delete this wastage record?")) {
      return;
    }
    try {
      await wastageService.delete(recordId);
      syncWastageTable();
    } catch (deleteError) {
      setError(wastageService.getErrorMessage(deleteError, "Failed to delete wastage record."));
    }
  };

  useEffect(() => {
    let active = true;

    sectorService
      .getSectorFilterList()
      .then((list) => {
        if (!active) {
          return;
        }

        setSectorOptions(
          filterSectorOptionsByAccess(toSectorSelectOptions(list), user),
        );
      })
      .catch((loadError) => {
        console.error("Failed to load sector options:", loadError);
        if (active) {
          setSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const sectorPlaceholder = allSectorsPlaceholderLabel(user);

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecords();
    return undefined;
  }, [
    canRead,
    page,
    perPage,
    search,
    statusFilter,
    sectorFilter,
    wastageTypeFilter,
    startDate,
    endDate,
    hierarchy.appliedKey,
  ]);

  // Phase I4 perf: a single pass over `records` instead of four separate
  // .filter()/.reduce() loops on every render.
  const { draftCount, approvalQueueCount, disposalQueueCount, visibleValue } = useMemo(() => {
    let draft = 0;
    let pending = 0;
    let disposal = 0;
    let value = 0;
    for (const record of records) {
      if (record.status === "draft") draft += 1;
      if (record.status === "pending_approval") pending += 1;
      if (record.status === "approved" || record.status === "pending_disposal") disposal += 1;
      value += Number(record.totalValue || 0);
    }
    return { draftCount: draft, approvalQueueCount: pending, disposalQueueCount: disposal, visibleValue: value };
  }, [records]);

  const nextWorkflowRecord = useMemo(() => {
    return [...records].sort((left, right) => (
      buildPriority(right) - buildPriority(left)
      || Number(right.totalValue || 0) - Number(left.totalValue || 0)
      || String(left.wastageDate || "9999-12-31").localeCompare(String(right.wastageDate || "9999-12-31"))
    ))[0] || null;
  }, [records]);

  const downstreamWatch = useMemo(() => {
    return [...records]
      .filter((record) => ["approved", "pending_disposal"].includes(record.status))
      .sort((left, right) => Number(right.totalValue || 0) - Number(left.totalValue || 0))
      .slice(0, 4);
  }, [records]);

  const availableActionsForRecord = (record) => {
    const allowedActions = TRANSITION_RULES[record?.status] || [];

    return allowedActions.filter((action) => {
      if (action === "approve") {
        return canApprove;
      }

      if (action === "stock") {
        return canApprove && Boolean(record?.canReturnToStock);
      }

      return canUpdate;
    });
  };

  // Show every sector of a multi-sector wastage. Prefer names from the API; otherwise
  // resolve the stored sector ids through the sector list this page already loads.
  const sectorLabelById = useMemo(
    () => new Map(sectorOptions.map((option) => [String(option.value), option.label])),
    [sectorOptions]
  );

  const resolveSectorNames = (row) => {
    const ids = row.sectorIds || [];
    const apiNames = row.sectorNames || [];
    if (apiNames.length && apiNames.length >= ids.length) return apiNames;
    if (ids.length) {
      return ids
        .map(
          (sectorId) =>
            sectorLabelById.get(String(sectorId)) ||
            (String(sectorId) === String(row.sectorId) ? row.sectorName : null) ||
            `Sector #${sectorId}`
        )
        .filter(Boolean);
    }
    return [row.sectorName].filter(Boolean);
  };

  // Partial return: load the full record (items + returnedQty) and let the user pick qty per line.
  const openReturn = async (row) => {
    setReturnLoadingId(row.id);
    try {
      setReturnRecord(await wastageService.getOne(row.id));
    } catch (loadError) {
      toast.error(wastageService.getErrorMessage(loadError, "Failed to load wastage lines."));
    } finally {
      setReturnLoadingId(null);
    }
  };

  const returnPreApproval = ["draft", "pending_approval"].includes(returnRecord?.status || "");
  const returnLines = (returnRecord?.items || [])
    .map((item) => {
      const remaining = returnPreApproval
        ? Number(item.quantity || 0)
        : Number(item.quantity || 0) - Number(item.returnedQty || 0);
      return {
        id: item.id,
        productName: item.productName,
        maxQty: remaining,
        defaultQty: remaining,
      };
    })
    .filter((line) => line.maxQty > 0);

  const isBulkSelectable = (record) =>
    availableActionsForRecord(record).some((action) => BULK_ACTIONS.includes(action));

  const bulkSelectedList = Object.values(bulkSelected);
  const bulkActionOptions = BULK_ACTIONS.filter((action) =>
    bulkSelectedList.some((record) => availableActionsForRecord(record).includes(action))
  );
  const bulkApplicable = bulkAction
    ? bulkSelectedList.filter((record) => availableActionsForRecord(record).includes(bulkAction))
    : [];
  const pageSelectable = records.filter(isBulkSelectable);
  const pageAllSelected = pageSelectable.length > 0 && pageSelectable.every((record) => bulkSelected[record.id]);

  const toggleBulkRow = (record) => {
    setBulkSelected((prev) => {
      const next = { ...prev };
      if (next[record.id]) delete next[record.id];
      else next[record.id] = record;
      return next;
    });
  };

  const toggleBulkPage = () => {
    setBulkSelected((prev) => {
      const next = { ...prev };
      pageSelectable.forEach((record) => {
        if (pageAllSelected) delete next[record.id];
        else next[record.id] = record;
      });
      return next;
    });
  };

  const runBulkAction = async () => {
    if (!bulkAction || !bulkApplicable.length || bulkRunning) return;

    const label = BULK_ACTION_LABELS[bulkAction];
    const extra =
      bulkAction === "approve"
        ? "\n\nApproving deducts stock and creates an approved disposal for each record."
        : bulkAction === "stock"
        ? "\n\nEvery unit still in each wastage goes back to its source sector. For partial quantities use the Return button on the row."
        : "";
    if (!window.confirm(`${label} ${bulkApplicable.length} wastage record(s)?${extra}`)) return;

    setBulkRunning(true);
    setBulkNotice("");
    setBulkFailures([]);

    const failures = [];
    let succeeded = 0;

    for (const record of bulkApplicable) {
      try {
        await wastageService[ACTION_MAP[bulkAction]](record.id);
        succeeded += 1;
      } catch (actionError) {
        failures.push({
          id: record.id,
          record,
          code: record.code || `#${record.id}`,
          message: wastageService.getErrorMessage(actionError, "Update failed."),
        });
      }
    }

    setBulkFailures(failures);
    setBulkNotice(
      `${label}: ${succeeded} succeeded${failures.length ? `, ${failures.length} failed` : ""}.`
    );
    // Keep only the failed ones selected so they can be retried or inspected.
    setBulkSelected(Object.fromEntries(failures.map((f) => [f.id, f.record])));
    setBulkAction("");
    setBulkRunning(false);
    await syncWastageTable();
  };

  const columns = useMemo(() => ([
    {
      name: (
        <input
          type="checkbox"
          aria-label="Select all selectable rows on this page"
          checked={pageAllSelected}
          disabled={!pageSelectable.length}
          onChange={toggleBulkPage}
          className="h-4 w-4 cursor-pointer accent-emerald-600"
        />
      ),
      width: "52px",
      grow: 0,
      ignoreRowClick: true,
      allowOverflow: true,
      cell: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.code || row.id}`}
          disabled={!isBulkSelectable(row)}
          checked={Boolean(bulkSelected[row.id])}
          onChange={() => toggleBulkRow(row)}
          onClick={(event) => event.stopPropagation()}
          className="h-4 w-4 cursor-pointer accent-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
        />
      ),
    },
    {
      name: "Status",
      minWidth: "190px",
      cell: (row) => {
        const rowActions = availableActionsForRecord(row);

        if (!rowActions.length) {
          return <ScmStatusBadge status={row.status} />;
        }

        return (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              setSelectedForStatus({ action: "status", data: row });
            }}
            className="flex items-center gap-2 text-left transition hover:border-emerald-300 hover:bg-emerald-50 dark:border-slate-700 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/20"
          >
            <ScmStatusBadge status={row.status} />
          
          </button>
        );
      },
    },
    {
      name: "Wastage No",
      selector: (row) => row.code,
      sortable: true,
      minWidth: "200px",
      cell: (row) => printView.renderIdentifierButton(row),
    },
    {
      name: "Source",
      selector: (row) => buildSourceLabel(row),
      sortable: true,
      width: "300px",
      grow: 0,
      cell: (row) => {
        const codes = row.quarantineCodes?.length ? row.quarantineCodes : (row.quarantineCode ? [row.quarantineCode] : []);

        return (
          <div className="w-full min-w-0 space-y-1 py-1">
            {codes.length ? (
              <div className="flex flex-wrap gap-1">
                {codes.map((code) => (
                  <span
                    key={code}
                    className="rounded-md bg-purple-50 px-1.5 py-0.5 text-xs font-semibold text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
                  >
                    {code}
                  </span>
                ))}
              </div>
            ) : (
              <p className="font-semibold text-slate-900 dark:text-white">{buildSourceLabel(row)}</p>
            )}
            <div className="flex flex-wrap gap-1">
              {resolveSectorNames(row).map((name, index) => (
                <ScmSectorBadge key={`${name}-${index}`} name={name} />
              ))}
            </div>
            {row.companyName ? (
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{row.companyName}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      name: "Items",
      minWidth: "280px",
      cell: (row) => {
        const items = row.items || [];
        const quarantine = isQuarantineRecord(row);

        return (
          <div className="space-y-1.5 py-1.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                {row.totalItems || items.length} items
              </span>
              <SourceBadge isQuarantine={quarantine} />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {Number(row.totalQty || 0).toLocaleString("en-BD")} qty
              </span>
            </div>
            {items.length ? (
              <ul className="space-y-0.5">
                {items.map((item, idx) => (
                  <li
                    key={item.id || idx}
                    className="truncate text-xs text-slate-500 dark:text-slate-400"
                  >
                    • {item.productName || item.product?.productName || "—"}{" "}
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      ({Number(item.quantity || 0).toLocaleString("en-BD")}{item.uom ? ` ${item.uom}` : ""})
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-slate-400">
                {row.primaryProductName || formatLabel(row.wastageType, "No items")}
              </p>
            )}
          </div>
        );
      },
    },
    {
      name: "Impact",
      minWidth: "210px",
      cell: (row) => (
        <div className="space-y-1 py-1">
          <p className="font-semibold text-rose-700 dark:text-rose-300">{formatCurrency(row.totalValue)}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{Number(row.totalQty || 0).toLocaleString("en-BD")} qty • {formatLabel(row.wastageType)}</p>
        </div>
      ),
    },
    {
      name: "Date / Created / Approved",
      minWidth: "220px",
      wrap: true,
      cell: (row) => {
        const createdByName =
          row.createdByName || row.creator?.name || row.createdBy || "-";
        const approvedByName =
          row.approvedByName || row.approved_by_user?.name || row.approvedBy || null;

        return (
          <div className="space-y-1 py-1 text-xs">
            <p className="font-semibold text-slate-900 dark:text-white">{row.wastageDate}</p>
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-slate-500 dark:text-slate-400">Created:</span>{" "}
              {createdByName}
            </p>
            <p className="text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-slate-500 dark:text-slate-400">Approved:</span>{" "}
              {approvedByName || "Pending"}
            </p>
          </div>
        );
      },
    },
    {
      name: "Actions",
      minWidth: "320px",
      cell: (row) => (
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => prefetchNavigate(`/wastage-details/${row.id}`, { source: "action-button" })}
            className="rounded-full border border-sky-200 px-3 py-1 text-xs font-semibold text-sky-700 transition hover:bg-sky-50 dark:border-sky-900/60 dark:text-sky-300 dark:hover:bg-sky-950/20"
          >
            Details
          </button>
          {availableActionsForRecord(row).includes("stock") && (
            <button
              type="button"
              onClick={() => openReturn(row)}
              disabled={returnLoadingId === row.id}
              className="rounded-full border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-900/60 dark:text-emerald-300 dark:hover:bg-emerald-950/20"
            >
              {returnLoadingId === row.id ? "Loading..." : "Return"}
            </button>
          )}
          {canUpdate && row.canEdit && (
            <button
              type="button"
              onClick={() => navigate(`/wastage-update/${row.id}`)}
              className="rounded-full border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-50 dark:border-amber-900/60 dark:text-amber-300 dark:hover:bg-amber-950/20"
            >
              Edit
            </button>
          )}
          {canDelete && (row.status === "draft" || row.canDelete) && (
            <button
              type="button"
              onClick={() => handleDelete(row.id)}
              className="rounded-full border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-300 dark:hover:bg-rose-950/20"
            >
              Delete
            </button>
          )}
        </div>
      ),
    },
  ]), [canApprove, canUpdate, canDelete, navigate, printView, bulkSelected, records, sectorLabelById, returnLoadingId]);

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Wastage access required"
        message="This account does not have wastage read permission, so the wastage register is hidden."
      />
    );
  }

  return (
    <div className="space-y-6">
      <ScmPageHeader
        title="Wastage Records"
        subtitle="Move inventory loss from draft capture through approval, then hand approved loss to disposal from the details route only."
      >
        {printView.showPrintView ? (
          <PrintOrientationToggle
            value={printView.printOrientation}
            onChange={printView.setPrintOrientation}
          />
        ) : null}
        {canPrint && (
          <ScmActionButton
            icon={printView.showPrintView ? "heroicons:table-cells" : "heroicons:printer"}
            label={printView.showPrintView ? "Back to Table" : "Print Report"}
            variant="secondary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Wastage"
            variant="primary"
            onClick={() => navigate("/wastage-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="wastage_summary_report"
          rows={resolvePrintRows(printView, records)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : records,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          <section className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_360px]">
            <div className="rounded-[24px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className=" space-y-2">
                  <h2 className="text-2xl font-semibold text-slate-900 dark:text-white">Wastage Command Deck</h2>
                </div>
                <div className="rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-200">
                  <p className="font-semibold">Current page footprint</p>
                  <p className="mt-1">{records.length} rows loaded • {formatCurrency(visibleValue)} visible value</p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <SummaryCard
                  label="Draft Lane"
                  value={draftCount}
                  note="Draft wastage entries that still need line review before approval routing."
                  tone="cyan"
                />
                <SummaryCard
                  label="Approval Queue"
                  value={approvalQueueCount}
                  note="Pending approvals ready for stock-impact review."
                  tone="amber"
                />
                <SummaryCard
                  label="Disposal Queue"
                  value={disposalQueueCount}
                  note="Approved loss waiting for disposal handoff or disposal completion."
                  tone="rose"
                />
                <SummaryCard
                  label="Visible Value"
                  value={formatCurrency(visibleValue)}
                  note="Current-page loss value under the active server filters."
                  tone="emerald"
                />
              </div>
            </div>

            <div className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70">
  <div className="space-y-4">
    
    {/* Header */}
    <div className="flex items-center justify-between">
      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        Workflow & Downstream Watch
      </p>

      {nextWorkflowRecord && (
        <ScmStatusBadge status={nextWorkflowRecord.status} />
      )}
    </div>

    {/* Single Combined Card */}
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/80">
      {nextWorkflowRecord ? (
        <div className="space-y-4">

          {/* Main Record */}
          <div>
            <p className="text-lg font-semibold text-slate-900 dark:text-white">
              {nextWorkflowRecord.code}
            </p>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              {nextWorkflowRecord.primaryProductName || "Product pending"} •{" "}
              {nextWorkflowRecord.sectorName || "Sector pending"}
            </p>

            <p className="mt-3 text-xs font-medium text-slate-500 dark:text-slate-400">
  {nextWorkflowRecord.status === "pending_approval"
    ? "Awaiting Approval"
    : nextWorkflowRecord.status === "draft"
    ? "Draft Review"
    : "Ready Disposal"}
</p>
          </div>

          {/* Downstream Records */}
          {downstreamWatch.length > 0 && (
            <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
              {downstreamWatch.map((record) => (
                <button
                  key={record.id}
                  type="button"
                  onClick={() =>
                    prefetchNavigate(`/wastage-details/${record.id}`, {
                      source: "action-button",
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50 dark:border-slate-700 dark:bg-slate-950/60 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/10"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {record.code}
                      </p>

                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {record.primaryProductName || "Product pending"} •{" "}
                        {record.wastageDate || "Date pending"}
                      </p>
                    </div>

                    <div className="text-right">
                      <ScmStatusBadge status={record.status} />

                      <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">
                        {formatCurrency(record.totalValue)}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-sm text-slate-500 dark:text-slate-400">
          No wastage rows are loaded under the current filters.
        </p>
      )}
    </div>
  </div>
</div>
          </section>

          <ScmFilterBar
           title={
              <span className="grid grid-cols-5 gap-4">
               Wastage filters
                <InfoTooltip content="Server-side filters keep pagination, export, and workflow counts aligned with the real wastage dataset instead of re-filtering the current page in the browser." />
              </span>
            }
            search={search}
            onSearchChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setPage(1);
            }}
            placeholder="Search by code, type, source, sector, creator, or product..."
           
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setSectorFilter([]);
              setWastageTypeFilter("");
              setStartDate("");
              setEndDate("");
              hierarchy.reset();
              setPage(1);
            }}
            onSync={syncWastageTable}
            syncing={loading || tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync wastage filters"
          >
            <div>
              <div className="flex items-center gap-1">
                <label htmlFor="status" className="mb-0">
                  Status
                </label>
                <InfoTooltip
  content={
    <>
      <div className="mb-2 font-semibold">Workflow State Guide</div>

      <div className="max-h-72 overflow-y-auto">
        <ul className="space-y-1 text-xs leading-5">
          <li>
            <strong>Draft</strong> – Disposal request has been created but not yet submitted for approval.
          </li>

          <li>
            <strong>Pending Approval</strong> – Waiting for authorization before the disposal process can proceed.
          </li>

          <li>
            <strong>Approved</strong> – Disposal request has been approved and is ready for execution.
          </li>

          <li>
            <strong>Pending Disposal</strong> – The item has been approved and is awaiting physical disposal.
          </li>

          <li>
            <strong>Disposed</strong> – The item has been permanently removed from inventory through the disposal process.
          </li>

          <li>
            <strong>Cancelled</strong> – The disposal request has been cancelled and no further action will be taken.
          </li>
        </ul>
      </div>
    </>
  }
/>{" "}
              </div>
              <ScmSearchableSelect
                inputId="wastageStatusFilter"
                options={STATUS_FILTER_OPTIONS}
                value={statusFilter}
                onChange={(value) => {
                  setStatusFilter(value);
                  setPage(1);
                }}
                placeholder="All statuses"
              />
            </div>
            <div>
              <label htmlFor="wastageSectorFilter" className={FILTER_LABEL_CLASSNAME}>
                Sector
              </label>
              <ScmSearchableSelect
                inputId="wastageSectorFilter"
                isMulti
                options={sectorOptions}
                value={sectorFilter}
                onChange={(value) => {
                  setSectorFilter(Array.isArray(value) ? value : []);
                  setPage(1);
                }}
                placeholder={sectorPlaceholder}
              />
            </div>
            <div>
              <label htmlFor="wastageTypeFilter" className={FILTER_LABEL_CLASSNAME}>
                Wastage type
              </label>
              <ScmSearchableSelect
                inputId="wastageTypeFilter"
                options={WASTAGE_TYPE_FILTER_OPTIONS}
                value={wastageTypeFilter}
                onChange={(value) => {
                  setWastageTypeFilter(value || "");
                  setPage(1);
                }}
                placeholder="All types"
              />
            </div>
            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => setPage(1)}
            />
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => {
                setStartDate(value);
                setPage(1);
              }}
              onEndDateChange={(value) => {
                setEndDate(value);
                setPage(1);
              }}
              startLabel="Wastage from"
              endLabel="Wastage to"
              startId="wastageStartDate"
              endId="wastageEndDate"
            />
          </ScmFilterBar>

          {selectedForStatus && workflowOptions.length > 0 && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={wastageService}
              actionMap={ACTION_MAP}
              statusOptions={workflowOptions}
              rules={TRANSITION_RULES}
              allowedActions={availableActionsForRecord(selectedForStatus?.data)}
              steps={WORKFLOW_STEPS}
              onSuccess={syncWastageTable}
              title="Update Wastage Status"
            />
          )}

          <StockReturnModal
            open={Boolean(returnRecord)}
            onClose={() => setReturnRecord(null)}
            title="Return wastage to stock"
            subtitle={
              returnPreApproval
                ? "Choose how many units of each line go back to stock. Units you leave stay in this wastage."
                : "Choose how many units of each line go back to stock. Units you leave stay in this wastage and continue to disposal."
            }
            companyId={returnRecord?.companyId}
            sourceSectorId={returnRecord?.sectorId}
            sourceSectorName={returnRecord?.sectorName}
            lines={returnLines}
            removableLines
            running={returnRunning}
            onSubmit={async (payload) => {
              setReturnRunning(true);
              try {
                await wastageService.returnToStock(returnRecord.id, payload);
                toast.success("Selected quantities returned to stock.");
                setReturnRecord(null);
                await syncWastageTable();
              } catch (returnError) {
                toast.error(wastageService.getErrorMessage(returnError, "Failed to return stock."));
              } finally {
                setReturnRunning(false);
              }
            }}
          />

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading wastage records...
            </div>
          )}

          {!loading && error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && (
            <div className="w-full">
              {(bulkSelectedList.length > 0 || bulkNotice) && (
                <div className="mb-3 space-y-2">
                  {bulkSelectedList.length > 0 && (
                    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm dark:border-emerald-900/50 dark:bg-emerald-950/20">
                      <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                        {bulkSelectedList.length} selected
                      </span>
                      <select
                        value={bulkAction}
                        onChange={(event) => setBulkAction(event.target.value)}
                        disabled={bulkRunning}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="">Choose status update...</option>
                        {bulkActionOptions.map((action) => (
                          <option key={action} value={action}>
                            {BULK_ACTION_LABELS[action]}
                          </option>
                        ))}
                      </select>
                      {bulkAction && (
                        <span className="text-xs text-slate-600 dark:text-slate-300">
                          Applies to {bulkApplicable.length} of {bulkSelectedList.length} (others are in a different status)
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={runBulkAction}
                        disabled={!bulkAction || !bulkApplicable.length || bulkRunning}
                        className="rounded-full bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {bulkRunning ? "Updating..." : "Apply"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setBulkSelected({});
                          setBulkAction("");
                        }}
                        disabled={bulkRunning}
                        className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-rose-400 hover:text-rose-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  {bulkNotice && (
                    <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      <p className="font-semibold">{bulkNotice}</p>
                      {bulkFailures.length > 0 && (
                        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-700 dark:text-rose-300">
                          {bulkFailures.map((failure) => (
                            <li key={failure.id}>
                              <span className="font-semibold">{failure.code}</span>: {failure.message}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
              <ScmDataTable
                title="Wastage register"
                description="Status actions now stay limited to submit, approve, and cancel so disposal creation always happens from the detailed handoff screen."
                columns={columns}
                data={records}
                onSync={syncWastageTable}
                syncing={loading || tableSyncing}
                syncDisabled={loading || tableSyncing}
                syncLabel="Sync wastage records"
                paginationServer
                paginationDefaultPage={page}
                paginationTotalRows={totalRows}
                onChangePage={(nextPage) => setPage(nextPage)}
                onChangeRowsPerPage={(nextPerPage, nextPage) => {
                  setPerPage(nextPerPage);
                  setPage(nextPage);
                }}
                paginationPerPage={perPage}
                expandableRows
                expandableRowsComponent={WastageExpandedRow}
                expandableIcon={{
                  collapsed: <ExpandIcon expanded={false} />,
                  expanded: <ExpandIcon expanded />,
                }}
                noDataComponent={
                  <div className="py-10 text-center text-sm text-slate-400">
                    No wastage records found for the current filter window.
                  </div>
                }
              />
            </div>
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="wastage_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}