import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { toast } from "react-toastify";
import { Icon } from "@iconify/react";
import {
  SCM_DEFAULT_PAGE_SIZE,
  SCM_PAGE_SIZE_OPTIONS,
  ScmAccessScopeNotice,
  ScmDataTable,
  ScmDateRangeFields,
  ScmFilterBar,
  ScmPageHeader,
  ScmProductHierarchyFields,
  ScmStatusBadge,
} from "@/components/scm";
import ScmFilterField from "@/components/scm/ScmFilterField";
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
import SalesService from "@/services/SalesService";
import StockReceiveService from "@/services/StockReceiveService";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import Tooltip from "@/components/ui/Tooltip";
import SectorService from "@/services/SectorService";
import {
  allSectorsPlaceholderLabel,
  filterSectorOptionsByAccess,
  toSectorSelectOptions,
} from "@/utils/scmSectorAccess";

const OUTSIDE_LABOUR_UNLOAD_ID = 1;

// unloadBy is an unsignedBigInteger on the backend holding the Unload By
// group id (1: Outside Labour, 2: Employee, 3: Inside Labour), so this
// comparison � and the group label lookup below � are both numeric.
function isOutsideLabourUnload(unloadBy) {
  return Number(unloadBy) === OUTSIDE_LABOUR_UNLOAD_ID;
}

const UNLOAD_BY_GROUP_NAMES = {
  1: "Outside Labour",
  2: "Employee",
  3: "Inside Labour",
};

function getUnloadByGroupName(unloadBy) {
  if (!unloadBy) {
    return "-";
  }

  return UNLOAD_BY_GROUP_NAMES[Number(unloadBy)] || "-";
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
    rose: "border-rose-200 bg-rose-50/70 dark:border-rose-500/20 dark:bg-rose-500/10",
  };

  return (
    <div
      className={`rounded-3xl border px-4 py-4 shadow-sm ${toneClasses[tone] || toneClasses.slate}`}
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{note}</p>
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

export default function StockReceiveIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [workflowLoadingId, setWorkflowLoadingId] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sectorFilter, setSectorFilter] = useState("");
  const [fromSectorId, setFromSectorId] = useState("");
  const [toSectorId, setToSectorId] = useState("");
  const [labourFilter, setLabourFilter] = useState("");
  const [transferSectorOptions, setTransferSectorOptions] = useState([]);
  const [receiveSectorOptions, setReceiveSectorOptions] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const serviceRef = useRef(null);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});
  const [labourInfo, setLabourInfo] = useState([]);

  if (!serviceRef.current) {
    serviceRef.current = new StockReceiveService();
  }

  const sectorServiceRef = useRef(null);
  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  useEffect(() => {
    let active = true;

    Promise.all([
      sectorServiceRef.current.getSelector(),
      sectorServiceRef.current.getSectorFilterList(),
    ])
      .then(([allResult, permittedResult]) => {
        if (!active) {
          return;
        }

        setTransferSectorOptions(toSectorSelectOptions(allResult));
        setReceiveSectorOptions(
          filterSectorOptionsByAccess(
            toSectorSelectOptions(permittedResult),
            user,
          ),
        );
      })
      .catch((err) => {
        console.error("Failed to load sector options:", err);
        if (active) {
          setTransferSectorOptions([]);
          setReceiveSectorOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [user]);

  const transferSectorPlaceholder = "All sectors";
  const receiveSectorPlaceholder = allSectorsPlaceholderLabel(user);

  // get labour name
  const labourOptions = useMemo(
    () =>
      labourInfo
        .map((item) => {
          const value = item.id ?? item.value ?? item.labourId;
          const label =
            item.labourName ||
            item.name ||
            item.label ||
            item.employeeName ||
            item.fullName ||
            `Labour ${value}`;
          return { value: String(value), label };
        })
        .filter((option) => option.value && option.value !== "undefined"),
    [labourInfo],
  );

  // const salesService = new SalesService();

  const salesServiceRef = useRef(null);
  if (!salesServiceRef.current) {
    salesServiceRef.current = new SalesService();
  }

  useEffect(() => {
    let active = true;

    const loadLabourInfo = async () => {
      try {
        const response = await salesServiceRef.current.getLabourInfoList();
        if (active) {
          // Handle wrapped object { data: [...] } or direct array [...]
          const list = Array.isArray(response)
            ? response
            : Array.isArray(response?.data)
              ? response.data
              : [];
          setLabourInfo(list);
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

  const getLoaderName = (unloadBy) => {
    if (unloadBy === null || unloadBy === undefined || unloadBy === "") {
      return "N/A";
    }

    const unloaderId =
      typeof unloadBy === "object"
        ? (unloadBy?.id ?? unloadBy?.value ?? unloadBy?.labourId)
        : unloadBy;

    console.log("LOOKING FOR UNLOADER ID:", unloaderId);
    console.log("AVAILABLE LABOUR LIST:", labourInfo);

    const labour = labourInfo.find((item) => {
      return (
        String(item.id) === String(unloaderId) ||
        String(item.value) === String(unloaderId) ||
        String(item.labourId) === String(unloaderId)
      );
    });

    console.log("MATCHED LABOUR:", labour);

    if (!labour) {
      return `Unknown Labour (${unloaderId})`;
    }

    return (
      labour.labourName ||
      labour.name ||
      labour.label ||
      labour.employeeName ||
      labour.fullName ||
      `Labour ${unloaderId}`
    );
  };

  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.stockReceive.read],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.stockReceive.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.stockReceive.update],
    user?.permissions || [],
  );
  const canApprove = authorizationService.canRender(
    [permissions.stockReceive.approve],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.stockReceive.print],
    user?.permissions || [],
  );
  // Gates visibility of Unit Cost / Total Cost in the expanded item table �
  // NOTE: uses permissions.stockReceive.priceRead; rename this to match
  // whatever key actually exists in your permissions constants file.
  const canReadPrice = authorizationService.canRender(
    [permissions.stockReceive.price],
    user?.permissions || [],
  );

  const printView = useScmSummaryPrint("stock_receive_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      fromSectorId: fromSectorId || undefined,
      toSectorId: toSectorId || undefined,
      labourId: labourFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      sortBy: "createdAt",
      sortOrder: "desc",
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => serviceRef.current.getAll(params),
  });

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

  const statusOptions = useMemo(
    () => [
      { value: "", label: "All workflow states" },
      { value: "draft", label: "Draft" },
      { value: "pending", label: "Pending Verification" },
      { value: "received", label: "Received" },
      { value: "completed", label: "Completed" },
      { value: "cancelled", label: "Cancelled" },
    ],
    [],
  );

  const ACTION_MAP = {
    submit: "submit",
    approve: "approve",
    cancel: "cancel",
  };

  const ACTION_TO_STATUS = {
    submit: "pending",
    approve: "received",
    cancel: "cancelled",
  };

  const STATUS_OPTIONS = [
    { value: "draft", label: "Draft" },
    { value: "pending", label: "Pending Verification" },
    { value: "received", label: "Received" },
    { value: "cancelled", label: "Cancelled" },
  ];

  const TRANSITION_RULES = {
    draft: ["submit", "cancel"],
    pending: ["approve", "cancel"],
    received: [],
    cancelled: [],
  };

  const steps = [
    { key: "draft", label: "Draft" },
    { key: "pending", label: "Pending" },
    { key: "received", label: "Received" },
    { key: "cancelled", label: "Cancelled" },
  ];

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
        // Fetch everything in one request by asking for a very high page
        // size � the backend still requires *some* limit, and omitting it
        // could fall back to a small default (e.g. Laravel's paginate()
        // default of 15). Pagination is handled client-side below instead.
        limit: 100000,
        status: statusFilter || undefined,
        // sectorId: sectorFilter || undefined,
        fromSectorId: fromSectorId || undefined,
        toSectorId: toSectorId || undefined,
        labourId: labourFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        sortBy: "createdAt",
        sortOrder: "desc",
        ...hierarchy.queryParams,
      });

      const rows = response.items || response.data?.data || [];

      const normalized = rows.map((row) => {
        const transferredQtyTotal = Number(row.totals?.transferredQty ?? 0);
        const receivedQtyTotal = Number(row.totals?.receivedQty ?? 0);
        // signed: negative = received less, positive = received more
        const deviationQtyTotal = receivedQtyTotal - transferredQtyTotal;

        // A receive can be short on one line and extra on another, which a
        // single net number hides (-1 + 2 = +1). Track both separately.
        const lineDeviations = (Array.isArray(row.items) ? row.items : []).map(
          (item) => Number(item.quantities?.deviation ?? 0),
        );
        const deviationShortTotal = lineDeviations
          .filter((d) => d < 0)
          .reduce((sum, d) => sum + d, 0);
        const deviationExtraTotal = lineDeviations
          .filter((d) => d > 0)
          .reduce((sum, d) => sum + d, 0);

        return {
          ...row,
          transferredQtyTotal,
          receivedQtyTotal,
          deviationQtyTotal,
          deviationShortTotal,
          deviationExtraTotal,
        };
      });

      // Show the most recently created receive first (top row), regardless
      // of the order the API returns rows in. Falls back to id when
      // createdAt / created_at isn't present on a row.
      const sortedByNewest = [...normalized].sort((a, b) => {
        const aTime = new Date(
          a.createdAt || a.created_at || a.audit?.createdAt || 0,
        ).getTime();
        const bTime = new Date(
          b.createdAt || b.created_at || b.audit?.createdAt || 0,
        ).getTime();

        if (aTime !== bTime) {
          return bTime - aTime;
        }

        return Number(b.id || 0) - Number(a.id || 0);
      });

      setRecords(sortedByNewest);

      setTotalRows(
        resolveServerPaginationTotal({ meta: response.meta, summary: response.summary, items: response.items ?? response.data ?? [] }),
      );
    } catch (requestError) {
      setError(
        serviceRef.current.getErrorMessage(
          requestError,
          "Failed to load stock receives",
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
    search,
    startDate,
    fromSectorId,
    toSectorId,
    labourFilter,
    statusFilter,
    hierarchy.appliedKey,
  ]);

  const filteredRecords = useMemo(() => {
    return records;
  }, [records]);

  const draftCount = filteredRecords.filter(
    (record) => record.status === "draft",
  ).length;
  const pendingCount = filteredRecords.filter(
    (record) => record.status === "pending",
  ).length;
  const liveMovementCount = filteredRecords.filter((record) =>
    ["received"].includes(record.status),
  ).length;
  const completedCount = filteredRecords.filter(
    (record) => record.status === "completed",
  ).length;
  const receivedQty = filteredRecords.reduce(
    (sum, record) =>
      sum + Number(record.totals?.receivedQty || record.receivedQtyTotal || 0),
    0,
  );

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

  async function runWorkflowAction(action, successMessage) {
    try {
      await action();
      toast.success(successMessage);
      await loadRecords({ showLoading: false });
    } catch (requestError) {
      toast.error(
        serviceRef.current.getErrorMessage(
          requestError,
          "Stock receive workflow update failed",
        ),
      );
    }
  }

  async function handleWorkflowClick(record, actionName) {
    setWorkflowLoadingId(record.id);

    try {
      await runWorkflowAction(
        () => {
          if (actionName === "submit")
            return serviceRef.current.submit(record.id);
          if (actionName === "approve")
            return serviceRef.current.approve(record.id);
          if (actionName === "receive")
            return serviceRef.current.receive(record.id);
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
  const loadStockReceiveDetails = async (id) => {
    if (expandedData[id]) return;

    setLoadingExpand((prev) => ({
      ...prev,
      [id]: true,
    }));

    try {
      const res = await serviceRef.current.getOne(id);

      setExpandedData((prev) => ({
        ...prev,
        [id]: res, // important
      }));
    } catch (err) {
      console.error("Failed to load Stock Receive details", err);
    } finally {
      setLoadingExpand((prev) => ({
        ...prev,
        [id]: false,
      }));
    }
  };

  const StockReceiveExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];

    // normalized data from service
    const rawItems = full?.items || [];
    // const rawItems = full?.data?.items || [];

    // Merge multiple batch lines for the same product into one summed
    // row (Sent/Rec/Dev qty and Total Cost add up; Unit Cost is the
    // weighted average across the merged batches).
    const items = useMemo(() => {
      const grouped = [];
      const indexByKey = new Map();

      rawItems.forEach((item) => {
        const key =
          item.productId ??
          item.product?.id ??
          item.product_id ??
          `${item.productName}__${item.productCode}`;

        const transferred = Number(item.quantities?.transferred ?? 0);
        const received = Number(item.quantities?.received ?? 0);
        const deviation = Number(item.quantities?.deviation ?? 0);
        const totalCost = Number(item.valuation?.totalCost ?? 0);

        if (indexByKey.has(key)) {
          const existing = grouped[indexByKey.get(key)];
          existing.quantities.transferred += transferred;
          existing.quantities.received += received;
          existing.quantities.deviation += deviation;
          existing.valuation.totalCost += totalCost;
          existing._statuses.add(item.status);
          // Recompute unit cost as the weighted average over received qty.
          existing.valuation.unitCost = existing.quantities.received
            ? existing.valuation.totalCost / existing.quantities.received
            : Number(item.valuation?.unitCost ?? 0);
        } else {
          indexByKey.set(key, grouped.length);
          grouped.push({
            id: key,
            productName: item.productName,
            productCode: item.productCode,
            status: item.status,
            _statuses: new Set([item.status]),
            quantities: { transferred, received, deviation },
            valuation: {
              totalCost,
              unitCost: Number(item.valuation?.unitCost ?? 0),
            },
          });
        }
      });

      // Keep the first batch's status for the badge (ScmStatusBadge only
      // knows the real workflow statuses), but flag when merged batches
      // didn't all share the same one so it can be called out in the UI.
      grouped.forEach((g) => {
        g.hasMixedStatus = g._statuses.size > 1;
      });

      return grouped;
    }, [rawItems]);

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        {/* HEADER */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Stock Receive Items
            </div>

            <div className="text-xs text-slate-500">
              {full?.invoice?.no || data?.invoice?.no || "Loading..."} �{" "}
              {items?.[0]?.productName || "Product"}
            </div>
          </div>

          <div className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
            {items.length} Items
          </div>
        </div>

        {/* TABLE */}
        <div className="w-full overflow-x-auto">
          <div className="min-w-[900px] md:min-w-[1100px] lg:min-w-full">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <Th className="max-w-none text-left">Status</Th>
                  <Th className="max-w-none text-left">Product</Th>
                  <Th>Sent Qty</Th>
                  <Th className="text-right">Rec Qty</Th>
                  <Th className="text-right">Dev Qty</Th>
                  {canReadPrice && <Th>Unit Cost</Th>}
                  {canReadPrice && <Th className="text-right">Total Cost</Th>}
                </tr>
              </thead>

              <tbody>
                {loading && (
                  <tr>
                    <Td colSpan={canReadPrice ? 7 : 5} className="py-4 text-center text-slate-400">
                      Loading Stock Receive items...
                    </Td>
                  </tr>
                )}

                {!loading && items.length === 0 && (
                  <tr>
                    <Td colSpan={canReadPrice ? 7 : 5} className="py-4 text-center text-slate-400">
                      No Stock Receive items found
                    </Td>
                  </tr>
                )}

                {!loading &&
                  items.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                    >
                      <Td className="font-medium">
                        <ScmStatusBadge status={item.status} />
                        {item.hasMixedStatus && (
                          <div className="mt-0.5 text-[10px] font-normal text-amber-600 dark:text-amber-400">
                            Mixed
                          </div>
                        )}
                      </Td>

                      <Td>
                        <div>
                          <div className="font-medium">{item.productName}</div>

                          {item.productCode && (
                            <div className="text-sm text-slate-500">
                              {item.productCode}
                            </div>
                          )}
                        </div>
                      </Td>

                      <Td>{item.quantities?.transferred ?? 0}</Td>

                      <Td className="text-right font-semibold text-emerald-600">
                        {item.quantities?.received ?? 0}
                      </Td>

                      <Td
                        className={`text-right font-semibold ${
                          Number(item.quantities?.deviation ?? 0) !== 0
                            ? "text-rose-600"
                            : "text-slate-500"
                        }`}
                      >
                        {item.quantities?.deviation ?? 0}
                      </Td>

                      {canReadPrice && (
                        <Td className="text-right">
                          ?{Number(item.valuation?.unitCost || 0).toFixed(2)}
                        </Td>
                      )}

                      {canReadPrice && (
                        <Td className="text-right font-semibold">
                          ?{Number(item.valuation?.totalCost || 0).toFixed(2)}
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


  const formatReceiveDate = (value) => {
  if (!value) return "-";

  const datePart = String(value).split(" ")[0];
  const [year, month, day] = datePart.split("-");

  if (!year || !month || !day) return "-";

  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day)
  );

  if (Number.isNaN(date.getTime())) return "-";

  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};


  const isEditable = (record) => ["draft", "pending"].includes(record.status);

  const columns = useMemo(
    () => [
      {
        name: "Status",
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
        name: "Receipt",
        selector: (record) => record.invoiceNo || `DOC-${record.id}`,
        sortable: true,
        grow: 1.15,
        minWidth: "160px",
        style: { flexShrink: 1 },

        cell: (record) => (
          <div className="min-w-0 py-1 text-[10px] leading-4 text-slate-600 dark:text-slate-300">
            <div className="flex flex-wrap items-center gap-2">
              {printView.renderIdentifierButton(
                {
                  ...record,
                  code: record.invoiceNo || `DOC-${record.id}`,
                },
                "text-sm font-black text-emerald-700 hover:text-emerald-900 hover:underline dark:text-emerald-300 dark:hover:text-emerald-100",
              )}

              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                {record.receiveType || "stock receive"}
              </span>
            </div>

            <div className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-slate-100">
              {record.destinationStore?.name ||
                record.receiveSector?.name ||
                "No destination"}
            </div>

            {/* RECEIVE DATE */}
            <div className="truncate text-slate-700 dark:text-slate-200">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                Received:
              </span>{" "}
              {formatReceiveDate(record.createdAt)}
            </div>

            <div className="truncate text-slate-700 dark:text-slate-200">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                Transfer:
              </span>{" "}
              {record.transfer?.transferNo || "�"}
            </div>
          </div>
        ),
      },

      {
        name: "Route",
        grow: 1.25,
        minWidth: "160px",
        style: { flexShrink: 1 },

        cell: (record) => (
          <div className="min-w-0 py-1 text-[10px] leading-4 text-slate-700 dark:text-slate-200">
            <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {record.sourceSector?.name || "No source"}
            </div>

            <div className="mt-1 flex items-center gap-1 truncate text-slate-500 dark:text-slate-400">
              <Icon
                icon="heroicons:arrow-right"
                className="shrink-0 text-[11px]"
              />
              <span className="truncate">
                {record.destinationStore?.name || "-"}
              </span>
            </div>

            <div className="mt-1 truncate">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-600 dark:text-slate-400">
                Transfer:
              </span>{" "}
              {record.transfer?.transferNo || "�"}
            </div>
          </div>
        ),
      },

      {
        name: "Quantities",
        minWidth: "230px",
        grow: 2,
        style: { flexShrink: 1 },

        cell: (record) => {
          const transferredQty = Number(record.transferredQtyTotal || 0);
          const receivedQty = Number(record.receivedQtyTotal || 0);
          const deviationQty = Number(record.deviationQtyTotal || 0);
          const shortQty = Number(record.deviationShortTotal || 0);
          const extraQty = Number(record.deviationExtraTotal || 0);
          const hasBothDeviations = shortQty < 0 && extraQty > 0;
          const progress = Number(record.receiveProgressPercent || 0);

          return (
            <div className="min-w-0 py-1 text-[10px]">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {transferredQty}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Transferred
                  </p>
                </div>

                <div>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {receivedQty}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">Received</p>
                </div>

                <div>
                  <p className="font-semibold text-slate-700 dark:text-slate-300">
                    {hasBothDeviations
                      ? `${shortQty} / +${extraQty}`
                      : `${deviationQty > 0 ? "+" : ""}${deviationQty}`}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Deviation
                  </p>
                </div>
              </div>

              <div className="mt-2">
                <div className="mb-1 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span>Receive Progress</span>
                  <span>{progress}%</span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                  <div
                    className="h-2 rounded-full bg-emerald-500 transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(0, progress))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          );
        },
      },
      {
        name: "Items",
        grow: 2,
        minWidth: "260px",
        style: { flexShrink: 1, alignItems: "flex-start" },

        cell: (record) => {
          const lines = record.details || record.items || [];

          if (!lines.length) {
            return (
              <div className="w-full py-1 text-left text-sm text-slate-400 dark:text-slate-500">
                No items
              </div>
            );
          }

          // Merge multiple batch/line entries for the same product into a
          // single summed row, preserving first-seen order.
          const grouped = [];
          const indexByKey = new Map();

          lines.forEach((line) => {
            const name =
              line.product?.name ||
              line.productName ||
              line.product_name ||
              "Unnamed product";

            const uom =
              line.unit?.name ||
              line.unit?.symbol ||
              line.uomName ||
              line.uom?.name ||
              "";

            const qty = Number(
              line.receiveQty ?? line.quantity ?? line.qty ?? 0,
            );

            const key =
              line.productId ??
              line.product?.id ??
              line.product_id ??
              `${name}__${uom}`;

            if (indexByKey.has(key)) {
              grouped[indexByKey.get(key)].qty += qty;
            } else {
              indexByKey.set(key, grouped.length);
              grouped.push({ key, name, uom, qty });
            }
          });

          return (
            <div className="w-full min-w-0 py-1 text-left text-[12px] leading-4">
              {grouped.map((line) => (
                <div
                  key={line.key}
                  className="text-left text-slate-700 dark:text-slate-200"
                >
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {line.name}
                  </span>{" "}
                  <span className="text-slate-500 dark:text-slate-400">
                    - {formatQty(line.qty)}
                    {line.uom ? ` ${line.uom}` : ""}
                  </span>
                </div>
              ))}
            </div>
          );
        },
      },

      {
        name: "Unload By / Labour Bill",
        grow: 1.3,
        minWidth: "180px",
        style: { flexShrink: 1 },

        cell: (record) => {
          const unloadBy = record?.unloadBy ?? record?.labour?.unloadBy;

          const labourId =
            record?.labourId ?? record?.labour?.labourId ?? record?.labour_id;

          // API/service can provide it in either location
          const labourBill = Number(
            record?.labourBill ?? record?.labour?.labourBill ?? 0,
          );

          return (
            <div className="min-w-0 py-1 text-[10px] leading-4">
              {/* Unload By */}
              <div className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                {getUnloadByGroupName(unloadBy)}
              </div>

              {/* Labour person */}
              {isOutsideLabourUnload(unloadBy) && (
                <div className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                  {getLoaderName(labourId)}
                </div>
              )}

              {/* Labour Bill */}
              {labourBill > 0 && (
                <div className="mt-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  Labour Bill:
                  {labourBill.toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </div>
              )}

              {/* Dates */}
              <div className="mt-1 truncate text-xs font-semibold text-slate-800 dark:text-slate-400">
                Cr: {formatReceiveDate(record.audit?.createdAt)}
              </div>

              <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-400">
                Up: {formatReceiveDate(record.audit?.updatedAt)}
              </div>
            </div>
          );
        },
      },
      // {
      //   name: "Updated",
      //   grow: 0.9,
      //   minWidth: "110px",
      //   style: { flexShrink: 1 },

      //   cell: (record) => (
      //     <div className="py-1 text-[10px] leading-4 text-slate-700 dark:text-slate-200">
      //       {formatReceiveDate(record.updatedAt || record.updated_at)}
      //     </div>
      //   ),
      // },
      {
        name: "Handled By",
        grow: 1,
        minWidth: "140px",
        style: { flexShrink: 1 },

        cell: (record) => (
          <div className="min-w-0 py-1 text-[10px] leading-4">
            <div className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
              {record.createdByName ||
                record.audit?.createdBy ||
                "Unknown receiver"}
            </div>

            <div className="truncate text-slate-500 dark:text-slate-400">
              {record.approvedBy
                ? `Verified by ${record.approvedByName}`
                : "Awaiting verification"}
            </div>
          </div>
        ),
      },

      {
        name: "Actions",
        minWidth: "96px",
        width: "96px",
        ignoreRowClick: true,
        center: true,

        cell: (record) => (
          <div className="flex items-center justify-center gap-0.5">
            <button
              type="button"
              onClick={() =>
                prefetchNavigate(`/stock-receive-details/${record.id}`)
              }
              className="rounded p-1 text-blue-400 transition-colors hover:bg-blue-500/10"
              title="View"
            >
              <Icon icon="heroicons:eye" className="text-base" />
            </button>

            {canUpdate && isEditable(record) && (
              <button
                type="button"
                onClick={() => navigate(`/stock-receive-update/${record.id}`)}
                className="rounded p-1 text-amber-400 transition-colors hover:bg-amber-500/10"
                title="Edit"
              >
                <Icon icon="heroicons:pencil-square" className="text-base" />
              </button>
            )}
          </div>
        ),
      },
    ],
    [
      canUpdate,
      isEditable,
      navigate,
      prefetchNavigate,
      printView.renderIdentifierButton,
      setSelectedForStatus,
      getUnloadByGroupName,
      isOutsideLabourUnload,
      getLoaderName,
    ],
  );
  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Stock receive access required"
        message="This account does not have stock-receive read permission, so receive records are hidden."
      />
    );
  }

  return (
    <div>
      <ScmPageHeader
        title="Stock Receives"
        subtitle="Verify receipts, track deviations, balance transfers, and complete warehouse inward movements"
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
            label="New Receive"
            variant="info"
            onClick={() => navigate("/stock-receive-create")}
          />
        )}
      </ScmPageHeader>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="stock_receive_summary_report"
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
              label="Visible receives"
              value={filteredRecords.length}
              note="Rows currently visible after backend search and server filters."
              tone="slate"
            />
            <SummaryCard
              label="Draft queue"
              value={draftCount}
              note="Receives still being prepared before submission."
              tone="amber"
            />
            <SummaryCard
              label="Pending queue"
              value={pendingCount}
              note="Receives waiting for verification and authorization."
              tone="cyan"
            />
            <SummaryCard
              label="Live receives"
              value={liveMovementCount}
              note="Active receives being processed and verified."
              tone="emerald"
            />
            <SummaryCard
              label="Received qty"
              value={formatQty(receivedQty)}
              note="Total verified quantities across current scope."
              tone="rose"
            />
          </section>

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Receive filters
                <InfoTooltip content="Use search, workflow status, and receive-date range to narrow the server-paged receive feed." />
              </span>
            }
            onReset={() => {
              setSearch("");
              setSectorFilter("");
              setFromSectorId("");
              setToSectorId("");
              setLabourFilter("");
              setStatusFilter("");
              setStartDate("");
              setEndDate("");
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
            syncLabel="Sync stock receives"
          >
            <FilterField label="Search records">
              <input
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Receipt no, sector, transfer no, or receiver"
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </FilterField>
            <FilterField label="Transfer sector">
              <SearchableSelect
                options={[
                  { value: "", label: transferSectorPlaceholder },
                  ...transferSectorOptions,
                ]}
                value={fromSectorId}
                onChange={(event) => {
                  setPage(1);
                  setFromSectorId(event.target.value);
                }}
                placeholder={transferSectorPlaceholder}
              />
            </FilterField>
            <FilterField label="Receive sector">
              <SearchableSelect
                options={[
                  { value: "", label: receiveSectorPlaceholder },
                  ...receiveSectorOptions,
                ]}
                value={toSectorId}
                onChange={(event) => {
                  setPage(1);
                  setToSectorId(event.target.value);
                }}
                placeholder={receiveSectorPlaceholder}
              />
            </FilterField>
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

            <ScmProductHierarchyFields
              hierarchy={hierarchy}
              onChange={() => setPage(1)}
            />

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

                        <div className="max-h-72 overflow-y-auto">
                          <ul className="space-y-1 text-xs leading-5">
                            <li>
                              <strong>Draft</strong> � Record has been created
                              but not yet submitted for verification.
                            </li>

                            <li>
                              <strong>Pending Verification</strong> � Waiting
                              for verification before the receipt can be
                              confirmed.
                            </li>

                            <li>
                              <strong>Received</strong> � Items have been
                              successfully received and verified.
                            </li>

                            <li>
                              <strong>Completed</strong> � The receiving process
                              has been fully completed and closed.
                            </li>

                            <li>
                              <strong>Cancelled</strong> � The transaction has
                              been cancelled and no further processing will
                              occur.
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
              startLabel="Receive date from"
              endLabel="Receive date to"
              startId="stock-receive-start-date"
              endId="stock-receive-end-date"
            />
          </ScmFilterBar>

          {selectedForStatus && (
            <ActionUpdateForm
              selected={selectedForStatus}
              setSelected={setSelectedForStatus}
              service={serviceRef.current}
              actionMap={ACTION_MAP}
              statusOptions={STATUS_OPTIONS}
              steps={steps}
              rules={TRANSITION_RULES}
              actionToStatus={ACTION_TO_STATUS}
              workflowKind="stock-receive"
              onSuccess={handleReload}
              title="Update Status"
            />
          )}

          {loading && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Loading stock receives...
            </div>
          )}

          {!loading && error && (
            <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && !error && (
            <ScmDataTable
              title="Receive queue"
              description="Each row reflects the live receive lifecycle so verification, balancing, and completion decisions stay visible in one place."
              columns={columns}
              data={filteredRecords}
              onRowClicked={(record) => {
                window.open(
                  `/stock-receive-details/${record.id}`,
                  "_blank",
                  "noopener,noreferrer",
                );
              }}
              onSync={() => loadRecords({ showLoading: false })}
              syncing={loading || tableSyncing}
              syncDisabled={loading || tableSyncing}
              syncLabel="Sync receive queue"
              paginationRowsPerPageOptions={SCM_PAGE_SIZE_OPTIONS}
              expandableRows
              expandableRowsComponent={StockReceiveExpandedRow}
              onRowExpandToggled={(expanded, row) => {
                if (expanded) {
                  loadStockReceiveDetails(row.id);
                }
              }}
            />
          )}
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="stock_receive_summary_report"
        sourceRecord={printView.singlePreviewSource}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
        visibleColumnLabels={printView.visibleColumnLabels}
      />
    </div>
  );
}
