import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmPageHeader,
  ScmFilterBar,
  ScmDataTable,
  ScmDateRangeFields,
  ScmProductHierarchyFields,
  ScmSearchableSelect,
  ScmSectorBadge,
  ScmStatusBadge,
  SCM_DEFAULT_PAGE_SIZE,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import { Icon } from "@iconify/react";
import QuarantineService from "@/services/QuarantineService";
import TransferableCell from "@/components/scm/TransferableCell";
import SectorService from "@/services/SectorService";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import { formatUomLabel } from "@/utils/uomUtils";
import useSidebar from "@/hooks/useSidebar";
import StockService from "@/services/StockService";
import QuarantineEntityService from "@/services/QuarantineEntityService";

const quarantineService = new QuarantineService();
const sectorService = new SectorService();

const FILTER_LABEL_CLASSNAME = "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";
const FILTER_CONTROL_CLASSNAME = "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

const STATUS_FILTER_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "pending_review", label: "Pending Review" },
  { value: "under_review", label: "Under Review" },
  { value: "decided", label: "Decided" },
  { value: "closed", label: "Closed" },
  { value: "cancelled", label: "Cancelled" },
];

const stockService = new StockService();
const quarantineEntityService = new QuarantineEntityService();

const ENTITY_SOURCES = [
  "sector",
  "department",
  "employee",
  "vehicle",
  "project",
  "flock",
  "transport_vehicle",
];

const toNum = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

const bn = (value) =>
  toNum(value).toLocaleString("bn-BD", { maximumFractionDigits: 4 });

// Mirrors the backend start-review allocation: the line's own batch first, then the
// other good/available batches of the same product (oldest first). Returns one alert
// per line whose required batch cannot cover the quantity on its own.
function buildBatchAlerts(record, rowsByProduct, operational = false) {
  const consumed = {};
  const alerts = [];

  (record?.items || []).forEach((item) => {
    // Entity custody balances are kept in the line's own unit; stock rows in base units.
    const required = operational
      ? toNum(item.quantity)
      : toNum(item.baseQuantity) || toNum(item.quantity);
    if (required <= 0) return;

    const rows = rowsByProduct[String(item.productId)] || [];
    const own = rows.find((row) => String(row.id) === String(item.stockId));
    const ordered = [own, ...rows.filter((row) => row !== own)].filter(Boolean);

    let remaining = required;
    const used = [];
    ordered.forEach((row) => {
      if (remaining <= 0.0001) return;
      const free = toNum(row.availableQty) - (consumed[row.id] || 0);
      const take = Math.min(remaining, free);
      if (take > 0.0001) {
        consumed[row.id] = (consumed[row.id] || 0) + take;
        remaining -= take;
        used.push({ batchNo: row.batchNo || "", qty: take, isOwn: row === own });
      }
    });

    const ownTaken = used.find((entry) => entry.isOwn)?.qty || 0;
    const ownAvailable = own ? toNum(own.availableQty) : 0;
    const name = item.productName || `Product #${item.productId}`;
    const batch = item.batchNo || "ব্যাচ ছাড়া";

    if (remaining > 0.0001) {
      alerts.push({
        key: `${item.id || item.stockId}-short`,
        level: "error",
        text: `"${name}" — প্রয়োজনীয় পরিমাণ (${bn(required)}) স্টকে পাওয়া যাচ্ছে না (সব ব্যাচ মিলিয়ে আছে: ${bn(required - remaining)})। এই অবস্থায় স্ট্যাটাস আপডেট করা যাবে না, আগে স্টক ঠিক করুন।`,
      });
    } else if (ownTaken + 0.0001 < required) {
      const others = used
        .filter((entry) => !entry.isOwn)
        .map((entry) => `${entry.batchNo || "ব্যাচ ছাড়া"}: ${bn(entry.qty)}`)
        .join(", ");
      alerts.push({
        key: `${item.id || item.stockId}-batch`,
        level: "warn",
        text:
          ownAvailable <= 0.0001
            ? `"${name}" — প্রয়োজনীয় ব্যাচ (${batch}) স্টকে নেই (প্রয়োজন: ${bn(required)})। স্ট্যাটাস আপডেট করলে সিস্টেম অন্য বিদ্যমান ব্যাচ (${others}) থেকে স্টক নেবে এবং কোয়ারেন্টাইন লাইনের ব্যাচ নম্বর পরিবর্তন হবে।`
            : `"${name}" — প্রয়োজনীয় ব্যাচে (${batch}) স্টক কম আছে (প্রয়োজন: ${bn(required)}, আছে: ${bn(ownAvailable)})। স্ট্যাটাস আপডেট করলে বাকি ${bn(required - ownTaken)} অন্য বিদ্যমান ব্যাচ (${others}) থেকে নেওয়া হবে এবং ব্যাচ নম্বর আপডেট হবে।`,
      });
    }
  });

  return alerts;
}

// Shown above the "Update Recheck Status" modal for a pending-review, stock-sourced
// entry whose required batch is missing or short.
function BatchShortageNotice({ record }) {
  const [alerts, setAlerts] = useState([]);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    setAlerts([]);
    setDismissed(false);

    if (
      !record ||
      record.status !== "pending_review" ||
      !(record.source === "stock_good" || ENTITY_SOURCES.includes(record.source)) ||
      !(record.items || []).length
    ) {
      return undefined;
    }

    const isEntity = ENTITY_SOURCES.includes(record.source);
    if (isEntity && !(Number(record.sourceId) > 0)) {
      return undefined;
    }

    let cancelled = false;

    (async () => {
      try {
        const productIds = [
          ...new Set(
            record.items.map((item) => String(item.productId || "")).filter(Boolean),
          ),
        ];

        const entries = await Promise.all(
          productIds.map(async (productId) => {
            if (isEntity) {
              // Open custody of the holder, one row per stock row (batch).
              const custody = await quarantineEntityService.getCustody({
                source:
                  record.source === "transport_vehicle" ? "vehicle" : record.source,
                holderId: Number(record.sourceId),
                sectorId: Number(record.sectorId),
                productId: Number(productId),
              });
              const byStock = new Map();
              (custody?.items || []).forEach((row) => {
                const balance = toNum(row.balanceQty);
                if (!row.stockId || balance <= 0) return;
                const key = String(row.stockId);
                const existing = byStock.get(key);
                if (existing) {
                  existing.availableQty += balance;
                } else {
                  byStock.set(key, {
                    id: row.stockId,
                    batchNo: row.batchNo || "",
                    availableQty: balance,
                  });
                }
              });
              return [
                productId,
                Array.from(byStock.values()).sort((a, b) => toNum(a.id) - toNum(b.id)),
              ];
            }

            const rows = await stockService.getAllUnpaged({
              productId,
              sectorId: record.sectorId,
              stockPool: "available",
              stockCondition: "good",
              availablePoolOnly: true,
            });
            const eligible = (rows || [])
              .filter((row) => toNum(row.availableQty) > 0)
              .sort(
                (a, b) =>
                  String(a.acquiredAt || "").localeCompare(String(b.acquiredAt || "")) ||
                  toNum(a.id) - toNum(b.id),
              );
            return [productId, eligible];
          }),
        );

        if (!cancelled) {
          setAlerts(
            buildBatchAlerts(record, Object.fromEntries(entries), isEntity),
          );
        }
      } catch {
        // The notice is advisory only; the server still validates on update.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [record?.id, record?.status]);

  if (dismissed || alerts.length === 0) return null;

  return (
    <div
      role="alert"
      className="fixed inset-x-0 top-4 z-[99999] mx-auto w-[min(92vw,680px)] rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 shadow-xl dark:border-amber-600 dark:bg-amber-950 dark:text-amber-100"
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <p className="font-semibold">ব্যাচ সংক্রান্ত সতর্কতা</p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-lg leading-none opacity-70 hover:opacity-100"
          aria-label="বন্ধ করুন"
        >
          ×
        </button>
      </div>
      <ul className="max-h-[40vh] list-disc space-y-1.5 overflow-y-auto pl-5">
        {alerts.map((alert) => (
          <li
            key={alert.key}
            className={alert.level === "error" ? "font-medium text-red-700 dark:text-red-300" : ""}
          >
            {alert.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

// const ACTION_MAP = {
//   submit: "submit",
//   startReview: "startReview",
//   decide: "decideItem",
//   stock: "returnToStock",
//   close: "close",
//   cancel: "cancel",
// };

// const WORKFLOW_ACTION_OPTIONS = [
//   { label: "Submit for Review", value: "submit" },
//   { label: "Start Review", value: "startReview" },
//   { label: "Decide Disposition", value: "decide" },
//   { label: "Return Clear Items to Stock", value: "stock" },
//   { label: "Close Entry", value: "close" },
//   { label: "Cancel Entry", value: "cancel" },
// ];

const ACTION_MAP = {
  submitAndStartReview: "submitAndStartReview",   // NEW
  submit: "submit",
  startReview: "startReview",
  decide: "decideItem",
  stock: "returnToStock",
  close: "close",
  cancel: "cancel",
};

const WORKFLOW_ACTION_OPTIONS = [
  { label: "Submit & Start Review", value: "submitAndStartReview" },   // NEW, first = default
  { label: "Submit for Review", value: "submit" },
  { label: "Start Review", value: "startReview" },
  { label: "Decide Disposition", value: "decide" },
  { label: "Return Clear Items to Stock", value: "stock" },
  { label: "Close Entry", value: "close" },
  { label: "Cancel Entry", value: "cancel" },
];


const TRANSITION_RULES = {
    draft: ["submitAndStartReview", "submit", "cancel"],
  pending_review: ["startReview", "cancel"],
  under_review: ["decide", "cancel"],
  decided: ["stock", "close"],
  closed: [],
  cancelled: [],
};

// Only these statuses allow editing the quarantine entry itself
const EDITABLE_STATUSES = ["draft", "pending_review"];

const WORKFLOW_STEPS = [
  { key: "draft", label: "Draft" },
  { key: "pending_review", label: "Pending Review" },
  { key: "under_review", label: "Under Review" },
  { key: "decided", label: "Decided" },
  { key: "cancelled", label: "Cancelled" },
  { key: "closed", label: "Closed" },
];

function resolveQuarantineAllowedActions(record = {}, { canUpdate, canApprove, canJustify } = {}) {
  const status = record?.status || "draft";
  const actions = [];

 if (status === "draft") {
  if (record.canSubmit && canUpdate && canApprove) {
    actions.push("submitAndStartReview");
  }
  if (record.canSubmit && canUpdate) {
    actions.push("submit");
  }
  if (record.canCancel && canUpdate) {
    actions.push("cancel");
  }
} else if (status === "pending_review") {
    if (record.canStartReview && canApprove) {
      actions.push("startReview");
    }
    if (record.canCancel && canUpdate) {
      actions.push("cancel");
    }
  } else if (status === "under_review") {
    if (record.canDecide && (canApprove || canJustify)) {
      actions.push("decide");
    }
    if (record.canCancel && canUpdate) {
      actions.push("cancel");
    }
  } else if (status === "decided") {
    if ((record.returnItems?.length || 0) > 0 && canApprove) {
      actions.push("stock");
    }
    if (record.canClose && canApprove) {
      actions.push("close");
    }
    if (record.canCancel && canUpdate) {
      actions.push("cancel");
    }
  }

  return actions;
}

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
  return `৳${Number(value || 0).toLocaleString()}`;
}

function formatSourceLabel(value) {
  return String(value || "other")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function roundQty(value) {
  return Math.round(Number(value || 0) * 1000) / 1000;
}

// Merges repeated lines of the same product into one entry with summed qty.
// Summary mode (parent row): groups by product only.
// Detail mode (expanded table): also requires UOM, unit cost, type, condition,
// decision and batch to match, so lines that differ in those are never merged.
function groupQuarantineItems(items = [], detailed = false) {
  const groups = new Map();

  items.forEach((item, index) => {
    const productKey = item.productId ?? item.productName ?? `idx-${index}`;
    const key = detailed
      ? [
          productKey,
          formatUomLabel(item),
          item.unitCost ?? "",
          item.productType ?? "",
          item.condition ?? "",
          item.decision ?? "",
          item.batchNo ?? "",
          item.serialNo ?? "",
          String(getTransferableState(item)),
          String(Boolean(item.transferred)),
        ].join("|")
      : String(productKey);

    const existing = groups.get(key);
    if (existing) {
      existing.quantity = roundQty(existing.quantity + Number(item.quantity || 0));
      existing.totalCost = roundQty(existing.totalCost + Number(item.totalCost || 0));
      existing.lineCount += 1;
    } else {
      groups.set(key, {
        ...item,
        quantity: roundQty(item.quantity),
        totalCost: roundQty(item.totalCost),
        lineCount: 1,
        groupKey: key,
      });
    }
  });

  return Array.from(groups.values());
}

function buildPrimaryItemLabel(record = {}) {
  const items = Array.isArray(record.items) ? record.items : [];

  if (!items.length) {
    const totalItems = Number(record.totalItems || 0);
    return totalItems > 0 ? `${totalItems} quarantine line${totalItems === 1 ? "" : "s"}` : "No lines captured";
  }

  const grouped = groupQuarantineItems(items);
  const firstItem = grouped[0];
  const additionalCount = grouped.length - 1;
  return additionalCount > 0 ? `${firstItem.productName} +${additionalCount}` : firstItem.productName;
}

function formatProductConditionLabel(value) {
  return String(value || "other")
    .replace(/-/g, " ")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function formatDecisionLabel(value) {
  return String(value || "pending")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

// Backend flags each recheck item with isTransferAble ("Yes"/"No").
// Returns true / false, or null when the API did not send the flag.
function getTransferableState(item = {}) {
  const raw = item.isTransferAble ?? item.isTransferable ?? item.is_transfer_able;
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw === "boolean") return raw;
  return String(raw).trim().toLowerCase() === "yes";
}

function TransferableBadge({ item }) {
  const state = getTransferableState(item);
  if (state === null) return <span className="text-slate-400">—</span>;
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
        state
          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
          : "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300"
      }`}
    >
      {state ? "Yes" : "No"}
    </span>
  );
}

function buildDeciderLabel(record = {}) {
  const items = Array.isArray(record.items) ? record.items : [];
  const names = [
    ...new Set(
      items
        .map((item) => item.decider?.name || item.deciderName)
        .filter(Boolean),
    ),
  ];

  if (!names.length) {
    return "—";
  }

  return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
}

export default function QuarantineIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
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
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [quarantineSectorFilter, setQuarantineSectorFilter] = useState("");
  const [originSectorOptions, setOriginSectorOptions] = useState([]);
  const [quarantineSectorOptions, setQuarantineSectorOptions] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [highlightedRecordId, setHighlightedRecordId] = useState(null);
  const highlightTimeoutRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.quarantine.read], user?.permissions || []);
  const canCreate = authorizationService.canRender([permissions.quarantine.create], user?.permissions || []);

   const canReadPrice = authorizationService.canRender(
    [permissions.quarantine.price],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender([permissions.quarantine.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.quarantine.approve], user?.permissions || []);
  const canJustify = authorizationService.canRender([permissions.quarantine.justification], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.quarantine.print], user?.permissions || []);
  const printView = useScmSummaryPrint("quarantine_summary_report", {
    canPrint,
    buildListParams: () => ({
      search: search || undefined,
      status: statusFilter || undefined,
      sectorId: sectorFilter || undefined,
      quarantineSectorId: quarantineSectorFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      withItems: true,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => quarantineService.getAll(params),
  });
    const [printOrientation, setPrintOrientation] = useState("landscape");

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



  const loadRecords = async ({ showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }

    setError("");

    try {
      const response = await quarantineService.getAll({
        limit: perPage,
        page,
        search: search || undefined,
        status: statusFilter || undefined,
        sectorId: sectorFilter || undefined,
        quarantineSectorId: quarantineSectorFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        withItems: true,
        ...hierarchy.queryParams,
      });
      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (loadError) {
      setError(quarantineService.getErrorMessage(loadError, "Failed to load quarantine entries."));
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  const syncQuarantineTable = async () => {
    setTableSyncing(true);
    try {
      await loadRecords({ showLoading: false });
    } finally {
      setTableSyncing(false);
    }
  };

  useEffect(() => {
    let active = true;

    Promise.all([
      sectorService.getSectorFilterList(),
      sectorService.getSelector(),
    ])
      .then(([permittedResult, allResult]) => {
        if (!active) {
          return;
        }

        setOriginSectorOptions(
          filterSectorOptionsByAccess(
            toSectorSelectOptions(permittedResult),
            user,
          ),
        );
        setQuarantineSectorOptions(toSectorSelectOptions(allResult));
      })
      .catch((loadError) => {
        console.error("Failed to load sector options:", loadError);
        if (active) {
          setOriginSectorOptions([]);
          setQuarantineSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const originSectorPlaceholder = allSectorsPlaceholderLabel(user);
  const quarantineSectorPlaceholder = "All sectors";

  useEffect(() => {
    if (!canRead) {
      setLoading(false);
      return;
    }

    loadRecords();
    return undefined;
  }, [canRead, page, perPage, search, statusFilter, sectorFilter, quarantineSectorFilter, startDate, endDate, hierarchy.appliedKey]);

  const handleReload = () => {
    syncQuarantineTable();
  };

  const filtered = useMemo(() => {
    return records;
  }, [records]);

  const totalQty = filtered.reduce((sum, record) => sum + Number(record.totalQty || 0), 0);
  const totalValue = filtered.reduce((sum, record) => sum + Number(record.totalValue || 0), 0);
  const draftCount = filtered.filter((record) => record.status === "draft").length;
  const reviewLaneCount = filtered.filter((record) => ["pending_review", "under_review"].includes(record.status)).length;
  const decidedCount = filtered.filter((record) => record.status === "decided").length;
  const closedCount = filtered.filter((record) => record.status === "closed").length;
  const actionReadyCount = filtered.filter((record) => record.canSubmit || record.canStartReview || record.canDecide || record.status === "decided").length;

  const sourceMix = useMemo(() => {
    const bySource = filtered.reduce((accumulator, record) => {
      const key = record.source || "other";

      if (!accumulator[key]) {
        accumulator[key] = {
          source: key,
          rowCount: 0,
          totalQty: 0,
          totalValue: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].totalQty += Number(record.totalQty || 0);
      accumulator[key].totalValue += Number(record.totalValue || 0);

      return accumulator;
    }, {});

    return Object.values(bySource)
      .sort((left, right) => right.rowCount - left.rowCount || right.totalQty - left.totalQty)
      .slice(0, 4);
  }, [filtered]);

  const sectorPressure = useMemo(() => {
    const bySector = filtered.reduce((accumulator, record) => {
      const key = record.sectorId || record.sectorName;

      if (!accumulator[key]) {
        accumulator[key] = {
          sectorKey: String(key),
          sectorName: record.sectorName,
          rowCount: 0,
          actionReadyCount: 0,
          totalQty: 0,
        };
      }

      accumulator[key].rowCount += 1;
      accumulator[key].actionReadyCount += record.canSubmit || record.canStartReview || record.canDecide || record.status === "decided" ? 1 : 0;
      accumulator[key].totalQty += Number(record.totalQty || 0);

      return accumulator;
    }, {});

    return Object.values(bySector)
      .sort((left, right) => right.actionReadyCount - left.actionReadyCount || right.rowCount - left.rowCount || right.totalQty - left.totalQty)
      .slice(0, 4);
  }, [filtered]);

  const nextWorkflowRecord = useMemo(() => {
    const priority = {
      under_review: 4,
      pending_review: 3,
      draft: 2,
      decided: 1,
      closed: 0,
      cancelled: 0,
    };

    return [...filtered]
      .sort((left, right) => (
        (priority[right.status] || 0) - (priority[left.status] || 0)
        || Number(right.totalQty || 0) - Number(left.totalQty || 0)
        || String(left.entryDate || "9999-12-31").localeCompare(String(right.entryDate || "9999-12-31"))
      ))[0] || null;
  }, [filtered]);

  const QuarantineExpandedRow = useCallback(({ data }) => {
    const detailsUrl = `/quarantine-details/${data.id}`;
    const rawItems = data?.items || [];
    const items = groupQuarantineItems(rawItems, true);
    const productCount = new Set(items.map((item) => item.productId ?? item.productName)).size;
    const primaryItemName = items[0]?.productName || "Product";

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-start gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Recheck Items
            </div>
            <div className="truncate text-xs text-slate-500">
              {data?.code || "Recheck entry"} • {primaryItemName}
            </div>
          </div>

          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            <div className="rounded-full bg-cyan-100 px-3 py-1 text-xs font-medium text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300">
              {productCount} Product{productCount === 1 ? "" : "s"}
              {rawItems.length !== productCount ? ` • ${rawItems.length} Lines` : ""}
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

        <div className="overflow-x-auto p-4">
          <table className="min-w-full table-fixed border-collapse text-sm">
            <thead>
              <tr>
                <Th className="max-w-none text-left">Product</Th>
                <Th className="w-[90px] whitespace-nowrap">Qty</Th>
                <Th className="w-[100px] whitespace-nowrap">UOM</Th>
                {canReadPrice && (
                  <>
                    <Th className="w-[110px] whitespace-nowrap">Unit cost</Th>
                    <Th className="w-[110px] whitespace-nowrap">Total</Th>
                  </>
                )}
                <Th className="w-[160px] max-w-none text-left">Serial no</Th>
                <Th className="w-[140px] max-w-none text-left">Product type</Th>
                <Th className="w-[140px] max-w-none text-left">Product condition</Th>
                <Th className="w-[140px] max-w-none text-left">Decision</Th>
                <Th className="w-[120px] whitespace-nowrap text-left">Transferable</Th>
                <Th className="w-[120px] whitespace-nowrap text-left">Batch</Th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <Td colSpan={canReadPrice ? 11 : 9} className="py-4 text-center text-slate-500">
                    No quarantine lines captured.
                  </Td>
                </tr>
              ) : (
                items.map((item) => (
                  <tr key={item.groupKey}>
                    <Td className="max-w-none text-left">
                      <div className="font-medium text-slate-800 dark:text-slate-100">
                        {item.productName || `Product #${item.productId}`}
                      </div>
                      {item.sku ? (
                        <div className="text-xs text-slate-500">{item.sku}</div>
                      ) : null}
                    </Td>
                    <Td className="whitespace-nowrap">
                      {Number(item.quantity || 0).toLocaleString()}
                    </Td>
                    <Td className="whitespace-nowrap">{formatUomLabel(item)}</Td>
                    {canReadPrice && (
                      <>
                        <Td className="whitespace-nowrap">
                          {formatCurrency(item.unitCost)}
                        </Td>
                        <Td className="whitespace-nowrap">
                          {formatCurrency(item.totalCost)}
                        </Td>
                      </>
                    )}
                    <Td className="max-w-none break-words text-left font-mono text-xs">
                      {item.serialNo
                        ? String(item.serialNo)
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((s) => <div key={s}>{s}</div>)
                        : "—"}
                    </Td>
                    <Td className="max-w-none text-left">
                      {item.productType || "—"}
                    </Td>
                    <Td className="max-w-none text-left">
                      {formatProductConditionLabel(item.condition)}
                    </Td>
                    <Td className="max-w-none text-left">
                      {formatDecisionLabel(item.decision)}
                    </Td>
                    <Td className="whitespace-nowrap text-left">
                      <TransferableCell item={item} />
                    </Td>
                    <Td className="whitespace-nowrap text-left">
                      {item.batchNo || "—"}
                    </Td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  }, [canReadPrice]);

  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  // Jumps from a sector-card list entry to that record's row in the main
  // table: narrows the server-paged table down to that exact entry, scrolls
  // the table into view, and flashes the row briefly so it's easy to spot.
  const handleSectorItemClick = useCallback((item) => {
    if (!item) {
      return;
    }

    setSearch(item.code || "");
    setStatusFilter(item.status || "");
    setSectorFilter("");
    setQuarantineSectorFilter("");
    setPage(1);
    setHighlightedRecordId(item.recordId ?? null);

    if (highlightTimeoutRef.current) {
      clearTimeout(highlightTimeoutRef.current);
    }
    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedRecordId(null);
    }, 4000);

    requestAnimationFrame(() => {
      const tableElement = document.getElementById("quarantine-main-table");
      if (tableElement) {
        tableElement.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }, []);

  const mainTableRowStyles = useMemo(
    () => [
      {
        when: (row) => row.id === highlightedRecordId,
        style: {
          backgroundColor: "rgba(6, 182, 212, 0.14)",
          boxShadow: "inset 3px 0 0 0 #06b6d4",
        },
      },
    ],
    [highlightedRecordId],
  );

  const columns = [
    {
      name: "Workflow",
      width: "125px",
      cell: (row) => {
        const rowAllowedActions = resolveQuarantineAllowedActions(row, {
          canUpdate,
          canApprove,
          canJustify,
        });
        const canOpenActions = rowAllowedActions.length > 0;

        return (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              if (canOpenActions) {
                setSelectedForStatus({
                  action: "status",
                  data: row,
                  allowedActions: rowAllowedActions,
                });
              }
            }}
            className={canOpenActions ? "cursor-pointer" : "cursor-default"}
          >
            <ScmStatusBadge status={row.status} />
          </button>
        );
      },
    },
    {
      name: "Entry",
      selector: (row) => row.code,
      sortable: true,
      grow: 1.3,
      cell: (row) => printView.renderIdentifierButton(row),
    },
    {
      name: "Origin sector",
      selector: (row) => row.sectorName,
      sortable: true,
      width: "130px",
      cell: (row) => <ScmSectorBadge name={row.sectorName || row.sector} />,
    },
    {
      name: "Recheck sector",
      selector: (row) => row.quarantineSectorName || "—",
      sortable: true,
      width: "140px",
      cell: (row) => <ScmSectorBadge name={row.quarantineSectorName || row.quarantineSector} variant="destination" />,
    },
    {
      name: "Source",
      selector: (row) => `${formatSourceLabel(row.source)} ${row.sourceDisplayName || row.sourceReference || ""}`.trim(),
      sortable: true,
      width: "150px",
      cell: (row) => {
        const sourceName = row.sourceDisplayName || row.sourceReference;
        return (
          <div className="leading-tight">
            <p className="font-medium text-slate-700 dark:text-slate-200">{formatSourceLabel(row.source)}</p>
            {sourceName ? (
              <p className="text-xs text-slate-500 dark:text-slate-400" title={row.sourceReference || sourceName}>{sourceName}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      name: "Items",
      sortable: false,
      minWidth: "200px",
      grow: 1.5,
      cell: (row) => {
        const lineItems = Array.isArray(row.items) ? row.items : [];

        if (!lineItems.length) {
          return (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {buildPrimaryItemLabel(row)}
            </span>
          );
        }

        const groupedItems = groupQuarantineItems(lineItems);
        const visibleItems = groupedItems;
        const fullList = groupedItems
          .map((item) => `${item.productName || `Product #${item.productId}`} (${item.quantity ?? 0} ${item.unitName || ""})`.trim())
          .join("\n");

        return (
          <div className="space-y-0.5 py-1 leading-tight" title={fullList}>
            {visibleItems.map((item, index) => (
              <p
                key={item.id || index}
                className="break-words text-xs text-left font-medium text-slate-700 dark:text-slate-200"
              >
                {item.productName || `Product #${item.productId}`}
                <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                  × {item.quantity ?? 0}
                </span>
              </p>
            ))}
          </div>
        );
      },
    },
    {
      name: "Qty",
      selector: (row) => row.totalQty,
      sortable: true,
      width: "90px",
      right: true,
      cell: (row) => <span className="font-medium text-slate-700 dark:text-slate-200">{Number(row.totalQty || 0).toLocaleString()}</span>,
    },
    ...(canReadPrice
  ? [
    {
      name: "Value",
      selector: (row) => row.totalValue,
      sortable: true,
      width: "115px",
      right: true,
      cell: (row) => <span className="font-medium text-amber-600">{formatCurrency(row.totalValue)}</span>,
    },
    ]
  : []),
    {
  name: "Auth",
  sortable: false,
  minWidth: "200px",
  cell: (row) => (
    <div className="space-y-1 text-[10px]">
      <div>
        <span className="font-semibold">Created By:</span>{" "}
        {row.creatorName || row.creator?.name || "—"}
      </div>

      <div>
        <span className="font-semibold">Updated By:</span>{" "}
        {row.updaterName || row.updater?.name || "—"}
      </div>

      <div>
        <span className="font-semibold">Approved By:</span>{" "}
        {row.reviewerName || row.reviewer?.name || "—"}
      </div>

      <div>
        <span className="font-semibold">Decided By:</span>{" "}
        {buildDeciderLabel(row)}
      </div>
    </div>
  ),
},
    {
      name: "Actions",
      width: "110px",
      ignoreRowClick: true,
      cell: (row) => {
        const rowAllowedActions = resolveQuarantineAllowedActions(row, {
          canUpdate,
          canApprove,
          canJustify,
        });
        const canUpdateStatus = rowAllowedActions.length > 0;

        return (
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => prefetchNavigate(`/quarantine-details/${row.id}`, { source: "action-button" })}
              className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-green-600 dark:hover:bg-slate-700"
            >
              <Icon icon="heroicons:eye" width={16} />
            </button>
          {canUpdate && EDITABLE_STATUSES.includes(row.status || "draft") && (
              <button
                type="button"
                title="Edit quarantine entry"
                onClick={() => navigate(`/quarantine-update/${row.id}`)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-blue-600 dark:hover:bg-slate-700"
              >
                <Icon icon="heroicons:pencil-square" width={16} />
              </button>
            )}
            {canUpdateStatus && (
              <button
                type="button"
                title="Update workflow status"
                onClick={() =>
                  setSelectedForStatus({
                    action: "status",
                    data: row,
                    allowedActions: rowAllowedActions,
                  })
                }
                className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-700"
              >
                <Icon icon="heroicons:arrow-path" width={16} />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  if (!canRead) {
    return <ScmAccessScopeNotice title="Recheck access required" message="This account does not have quarantine read permission." />;
  }

  return (
    <div className="min-w-0 space-y-4 pb-6">
     <ScmPageHeader title="Recheck Inventory" subtitle="Manage damaged, defective, and suspect stock through intake, review, and downstream recovery lanes">
        {printView.showPrintView ? (
          <div className="mr-2 inline-flex items-center overflow-hidden rounded-full border border-slate-200 text-xs font-semibold dark:border-slate-700">
            <button
              type="button"
              onClick={() => setPrintOrientation("landscape")}
              className={`px-3 py-1.5 transition ${
                printOrientation === "landscape"
                  ? "bg-teal-600 text-white"
                  : "bg-transparent text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              Landscape
            </button>
            <button
              type="button"
              onClick={() => setPrintOrientation("portrait")}
              className={`px-3 py-1.5 transition ${
                printOrientation === "portrait"
                  ? "bg-teal-600 text-white"
                  : "bg-transparent text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              Portrait
            </button>
          </div>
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
            label="New Recheck Entry"
            variant="primary"
            onClick={() => navigate("/quarantine-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="quarantine_summary_report"
          rows={resolvePrintRows(printView, filtered)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filtered,
              {
                orientation: printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}
{/* Sector-Wise Recheck Status Section */}
<section className="rounded-[24px] border border-slate-200/80 bg-white/95 p-5 shadow-[0_20px_45px_-34px_rgba(15,23,42,0.45)] dark:border-slate-800 dark:bg-[#0f172a]">
  {/* Top Section Header with Global Totals */}
  <div className="flex flex-col gap-2 border-b border-slate-200/80 pb-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <div className="inline-flex rounded-full bg-cyan-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400">
        Sector Overview
      </div>
      <h2 className="mt-1 text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-2xl">
        Sector-Wise Recheck Status
      </h2>
    </div>

    {/* Global Totals Header Summary */}
    {(() => {
      const globalTotals = records.reduce(
        (acc, record) => {
          const itemCount =
            Array.isArray(record.items) && record.items.length > 0
              ? record.items.length
              : 1;
          if (record.status === "pending_review") {
            acc.pending += itemCount;
          } else if (record.status === "under_review") {
            acc.underReview += itemCount;
          }
          return acc;
        },
        { pending: 0, underReview: 0 }
      );

      return (
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-500">
            <span>Total Pending Review:</span>
            <span className="text-sm font-bold">{globalTotals.pending}</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-400">
            <span>Total Under Review:</span>
            <span className="text-sm font-bold">{globalTotals.underReview}</span>
          </div>
        </div>
      );
    })()}
  </div>

  {/* Horizontal Scrollable Sector Cards Container */}
  <div className="mt-4 overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700">
    {(() => {
      // Group records by sector, then by entry (entryNo) within that sector.
      // Each entry becomes exactly one row, since an entry's status is
      // either pending_review or under_review (never both) — the row shows
      // that entry's own item count under the matching column, 0 under the
      // other.
      const sectorMap = records.reduce((acc, record) => {
        const sectorName =
          record.sectorName || record.quarantineSectorName || "Unassigned Sector";
        const status = record.status;

        if (!acc[sectorName]) {
          acc[sectorName] = [];
        }

        if (status !== "pending_review" && status !== "under_review") {
          return acc;
        }

        const items = Array.isArray(record.items) ? record.items : [];
        const primaryProductName = items[0]?.productName || `${record.totalItems || 1} line item(s)`;
        const additionalCount = items.length > 1 ? items.length - 1 : 0;
        const productLabel = additionalCount > 0 ? `${primaryProductName} +${additionalCount}` : primaryProductName;
        const itemCount = items.length > 0 ? items.length : (record.totalItems || 1);

        acc[sectorName].push({
          key: `${record.id}`,
          recordId: record.id,
          code: record.code,
          productLabel,
          quantity: record.totalQty,
          status,
          pendingCount: status === "pending_review" ? itemCount : 0,
          underReviewCount: status === "under_review" ? itemCount : 0,
        });

        return acc;
      }, {});

      // const sectorList = Object.entries(sectorMap);

      const sectorList = Object.entries(sectorMap).sort(([nameA, entriesA], [nameB, entriesB]) => {
  const totalA = entriesA.reduce((sum, e) => sum + e.pendingCount + e.underReviewCount, 0);
  const totalB = entriesB.reduce((sum, e) => sum + e.pendingCount + e.underReviewCount, 0);

  if (totalB !== totalA) return totalB - totalA; // highest total first
  return nameA.localeCompare(nameB);             // tie-break: A-Z by sector name
});

      if (sectorList.length === 0) {
        return (
          <div className="flex h-24 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            No quarantine records found.
          </div>
        );
      }

      return (
        <div className="flex flex-nowrap gap-4">
          {sectorList.map(([sectorName, entries]) => (
            <div
              key={sectorName}
              className="flex w-[340px] flex-shrink-0 flex-col rounded-2xl border border-slate-700/60 bg-[#0b1329] p-4 text-slate-100 shadow-lg"
            >
              {/* Sector Title Header */}
              <div className="mb-3">
                <ScmSectorBadge name={sectorName} title={sectorName} />
              </div>

              {/* Column Header inside Sector Card */}
              <div className="mb-2 grid grid-cols-[1fr_64px_84px] gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-800 pb-1">
                <span>Recheck</span>
                <span className="text-center text-amber-500">Pending</span>
                <span className="text-center text-cyan-400">Under Review</span>
              </div>

              {/* Scrollable list of rows, one per entry */}
              <div className="max-h-[190px] min-h-[80px] overflow-y-auto space-y-1.5 pr-1 scrollbar-thin scrollbar-thumb-slate-700">
                {entries.length === 0 ? (
                  <div className="flex h-full min-h-[70px] items-center justify-center text-center text-[11px] text-slate-500">
                    No pending or under review entries.
                  </div>
                ) : (
                  entries.map((entry) => (
                    <div
                      key={entry.key}
                      className="grid grid-cols-[1fr_64px_84px] gap-2 items-center rounded-lg bg-slate-900/60 p-2 text-xs border border-slate-800/80"
                    >
                      <button
                        type="button"
                        onClick={() => handleSectorItemClick(entry)}
                        title={`Go to ${entry.code} in the main table`}
                        className="flex min-w-0 flex-col items-start text-left transition hover:opacity-80"
                      >
                        <span className="w-full truncate font-semibold text-slate-200">
                          {entry.code}
                        </span>
                        <span className="w-full truncate text-[10px] text-slate-400">
                          {entry.productLabel}
                          {entry.quantity != null ? ` • Qty ${Number(entry.quantity).toLocaleString()}` : ""}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSectorItemClick(entry)}
                        disabled={entry.pendingCount === 0}
                        title={entry.pendingCount > 0 ? "Go to entry in the main table" : undefined}
                        className={`flex items-center justify-center rounded py-1 font-bold transition ${
                          entry.pendingCount > 0
                            ? "bg-amber-500/10 text-amber-500 border border-amber-500/20 hover:border-amber-400 hover:bg-amber-500/20 cursor-pointer"
                            : "bg-slate-800/40 text-slate-600 border border-slate-800 cursor-default"
                        }`}
                      >
                        {entry.pendingCount}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSectorItemClick(entry)}
                        disabled={entry.underReviewCount === 0}
                        title={entry.underReviewCount > 0 ? "Go to entry in the main table" : undefined}
                        className={`flex items-center justify-center rounded py-1 font-bold transition ${
                          entry.underReviewCount > 0
                            ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:border-cyan-400 hover:bg-cyan-500/20 cursor-pointer"
                            : "bg-slate-800/40 text-slate-600 border border-slate-800 cursor-default"
                        }`}
                      >
                        {entry.underReviewCount}
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      );
    })()}
  </div>
</section>
          <div className="grid gap-4 ">
            <div className="space-y-4">
              <ScmFilterBar
              title={
              <span className="grid grid-cols-5 gap-4">
                Recheck filters
                <InfoTooltip content="Use search, workflow, sector, and intake window to narrow the server-paged quarantine feed before jumping into row-level review actions." />
              </span>
            }
               
                onReset={() => {
                  setSearch("");
                  setStatusFilter("");
                  setSectorFilter("");
                  setQuarantineSectorFilter("");
                  setStartDate("");
                  setEndDate("");
                  hierarchy.reset();
                  setPage(1);
                }}
                onSearch={() => {
                  hierarchy.apply();
                  setPage(1);
                }}
                onSync={syncQuarantineTable}
                syncing={loading || tableSyncing}
                syncDisabled={loading || tableSyncing}
                syncLabel="Sync quarantine filters"
              >
                <div>
                  <label className={FILTER_LABEL_CLASSNAME} htmlFor="quarantineSearch">Lookup</label>
                  <input
                    id="quarantineSearch"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Search by entry no, sector, source, or product..."
                    className={FILTER_CONTROL_CLASSNAME}
                  />
                </div>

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
            <strong>Draft</strong> – Review record has been created but not yet submitted.
          </li>

          <li>
            <strong>Pending Review</strong> – Waiting for reviewers to begin the review process.
          </li>

          <li>
            <strong>Under Review</strong> – The review is currently in progress and decisions are being evaluated.
          </li>

          <li>
            <strong>Decided</strong> – A final review decision has been made and recorded.
          </li>

          <li>
            <strong>Closed</strong> – The review process has been completed and officially closed.
          </li>

          <li>
            <strong>Cancelled</strong> – The review has been cancelled and no further action will be taken.
          </li>
        </ul>
      </div>
    </>
  }
/>
                  
                {" "}
              </div>
                  <ScmSearchableSelect
                    inputId="quarantineStatusFilter"
                    value={statusFilter}
                    onChange={(value) => {
                      setStatusFilter(value);
                      setPage(1);
                    }}
                    options={STATUS_FILTER_OPTIONS}
                    placeholder="All workflow states"
                  />
                </div>

                <div>
                  <label className={FILTER_LABEL_CLASSNAME} htmlFor="quarantineOriginSectorFilter">Origin sector</label>
                  <ScmSearchableSelect
                    inputId="quarantineOriginSectorFilter"
                    value={sectorFilter}
                    onChange={(value) => {
                      setSectorFilter(value);
                      setPage(1);
                    }}
                    options={originSectorOptions}
                    placeholder={originSectorPlaceholder}
                  />
                </div>

                <div>
                  <label className={FILTER_LABEL_CLASSNAME} htmlFor="quarantineDestSectorFilter">Recheck sector</label>
                  <ScmSearchableSelect
                    inputId="quarantineDestSectorFilter"
                    value={quarantineSectorFilter}
                    onChange={(value) => {
                      setQuarantineSectorFilter(value);
                      setPage(1);
                    }}
                    options={quarantineSectorOptions}
                    placeholder={quarantineSectorPlaceholder}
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
                  startLabel="Entry from"
                  endLabel="Entry to"
                  startId="quarantineStartDate"
                  endId="quarantineEndDate"
                />
              </ScmFilterBar>

              {selectedForStatus && (
                <>
                  <BatchShortageNotice record={selectedForStatus.data} />
                  <ActionUpdateForm
                    canViewStockBalance={canApprove || canJustify}
                    selected={selectedForStatus}
                    setSelected={setSelectedForStatus}
                    service={quarantineService}
                    actionMap={ACTION_MAP}
                    statusOptions={WORKFLOW_ACTION_OPTIONS}
                    rules={TRANSITION_RULES}
                    allowedActions={selectedForStatus.allowedActions}
                    steps={WORKFLOW_STEPS}
                    workflowKind="quarantine"
                    onSuccess={handleReload}
                    title="Update Recheck Status"
                  />
                </>
              )}

              <div id="quarantine-main-table">
                {loading ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    Loading quarantine entries...
                  </div>
                ) : (
                  <ScmDataTable
                    title="Recheck queue"
                    description="Server-paged quarantine entries by workflow state, origin and quarantine sector, source, and nested line items."
                    columns={columns}
                    data={filtered}
                    expandableRows
                    expandableRowsComponent={QuarantineExpandedRow}
                    conditionalRowStyles={mainTableRowStyles}
                      onRowClicked={(record) => {
                    window.open(
                      `/quarantine-details/${record.id}`,
                      "_blank",
                      "noopener,noreferrer"
                    );
                  }}
                    onSync={syncQuarantineTable}
                    syncing={loading || tableSyncing}
                    syncDisabled={loading || tableSyncing}
                    syncLabel="Sync quarantine queue"
                    paginationServer

                    paginationDefaultPage={page}
                    paginationTotalRows={totalRows}
                    paginationPerPage={perPage}
                    onChangePage={(nextPage) => setPage(nextPage)}
                    onChangeRowsPerPage={(nextPerPage, nextPage) => {
                      setPerPage(nextPerPage);
                      setPage(nextPage);
                    }}
                  />
                )}
              </div>
            </div>

            
          </div>
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="quarantine_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />
    </div>
  );
}