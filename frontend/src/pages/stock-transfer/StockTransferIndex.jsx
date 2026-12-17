import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import {
  SCM_DEFAULT_PAGE_SIZE,
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmSectorBadge,
  ScmStatusBadge,
} from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import { LabelField, SearchableSelect } from "@/components/ui/FromField";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import StockTransferService from "@/services/StockTransferService";
import SectorService from "@/services/SectorService";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import SalesService from "@/services/SalesService";

const OUTSIDE_LABOUR_GROUP_ID = 1;

// labourGroupId is stored as unsignedBigInteger on the backend, so compare
// it numerically rather than as a string.
function isOutsideLabourGroup(labourGroupId) {
  return Number(labourGroupId) === OUTSIDE_LABOUR_GROUP_ID;
}

// The backend doesn't always resolve labourGroupName (it comes back null),
// so fall back to the same fixed set of groups the transfer form uses.
const LABOUR_GROUP_LABELS = {
  1: "Outside Labour",
  2: "Employee",
  3: "Inside Labour",
};

function getLabourGroupLabel(labourGroupId, labourGroupName) {
  if (labourGroupName) return labourGroupName;
  if (!labourGroupId) return null;
  return LABOUR_GROUP_LABELS[Number(labourGroupId)] || `Labour Group #${labourGroupId}`;
}

function SummaryCard({ label, value, note, tone = "slate" }) {
  const toneClasses = {
    slate:
      "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950/70",
    cyan: "border-cyan-200 bg-cyan-50/70 dark:border-cyan-500/20 dark:bg-cyan-500/10",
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
      <div className="pointer-events-none absolute bottom-[calc(100%+12px)] left-4 right-4 z-[9999] opacity-0 transition-all duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs leading-5 text-slate-600 shadow-2xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {note}
        </div>
      </div>
    </div>
  );
}

function FilterField({ label, children }) {
  return (
    <div>
      <LabelField className="pb-1.5">{label}</LabelField>
      {children}
    </div>
  );
}

function formatQty(value) {
  return Number(value || 0).toLocaleString(undefined, {
    maximumFractionDigits: 4,
  });
}

function QuantityProgress({ record }) {
  const requestedQty = Number(record.requestedQtyTotal || record.totalQty || 0);
  const dispatchedQty = Number(record.dispatchedQtyTotal || 0);
  const receivedQty = Number(record.receivedQtyTotal || 0);
  const dispatchProgress = Number(record.dispatchProgressPercent || 0);
  const receiptProgress = Number(record.receiptProgressPercent || 0);

  return (
    <div className="min-w-[220px] py-2">
      <div className="grid grid-cols-3 gap-2 text-[11px]">
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {formatQty(requestedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Requested</p>
        </div>
        <div>
          <p className="font-semibold text-cyan-700 dark:text-cyan-300">
            {formatQty(dispatchedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Dispatched</p>
        </div>
        <div>
          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
            {formatQty(receivedQty)}
          </p>
          <p className="text-slate-500 dark:text-slate-400">Received</p>
        </div>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Dispatch</span>
            <span>{dispatchProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-cyan-500 transition-all"
              style={{
                width: `${Math.max(0, Math.min(dispatchProgress, 100))}%`,
              }}
            />
          </div>
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Receipt</span>
            <span>{receiptProgress}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700">
            <div
              className="h-2 rounded-full bg-emerald-500 transition-all"
              style={{
                width: `${Math.max(0, Math.min(receiptProgress, 100))}%`,
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

const formatTransferFor = (value) =>
  value ? String(value).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "-";

export default function StockTransferIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [workflowLoadingId, setWorkflowLoadingId] = useState(null);
  const [error, setError] = useState("");
  const [labourInfo, setLabourInfo] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [fromSectorId, setFromSectorId] = useState("");
  const [toSectorId, setToSectorId] = useState("");
  const [labourFilter, setLabourFilter] = useState("");
  const [fromSectorOptions, setFromSectorOptions] = useState([]);
  const [toSectorOptions, setToSectorOptions] = useState([]);
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const serviceRef = useRef(null);
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockTransfer.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.stockTransfer.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.stockTransfer.update],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.stockTransfer.approve],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockTransfer.print],
    user?.permissions || [],
  );

  const canCancelAfterDispatch = authorizationService.canRender(
  [permissions.stockTransfer.cancel],
  user?.permissions || [],
);

// const canCancelAfterDispatch =
//   Boolean(user?.isSuperAdmin) ||
//   authorizationService.canRender(
//     [permissions.stockTransfer.cancelAfterDispatch],
//     user?.permissions || [],
//   );

  // Gates visibility of Unit Price / Total Cost in the expanded item table —
  // NOTE: uses permissions.stockTransfer.priceRead; rename this to match
  // whatever key actually exists in your permissions constants file.
  const canReadPrice = authorizationService.canRender(
    [permissions.stockTransfer.price],
    user?.permissions || [],
  );

  if (!serviceRef.current) {
    serviceRef.current = new StockTransferService();
  }

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const printView = useScmSummaryPrint("stock_transfer_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      ...hierarchy.queryParams,
      fromSectorId: fromSectorId || undefined,
      toSectorId: toSectorId || undefined,
      loadBy: labourFilter || undefined,
    }),
    fetchListPage: (params) => serviceRef.current.getAll(params),
  });


// get labour name 

const salesService = new SalesService();


useEffect(() => {
  let active = true;

  const loadLabourInfo = async () => {
    try {
      const labourList = await salesService.getLabourInfoList();

      if (active) {
        setLabourInfo(Array.isArray(labourList) ? labourList : []);
      }
    } catch (error) {
      console.error("Failed to load labour information:", error);

      if (active) {
        setLabourInfo([]);
      }
    }
  };

  loadLabourInfo();

  return () => {
    active = false;
  };
}, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      sectorServiceRef.current.getSectorFilterList(),
      sectorServiceRef.current.getSelector(),
    ])
      .then(([permittedResult, allResult]) => {
        if (!active) {
          return;
        }

        setFromSectorOptions(
          filterSectorOptionsByAccess(
            toSectorSelectOptions(permittedResult),
            user,
          ),
        );
        setToSectorOptions(toSectorSelectOptions(allResult));
      })
      .catch((err) => {
        console.error("Failed to load sector options:", err);
        if (active) {
          setFromSectorOptions([]);
          setToSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const fromSectorPlaceholder = allSectorsPlaceholderLabel(user);
  const toSectorPlaceholder = "All sectors";


const getLoaderName = (loadBy) => {
  if (!loadBy) {
    return "-";
  }

  const labour = labourInfo.find(
    (item) => String(item.value) === String(loadBy)
  );

  return labour?.labourName || labour?.label || "-";
};


const labourOptions = useMemo(
  () =>
    labourInfo
      .filter((item) => item?.value !== undefined && item?.value !== null)
      .map((item) => ({
        value: String(item.value),
        label: item.labourName || item.label || `Labour ${item.value}`,
      })),
  [labourInfo],
);

  const statusOptions = useMemo(
    () => [
      { value: "", label: "All workflow states" },
      { value: "draft", label: "Draft" },
      { value: "pending_approval", label: "Pending Approval" },
      { value: "approved", label: "Approved" },
      { value: "in_transit", label: "In Transit" },
      { value: "partially_received", label: "Partially Received" },
      { value: "received", label: "Received" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
    ],
    [],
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

  async function loadRecords({ showLoading = true } = {}) {
    if (!canRead) {
      setRecords([]);
      setTotalRows(0);
      setLoading(false);
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }

    setError("");

    try {
      const response = await serviceRef.current.getAll({
        limit: perPage,
        page,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        ...hierarchy.queryParams,
        fromSectorId: fromSectorId || undefined,
        toSectorId: toSectorId || undefined,
        loadBy: labourFilter || undefined,
      });

      setRecords(response.items || []);
      setTotalRows(resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }));
    } catch (requestError) {
      setError(
        serviceRef.current.getErrorMessage(
          requestError,
          "Failed to load stock transfers",
        ),
      );

      if (showLoading) {
        setRecords([]);
        setTotalRows(0);
      }
    } finally {
      if (showLoading) {
        setLoading(false);
      } else {
        setTableSyncing(false);
      }
    }
  }

  useEffect(() => {
    loadRecords().catch(() => undefined);
  }, [
    canRead,
    endDate,
    page,
    perPage,
    search,
    startDate,
    labourFilter,
    statusFilter,
    fromSectorId,
    toSectorId,
    hierarchy.appliedKey,
  ]);

  const filteredRecords = useMemo(() => {
    return records;
  }, [records]);

  const draftCount = filteredRecords.filter(
    (record) => record.status === "draft",
  ).length;
  const approvalCount = filteredRecords.filter(
    (record) => record.status === "pending_approval",
  ).length;
  const liveMovementCount = filteredRecords.filter((record) =>
    ["approved", "in_transit", "partially_received", "received"].includes(
      record.status,
    ),
  ).length;
  const completedCount = filteredRecords.filter(
    (record) => record.status === "completed",
  ).length;
  const requestedQty = filteredRecords.reduce(
    (sum, record) =>
      sum + Number(record.requestedQtyTotal || record.totalQty || 0),
    0,
  );
  const receivedQty = filteredRecords.reduce(
    (sum, record) => sum + Number(record.receivedQtyTotal || 0),
    0,
  );

  async function runWorkflowAction(action, successMessage) {
    try {
      await action();
      toast.success(successMessage);
      await loadRecords({ showLoading: false });
    } catch (requestError) {
      toast.error(
        serviceRef.current.getErrorMessage(
          requestError,
          "Stock transfer workflow update failed",
        ),
      );
    }
  }

  async function handleDispatch(record) {
    const vehicleNo =
      window.prompt(
        "Vehicle number for this dispatch:",
        record.vehicleNo || "",
      ) || "";
    const driverName =
      window.prompt(
        "Driver name for this dispatch:",
        record.driverName || "",
      ) || "";

    setWorkflowLoadingId(record.id);

    try {
      await runWorkflowAction(
        () => serviceRef.current.dispatch(record.id, { vehicleNo, driverName }),
        "Transfer dispatched.",
      );
    } finally {
      setWorkflowLoadingId(null);
    }
  }

  // async function handleWorkflowClick(record, actionName) {
  //   setWorkflowLoadingId(record.id);

  //   try {
  //     if (actionName === "submit") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.submit(record.id),
  //         "Transfer submitted for approval.",
  //       );
  //     }

  //     if (actionName === "approve") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.approve(record.id),
  //         "Transfer approved.",
  //       );
  //     }

  //     if (actionName === "complete") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.complete(record.id),
  //         "Transfer completed.",
  //       );
  //     }

  //     if (actionName === "cancel") {
  //       await runWorkflowAction(
  //         () => serviceRef.current.cancel(record.id),
  //         "Transfer cancelled.",
  //       );
  //     }
  //   } finally {
  //     setWorkflowLoadingId(null);
  //   }
  // }

  // staus update handler




const ACTION_MAP = {
  submit: "submit",
  approve: "approve",
  approve_and_dispatch: "approveAndDispatch",   // NEW
  dispatch: "dispatch",
  cancel: "cancel",
  complete: "complete",
};

const ACTION_TO_STATUS = {
  submit: "pending_approval",
  approve: "approved",
  approve_and_dispatch: "in_transit",           // NEW
  dispatch: "in_transit",
  complete: "completed",
  cancel: "cancelled",
};

  const STATUS_OPTIONS = [
    { value: "draft", label: "Draft" },
    { value: "pending_approval", label: "Pending Approval" },
    { value: "approved", label: "Approved" },
    { value: "in_transit", label: "In Transit" },
    { value: "partially_received", label: "Partially Received" },
    { value: "received", label: "Received" },
    { value: "completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
  ];

  // const TRANSITION_RULES = {
  //   draft: ["submit", "cancel"],
  //   pending_approval: ["approve", "cancel"],
  //   approved: ["dispatch", "cancel"],
  //   in_transit: ["receive"],
  //   partially_received: ["receive", "complete"],
  //   received: ["complete"],
  //   completed: [],
  //   cancelled: [],
  // };

  const TRANSITION_RULES = {
  draft: ["submit", "cancel"],
  pending_approval: ["approve_and_dispatch", "approve", "cancel"], // first = default
  approved: ["dispatch", "cancel"],
  in_transit: [],
  partially_received: ["complete"],
  received: ["complete"],
  completed: [],
  cancelled: [],
};

  const transitionRules = useMemo(
  () => ({
    ...TRANSITION_RULES,
    in_transit: canCancelAfterDispatch ? ["cancel"] : [],
  }),
  [canCancelAfterDispatch],
);

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending_approval", label: "Approval" },
    { key: "approved", label: "Approved" },
    { key: "in_transit", label: "In Transit" },
    { key: "partially_received", label: "Partially Received" },
    { key: "received", label: "Received" },
    { key: "completed", label: "Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  const [selectedForStatus, setSelectedForStatus] = useState(null);

  const handleReload = useCallback(async () => {
    await loadRecords({ showLoading: false });

    setExpandedData({});
    setLoadingExpand({});

    if (selectedForStatus?.data?.id) {
      try {
        const updated = await serviceRef.current.getOne(
          selectedForStatus.data.id,
        );
        setSelectedForStatus({
          action: "status",
          data: updated,
        });
      } catch (err) {
        console.error("Failed to refresh modal data:", err);
      }
    }
  }, [selectedForStatus?.data?.id]);

  async function handleWorkflowClick(record, actionName) {
    setWorkflowLoadingId(record.id);

    try {
      await runWorkflowAction(
        () => {
          if (actionName === "submit")
            return serviceRef.current.submit(record.id);
          if (actionName === "approve")
            return serviceRef.current.approve(record.id);
          if (actionName === "dispatch")
            return serviceRef.current.dispatch(record.id);
          if (actionName === "receive")
            return serviceRef.current.receive(record.id, []);
          if (actionName === "complete")
            return serviceRef.current.complete(record.id);
          if (actionName === "cancel")
            return serviceRef.current.cancel(record.id);
          throw new Error(`Unknown action: ${actionName}`);
        },
        `${actionName.charAt(0).toUpperCase() + actionName.slice(1)} successful.`,
      );
    } finally {
      setWorkflowLoadingId(null);
    }
  }

  // Expandable row

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});

  const loadStockTransferDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({ ...prev, [id]: true }));

    try {
      const res = await serviceRef.current.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res,
      }));
    } catch (err) {
      console.error("Failed to load Stock Transfer details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const StockTransferExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/stock-transfer-details/${data.id}`;

    const items = full?.data?.items || full?.items || [];

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/*  HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Stock Transfer Items
            </div>
            <div className="text-xs text-slate-500">
              {/* Using transferNo from the JSON */}
              {full?.data?.transferNo ||
                data?.transferNo ||
                "Loading..."} • {items[0]?.product?.productName || "Product"}
            </div>
          </div>

          <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            {items.length} Items
          </div>
          <div className="flex items-center justify-between">
            {/* DETAILS LINK */}
            <a
              href={detailsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-100 dark:bg-indigo-500/10 dark:text-indigo-400"
            >
              <span>For Quick Details</span>
              <Icon
                icon="heroicons:arrow-top-right-on-square"
                className="text-sm"
              />
            </a>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 border-b border-slate-200 px-4 py-3 text-sm dark:border-slate-700 md:grid-cols-3 xl:grid-cols-6">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Transport
            </p>

            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {full?.data?.transportType || full?.transportType || "-"}
            </p>
          </div>

          {isOutsideLabourGroup(
            full?.data?.labourGroupId || full?.labourGroupId,
          ) && (
            <>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Loader</p>

                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  {getLoaderName(full?.data?.loadBy || full?.loadBy) || "-"}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Labour Bill
                </p>

                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  ৳{formatQty(full?.data?.labourBill || full?.labourBill)}
                </p>
              </div>
            </>
          )}

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Labour Group
            </p>

            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {getLabourGroupLabel(
                full?.data?.labourGroupId || full?.labourGroupId,
                full?.data?.labourGroupName || full?.labourGroupName,
              ) || "-"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Account Head
            </p>

            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {full?.data?.accountHeadName || full?.accountHeadName || "-"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {/* Label toggles if quarantineId or the nested quarantine object exists */}
              {full?.data?.quarantineId ||
              full?.quarantineId ||
              full?.quarantine
                ? "Recheck No"
                : "Request No"}
            </p>

            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {/* Conditional value loader based on the source */}
              {full?.data?.quarantineId ||
              full?.quarantineId ||
              full?.quarantine
                ? full?.quarantine?.entryNo ||
                  full?.data?.quarantineNo ||
                  full?.quarantineNo ||
                  "-"
                : full?.product_request?.requestNo ||
                  full?.data?.requestNo ||
                  full?.requestNo ||
                  "-"}
            </p>
          </div>
        </div>

        {/*  TABLE */}
        <div className="w-full overflow-x-auto">
          <div className="min-w-[900px] md:min-w-[1100px] lg:min-w-full">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <Th className="max-w-none text-left">Status</Th>
                  <Th className="max-w-none text-left">Product</Th>
                  <Th className="max-w-none text-left">Transfer For</Th>
                  <Th className="max-w-none text-left">Serial No</Th>
                  <Th>Requested Qty</Th>
                  <Th className="text-right">Dispatched Qty</Th>
                  <Th className="text-right">Received Qty</Th>
                  <Th className="text-right">Variance Qty</Th>
                  {canReadPrice && <Th className="text-right">Unit Price</Th>}
                  {canReadPrice && <Th className="text-right">Total Cost</Th>}
                </tr>
              </thead>

              <tbody>
                {/*  LOADING */}
                {loading && (
                  <tr>
                    <Td colSpan={5} className="py-4 text-center text-slate-400">
                      Loading Stock Transfer items...
                    </Td>
                  </tr>
                )}

                {/* EMPTY */}
                {!loading && items.length === 0 && (
                  <tr>
                    <Td colSpan={5} className="py-4 text-center text-slate-400">
                      No Stock Transfer items found
                    </Td>
                  </tr>
                )}

                {/*  ITEMS */}
                {!loading &&
                  items.map((item, index) => (
                    <tr
                      key={
                        item.id ||
                        item.product?.id ||
                        item.productId ||
                        `${item.product?.productName || "stock-transfer-item"}-${index}`
                      }
                      className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                    >
                      <Td className="font-medium">
                        <ScmStatusBadge status={item.status} />
                      </Td>
                      <Td>{item.product?.productName}</Td>
                      <Td>{formatTransferFor(item.transferFor)}</Td>
                      <Td className="max-w-[220px] break-words text-left text-xs">
                        {String(item.serialNo || item.serial_no || "")
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean)
                          .join(", ") || "-"}
                      </Td>
                      <Td>
                        {item.requestedQty} {item.uomName || ""}
                      </Td>
                      <Td className="text-right font-semibold">
                        {item.dispatchedQty} {item.uomName || ""}
                      </Td>
                      <Td className="text-right font-semibold">
                        {item.receivedQty} {item.uomName || ""}
                      </Td>
                      <Td className="text-right font-semibold">
                        {item.varianceQty} {item.uomName || ""}
                      </Td>
                      {canReadPrice && (
                        <Td className="text-right">৳{item.unitCost}</Td>
                      )}
                      {canReadPrice && (
                        <Td className="text-right font-semibold">
                          ৳{item.totalCost}
                        </Td>
                      )}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };


const formatDateTime = (v) =>
  v
    ? new Date(v).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
    : null;

const getAuditTrail = (record) =>
  [
    {
      label: "Created by",
      name: record.audit?.createdBy || record.requestedByName,
      at: record.createdAt || record.created_at,
    },
    {
      label: "Updated by",
      name: record.audit?.updatedBy,
      at: record.updatedAt || record.updated_at,
    },
    {
      label: "Approved by",
      name: record.audit?.approvedBy,
      at: record.audit?.approvedAt,
    },
  ].filter((row) => row.name && row.name !== "-");

  const columns = [
    {
      name: "Status",
      minWidth: "100px",
      cell: (r) => (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedForStatus({ action: "status", data: r });
          }}
          className="cursor-pointer hover:opacity-80"
        >
          <ScmStatusBadge status={r.status} />
        </div>
      ),
    },
    {
      name: "Transfer Code",
      grow: 1.15,
      cell: (record) => (
        <div className="py-2">
          {printView.renderIdentifierButton(
            record,
            "text-left text-sm font-semibold text-emerald-700 hover:text-emerald-900 hover:underline",
          )}

          {/* Source Badges */}
          <div className="mt-1 flex flex-wrap gap-1">
            {record.quarantineId || record.quarantineItemId ? (
              <span className="inline-flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-medium text-purple-700 ring-1 ring-inset ring-purple-700/10 dark:bg-purple-400/10 dark:text-purple-400 dark:ring-purple-400/20">
                <Icon
                  icon="heroicons:shield-exclamation"
                  className="text-[11px]"
                />
                Recheck Source
              </span>
            ) : record.requestId || record.product_request_id ? (
              <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 ring-1 ring-inset ring-sky-700/10 dark:bg-sky-400/10 dark:text-sky-400 dark:ring-sky-400/20">
                <Icon icon="heroicons:document-text" className="text-[11px]" />
                From Request
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-500/10 dark:bg-slate-400/10 dark:text-slate-400 dark:ring-slate-400/20">
                Direct Transfer
              </span>
            )}
          </div>

          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {record.transferDate || "No transfer date"}
          </p>
        </div>
      ),
      sortable: true,
    },
    {
      name: "Route",
      grow: 1.25,
      minWidth: "170px",
      cell: (record) => (
        <div className="py-2">
          <ScmSectorBadge
            name={record.fromSectorName}
            code={record.fromSectorCode}
            variant="source"
          />
          <div className="mt-1 flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
            <Icon icon="heroicons:arrow-right" className="text-[11px]" />
            <ScmSectorBadge
              name={record.toSectorName}
              code={record.toSectorCode}
              variant="destination"
            />
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {/* {record.companyName || "Unknown company"} •{" "} */}
            {record.transferType === "branch_transfer"
              ? "Branch transfer"
              : "Sector transfer"}
          </p>
        </div>
      ),
    },
    {
      name: "Quantities",

      grow: 1.6,
      minWidth: "240px",
      cell: (record) => <QuantityProgress record={record} />,
    },
    {
      name: "Items",
      grow: 2.2,
      minWidth: "260px",
      maxWidth: "320px",
      wrap: true,
      style: { alignItems: "flex-start", justifyContent: "flex-start" },
      cell: (record) => {
        const items = record.items || [];

        if (items.length === 0) {
          return <span className="text-xs text-slate-400">No items</span>;
        }

        return (
          <div className="w-full py-2 text-left text-xs leading-5">
            {items.map((item, index) => (
              <div
                key={item.id || item.productId || `${item.productName}-${index}`}
                className="flex items-start gap-1 text-left"
              >
                <span
                  className="line-clamp-2 break-words font-medium text-slate-800 dark:text-slate-100"
                  title={item.productName || ""}
                >
                  {item.productName || "-"}
                </span>
                <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
                  ({formatQty(item.requestedQty)} {item.uomName || ""})
                </span>
                {item.transferFor && (
                  <span
                    className="line-clamp-1 break-words text-slate-500 dark:text-slate-400"
                    title={formatTransferFor(item.transferFor)}
                  >
                    • For: {formatTransferFor(item.transferFor)}
                  </span>
                )}
              </div>
            ))}
          </div>
        );
      },
    },
    
{
  name: "Transport",
  grow: 1.1,
  minWidth: "160px",
  cell: (record) => (
    <div className="py-2">
      {/* Transport Type */}
      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
        {record.transportType || "-"}
      </p>

      {/* Vehicle Number */}
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Vehicle No: {record.vehicleNo || "-"}
      </p>

      {/* Driver Name */}
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Driver: {record.driverName || "-"}
      </p>

      {/* Outside Labour Group */}
      {isOutsideLabourGroup(record.labourGroupId) ? (
        <>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Loader: {getLoaderName(record.loadBy) || "-"}
          </p>

          <p className="mt-1 inline-flex items-center rounded-md border border-amber-400/50 bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-400">
            Labour: ৳{formatQty(record.labourBill)}
          </p>
        </>
      ) : record.labourGroupId ? (
        <p className="mt-1 inline-flex items-center rounded-md border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {getLabourGroupLabel(
            record.labourGroupId,
            record.labourGroupName
          )}
        </p>
      ) : null}

      {/* Account Head */}
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        {record.accountHeadName || "-"}
      </p>
    </div>
  ),
},

    
    {
      name: "Created / Updated / Approved By",
      grow: 1.4,
      minWidth: "240px",
      cell: (record) => {
        const trail = getAuditTrail(record);
        return (
          <ul className="py-2 space-y-1">
            {trail.length === 0 && (
              <li className="text-xs text-slate-500 dark:text-slate-400">-</li>
            )}
            {trail.map((row) => (
              <li key={row.label} className="flex items-baseline gap-2 text-sm">
                <span className="w-24 shrink-0 text-xs text-slate-500 dark:text-slate-400">
                  {row.label}
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {row.name}
                </span>
              </li>
            ))}
          </ul>
        );
      },
    },
    {
      name: "Actions",
      minWidth: "150px",
      ignoreRowClick: true,
      cell: (record) => {
        const busy = workflowLoadingId === record.id;

        return (
          <div className="flex flex-wrap items-center gap-2 py-2">
            <button
              type="button"
              onClick={() =>
                prefetchNavigate(`/stock-transfer-details/${record.id}`, {
                  source: "action-button",
                })
              }
              className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
              title="View"
            >
              <Icon icon="heroicons:eye" width={16} />
            </button>
            {(record.canEdit || record.status === "approved") && canUpdate && (
              <button
                type="button"
                onClick={() => navigate(`/stock-transfer-update/${record.id}`)}
                className="rounded-md bg-orange-100 p-2 font-semibold text-orange-600 shadow-sm transition-all hover:bg-orange-600 hover:text-white"
                title="Edit"
              >
                <Icon icon="heroicons:pencil-square" className="text-lg" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock transfer access required"
        message="This account does not have stock-transfer read permission, so inter-sector transfer records are hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Stock Transfers"
        subtitle="Track approvals, dispatches, receipts, and print-ready sector-to-sector movement queues"
      >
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
            variant="primary"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="New Transfer"
            variant="info"
            onClick={() => navigate("/stock-transfer-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="stock_transfer_summary_report"
          rows={resolvePrintRows(printView, filteredRecords)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          visibleColumnLabels={printView.visibleColumnLabels}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length
                ? printView.printRows
                : filteredRecords,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <SummaryCard
              label="Visible transfers"
              value={filteredRecords.length}
              note="Rows currently visible after backend search and server filters."
              tone="slate"
            />
            <SummaryCard
              label="Draft queue"
              value={draftCount}
              note="Transfers still being prepared before submission."
              tone="amber"
            />
            <SummaryCard
              label="Approval queue"
              value={approvalCount}
              note="Transfers waiting for authorization to move stock."
              tone="cyan"
            />
            <SummaryCard
              label="Live movement"
              value={liveMovementCount}
              note="Approved, in-transit, and receiving transfers still in motion."
              tone="emerald"
            />
            <SummaryCard
              label="Received qty"
              value={formatQty(receivedQty)}
              note={`Against ${formatQty(requestedQty)} requested units in the current scope.`}
              tone="rose"
            />
          </section>

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Transfer filters
                <InfoTooltip content="Use search, workflow status, and transfer-date range to narrow the server-paged transfer feed." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
              setFromSectorId("");
              setToSectorId("");
              setLabourFilter("");
              hierarchy.reset();
              setPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setPage(1);
            }}
            onSync={() => loadRecords({ showLoading: false })}
            syncing={loading || tableSyncing}
            syncDisabled={loading || tableSyncing}
            syncLabel="Sync stock transfers"
          >
            <FilterField label="Search records">
              <input
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Code, sector, requester, or company"
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </FilterField>
            <FilterField
              label={
                <div className="flex items-center gap-1">
                  <span>Workflow State</span>

                  <InfoTooltip
                    content={
                      <>
                        <div className="mb-2 font-semibold">
                          Workflow State Guide
                        </div>

                        <div className="overflow-y-auto">
                          <ul className="space-y-1 text-xs leading-5">
                            <li>
                              <strong>Draft</strong> – Transfer has been created
                              but not yet submitted for approval.
                            </li>
                            <li>
                              <strong>Pending Approval</strong> – Transfer is
                              awaiting approval before it can proceed.
                            </li>
                            <li>
                              <strong>Approved</strong> – Transfer has been
                              approved and is ready to be dispatched.
                            </li>
                            <li>
                              <strong>In Transit</strong> – Stock is currently
                              being moved from the source location to the
                              destination.
                            </li>
                            <li>
                              <strong>Partially Received</strong> – Only part of
                              the transferred stock has been received at the
                              destination.
                            </li>
                            <li>
                              <strong>Received</strong> – All transferred stock
                              has been received at the destination.
                            </li>
                            <li>
                              <strong>Completed</strong> – The stock transfer
                              process has been fully completed and closed.
                            </li>
                            <li>
                              <strong>Cancelled</strong> – The transfer has been
                              cancelled and will not be processed.
                            </li>
                          </ul>
                        </div>
                      </>
                    }
                  />
                </div>
              }
            >
              <SearchableSelect
                options={statusOptions}
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
                placeholder="All workflow states"
                isClearable={false}
              />
            </FilterField>
            <ScmDateRangeFields
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={(value) => {
                setPage(1);
                setStartDate(value);
              }}
              onEndDateChange={(value) => {
                setPage(1);
                setEndDate(value);
              }}
              startLabel="Transfer date from"
              endLabel="Transfer date to"
              startId="stock-transfer-start-date"
              endId="stock-transfer-end-date"
            />
            <FilterField label="From sector">
              <SearchableSelect
                options={[
                  { value: "", label: fromSectorPlaceholder },
                  ...fromSectorOptions,
                ]}
                value={fromSectorId}
                onChange={(event) => {
                  setPage(1);
                  setFromSectorId(event.target.value);
                }}
                placeholder={fromSectorPlaceholder}
              />
            </FilterField>
            <FilterField label="To sector">
              <SearchableSelect
                options={[
                  { value: "", label: toSectorPlaceholder },
                  ...toSectorOptions,
                ]}
                value={toSectorId}
                onChange={(event) => {
                  setPage(1);
                  setToSectorId(event.target.value);
                }}
                placeholder={toSectorPlaceholder}
              />
            </FilterField>
            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => setPage(1)}
            />
            <FilterField label="Labour">
              <SearchableSelect
                options={[{ value: "", label: "All labour" }, ...labourOptions]}
                value={labourFilter}
                onChange={(event) => {
                  setPage(1);
                  setLabourFilter(event.target.value);
                }}
                placeholder="All labour"
                />
            </FilterField>
                </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={serviceRef.current}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              actionLabels={{ approve_and_dispatch: "Approve & Dispatch" }}
              steps={steps}
              rules={transitionRules}
              actionToStatus={ACTION_TO_STATUS}
              workflowKind="stock-transfer"
              onSuccess={handleReload}
              title="Update Status"
            />
          )}
          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading stock transfers...
            </div>
          )}

          {!loading && error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && (
            <ScmDataTable
              title="Transfer queue"
              description="Each row reflects the live transfer lifecycle so approval, dispatch, receipt, and completion decisions stay visible in one place."
              columns={columns}
              data={filteredRecords}
              onRowClicked={(record) => {
                window.open(
                  `/stock-transfer-details/${record.id}`,
                  "_blank",
                  "noopener,noreferrer",
                );
              }}
              onSync={() => loadRecords({ showLoading: false })}
              syncing={loading || tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync transfer queue"
              paginationServer
              paginationDefaultPage={page}
              paginationTotalRows={totalRows}
              paginationPerPage={perPage}
              onChangePage={(nextPage) => setPage(nextPage)}
              onChangeRowsPerPage={(nextPerPage, nextPage) => {
                setPerPage(nextPerPage);
                setPage(nextPage);
              }}
              expandableRows
              expandableRowsComponent={StockTransferExpandedRow}
              onRowExpandToggled={(expanded, row) => {
                if (expanded) {
                  loadStockTransferDetails(row.id);
                }
              }}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_transfer_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}