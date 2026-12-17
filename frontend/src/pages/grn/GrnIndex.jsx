import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import {
  ScmAccessScopeNotice,
  ScmAttributionCell,
  ScmDateRangeFields,
  ScmPageHeader,
  ScmFilterBar,
  SCM_DEFAULT_PAGE_SIZE,
  ScmDataTable,
  ScmSectorBadge,
  ScmStatusBadge,
  ScmProductHierarchyFields,
} from "@/components/scm";
import {
  resolveAccessibleSectorIdSet,
  sectorIdIsAllowed,
  loadAccessibleSectors,
  allSectorsPlaceholderLabel,
} from "@/utils/scmSectorAccess";
import { resolveServerPaginationTotal } from "@/utils/scmPagination";
import SectorService, { sectorCodeOf, sectorLabel } from "@/services/SectorService";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import { SearchableSelect } from "@/components/ui/FromField";
import AuthorizationService from "@/services/AuthorizationService";
import GrnService from "@/services/GrnService";
import VendorService from "@/services/VendorService";
import useProductHierarchyFilters from "@/hooks/useProductHierarchyFilters";
import { Icon } from "@iconify/react";
import useScmSummaryPrint, {
  resolvePrintLoading,
  resolvePrintRows,
} from "@/hooks/useScmSummaryPrint";
import DocumentPdfViewerPanel from "@/components/printing/DocumentPdfViewerPanel";
import PrintOrientationToggle from "@/components/printing/PrintOrientationToggle";
import DocumentSinglePreviewModal from "@/components/printing/DocumentSinglePreviewModal";
import BarcodeStickerModal from "@/components/printing/BarcodeStickerModal";
import Th from "@/components/ui/table/Th";
import Td from "@/components/ui/table/Td";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import ActionUpdateForm from "@/components/common/ActionUpdateFrom";
import Tooltip from "@/components/ui/Tooltip";
import GrnChunkEditModal from "./GrnChunkEditModal";

const DEDUCTION_SOURCE_LABEL = {
  packaging: "Package",
  moisture: "Moisture",
  fungus: "Fungus",
};

// Labels a deduction entry by checking the `source` field first (authoritative
// when present), then falls back to amount-matching against the detail's own
// moisture/fungus/packagesWeight values for legacy records saved before
// `source` was persisted.
function labelDeductionReason(entry, detail) {
  if (entry?.source && DEDUCTION_SOURCE_LABEL[entry.source]) {
    return DEDUCTION_SOURCE_LABEL[entry.source];
  }
  const amount =
    entry?.deductionType === "percentage"
      ? entry?.deductionQtyPercentage
      : entry?.deductionQtyFlat;
  const amountNum =
    amount !== null && typeof amount !== "undefined" && amount !== ""
      ? Number(amount)
      : null;

  const candidates = [
    { label: "Package", value: detail?.packagesWeight },
    { label: "Fungus", value: detail?.fungus },
    { label: "Moisture", value: detail?.moisture },
  ];

  if (amountNum !== null && Number.isFinite(amountNum)) {
    const match = candidates.find((c) => {
      const cv =
        c.value !== null && typeof c.value !== "undefined" && c.value !== ""
          ? Number(c.value)
          : null;
      return (
        cv !== null && Number.isFinite(cv) && Math.abs(cv - amountNum) < 0.005
      );
    });
    if (match) return match.label;
  }

  if (entry?.deductionType === "percentage") return "Moisture";

  return detail?.parameterName || detail?.name || "Deduction";
}

function summarizePackaging(details = []) {
  let packagesQty = null;
  let packagesWeight = null;

  for (const detail of details || []) {
    if (
      packagesQty === null &&
      detail?.packagesQty !== "" &&
      detail?.packagesQty != null
    ) {
      packagesQty = detail.packagesQty;
    }
    if (
      packagesWeight === null &&
      detail?.packagesWeight !== "" &&
      detail?.packagesWeight != null
    ) {
      packagesWeight = detail.packagesWeight;
    }
  }

  return { packagesQty, packagesWeight };
}

function collectDeductionEntries(details = []) {
  const entries = [];

  (details || []).forEach((detail) => {
    const list = Array.isArray(detail?.deductions) ? detail.deductions : [];
    list.forEach((d) => {
      const flat = d?.deductionQtyFlat;
      const pct = d?.deductionQtyPercentage;
      const hasFlat = flat !== null && typeof flat !== "undefined" && flat !== "";
      const hasPct = pct !== null && typeof pct !== "undefined" && pct !== "";
      if (!hasFlat && !hasPct) return;

      entries.push({
        source: d?.source ?? null,
        label: labelDeductionReason(d, detail),
        type: d?.deductionType || (hasPct ? "percentage" : "flat"),
        flat: hasFlat ? Number(flat) : null,
        pct: hasPct ? Number(pct) : null,
      });
    });
  });

  return entries;
}

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// function getChunkChallanQty(chunk) {
//   const log = chunk?.qcChunkLog;
//   if (!log) return null;
//   const passed = Number(log.passedQtyDelta || 0);
//   const failed = Number(log.failedQtyDelta || 0);
//   return passed + failed;
// }

function getChunkChallanQty(chunk) {
  const log = chunk?.qcChunkLog;

  if (!log) return null;

  return Number(log.challanQty || 0);
}

// Pending = Received - Accepted (never negative).
function getItemPendingQty(item) {
  const pending = Number(item?.receivedQty || 0) - Number(item?.acceptedQty || 0);
  return pending > 0.0001 ? Number(pending.toFixed(4)) : 0;
}

// Aggregated rows are flattened chunk items, so challan qty comes from the
// chunk (GRN) the item belongs to.
function getItemChallanQty(item, chunkByGrnId) {
  const chunk = chunkByGrnId?.[item?.grnId];
  return chunk ? getChunkChallanQty(chunk) : null;
}

// New auto-derived QC results shown in the GRN "Status" column. Legacy results
// (passed / partial / waived) keep showing the GRN item's own status.
const QC_RESULT_STATUS_LABELS = {
  fully_pass: "Fully Pass",
  partial_pass: "Partial Pass",
  pass_with_deduct: "Pass with Deduct",
  pass_with_reject: "Pass with Reject",
};

function qcResultStatusLabel(result) {
  return QC_RESULT_STATUS_LABELS[String(result || "").toLowerCase()] || null;
}

function GrnStatusBadge({ status, ...rest }) {
  const legacy = /^putaway/.test(String(status || ""));
  return (
    <ScmStatusBadge
      status={status}
      label={legacy ? "Legacy Receipt" : undefined}
      {...rest}
    />
  );
}

export default function GrnIndex() {
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [vendorOptions, setVendorOptions] = useState([]);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const hierarchy = useProductHierarchyFilters();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(SCM_DEFAULT_PAGE_SIZE);
  const [totalRows, setTotalRows] = useState(0);
  const [tableSyncing, setTableSyncing] = useState(false);
  const [selectedForStatus, setSelectedForStatus] = useState(null);
  // Tracks which parent GRN a status change affects, so ActionUpdateForm's
  // onSuccess can refresh that row's already-expanded detail/chunk panel
  // even after `selectedForStatus` itself has been cleared.
  const pendingStatusGrnIdRef = useRef(null);

  const [sectorId, setSectorId] = useState("");
  const [sectorOptions, setSectorOptions] = useState([]);
  const sectorServiceRef = useRef(null);

  if (!sectorServiceRef.current) {
    sectorServiceRef.current = new SectorService();
  }

  const allowedSectorIds = useMemo(() => {
    return resolveAccessibleSectorIdSet(user, user?.dataAccess || []);
  }, [user]);

  useEffect(() => {
    let active = true;
    loadAccessibleSectors(sectorServiceRef.current, user, user?.dataAccess || [])
      .then((list) => {
        if (!active) return;
        setSectorOptions(
          (list || []).map((sec) => ({
            value: String(sec.id || sec.value),
            // `Name (SectorCode)` — the code is HRM-assigned and read-only.
            label: sectorLabel(sec, sec.name || sec.label || `Sector #${sec.id}`),
            code: sectorCodeOf(sec),
          }))
        );
      })
      .catch(() => {
        if (active) setSectorOptions([]);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const GRN_STATUS_OPTIONS = [
    { label: "Received GRN", value: "received" },
    { label: "Complete GRN & Post Stock", value: "complete" },
    { label: "Cancel GRN", value: "cancel" },
  ];

  const GRN_ACTION_MAP = {
    received: "received",
    complete: "complete",
    cancel: "cancel",
  };

  const GRN_TRANSITION_RULES = {
    draft: ["complete"],
    received: ["complete", "cancel"],
    pending_qc: ["complete", "cancel"],
    qc_in_progress: ["complete", "cancel"],
    qc_completed: ["complete"],
    completed: [],
    cancelled: [],
  };

  const GRN_WORKFLOW_STEPS = [
    { key: "draft", label: "Draft" },
    { key: "received", label: "Received" },
    { key: "completed", label: "Stock Posted / Completed" },
    { key: "cancelled", label: "Cancelled" },
  ];

  if (!serviceRef.current) {
    serviceRef.current = new GrnService();
  }

  const vendorServiceRef = useRef(null);
  if (!vendorServiceRef.current) {
    vendorServiceRef.current = new VendorService();
  }

  const grnService = serviceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender(
    [permissions.grn.read],
    user?.permissions || [],
  );

  const canReadPrice = authorizationService.canRender(
    [permissions.grn.price],
    user?.permissions || [],
  );
  const canCreate = authorizationService.canRender(
    [permissions.grn.create],
    user?.permissions || [],
  );
  const canUpdate = authorizationService.canRender(
    [permissions.grn.update],
    user?.permissions || [],
  );
  const canPrint = authorizationService.canRender(
    [permissions.grn.print],
    user?.permissions || [],
  );
  const printView = useScmSummaryPrint("grn_summary_report", {
    canPrint,
    buildListParams: () => ({
      status: statusFilter || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      search: search || undefined,
      vendorId: vendorId || undefined,
      sectorId: sectorId || undefined,
      ...hierarchy.queryParams,
    }),
    fetchListPage: (params) => grnService.getAll(params),
    applyClientFilter: (rows) =>
      allowedSectorIds === null
        ? rows
        : rows.filter((r) => sectorIdIsAllowed(r.sectorId, allowedSectorIds)),
  });

  async function loadRecords({ showLoading = true } = {}) {
    if (!canRead) {
      setRecords([]);
      setLoading(false);
      setError("");
      return;
    }

    if (showLoading) {
      setLoading(true);
    } else {
      setTableSyncing(true);
    }
    setError("");

    try {
      const response = await grnService.getAll({
        limit: perPage,
        page,
        status: statusFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        search: search || undefined,
        vendorId: vendorId || undefined,
        sectorId: sectorId || undefined,
        ...hierarchy.queryParams,
      });
      setRecords(response.items || []);
      setTotalRows(
        resolveServerPaginationTotal({
          meta: response.meta,
          summary: response.summary,
          items: response.items ?? response.data ?? [],
        }),
      );
    } catch (err) {
      setError(grnService.getErrorMessage(err, "Failed to load GRNs"));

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
    grnService,
    statusFilter,
    startDate,
    endDate,
    search,
    vendorId,
    sectorId,
    page,
    perPage,
    hierarchy.appliedKey,
  ]);

  useEffect(() => {
    let active = true;

    vendorServiceRef.current
      .getSelector()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res) ? res : res?.data || [];
        setVendorOptions(
          list.map((vendor) => ({
            value: String(vendor.id),
            label:
              vendor.display_name ||
              vendor.displayName ||
              vendor.legal_name ||
              vendor.name ||
              `Vendor ${vendor.id}`,
          })),
        );
      })
      .catch(() => {
        if (active) setVendorOptions([]);
      });

    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (allowedSectorIds === null) return records;
    return records.filter((r) =>
      sectorIdIsAllowed(r.sectorId, allowedSectorIds),
    );
  }, [records, allowedSectorIds]);

  const statusOptions = useMemo(
    () => [
      { value: "draft", label: "Draft" },
      { value: "received", label: "Received (Legacy)" },
      { value: "pending_qc", label: "Pending QC" },
      { value: "qc_in_progress", label: "QC In Progress" },
      { value: "qc_completed", label: "QC Completed" },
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

  const activeFilterCount = [
    search,
    statusFilter,
    vendorId,
    sectorId,
    startDate,
    endDate,
    hierarchy.queryParams.categoryId,
    hierarchy.queryParams.subCategoryId,
    hierarchy.queryParams.childCategoryId,
    hierarchy.queryParams.productId,
  ].filter(Boolean).length;

  const visibleReceivedQty = useMemo(
    () =>
      filtered.reduce(
        (total, record) =>
          total +
          Number(
            record.totalReceivedQty ||
              (record.items || []).reduce(
                (itemTotal, item) => itemTotal + Number(item.receivedQty || 0),
                0,
              ),
          ),
        0,
      ),
    [filtered],
  );

  const pendingQcCount = useMemo(
    () =>
      filtered.filter((record) =>
        ["pending_qc", "qc_in_progress"].includes(record.status),
      ).length,
    [filtered],
  );

  const completedCount = useMemo(
    () => filtered.filter((record) => record.status === "completed").length,
    [filtered],
  );

  const [expandedData, setExpandedData] = useState({});
  const [loadingExpand, setLoadingExpand] = useState({});
  const [previewFetchLoading, setPreviewFetchLoading] = useState({});
  const [expandedChunks, setExpandedChunks] = useState({});
  const [loadingChunks, setLoadingChunks] = useState({});
  const [chunkEditOpen, setChunkEditOpen] = useState(false);
  const [chunkEditContext, setChunkEditContext] = useState(null);

  const openChunkEdit = (parentGrnId, chunk) => {
    setChunkEditContext({ parentGrnId, chunk });
    setChunkEditOpen(true);
  };

  const [barcodeModalOpen, setBarcodeModalOpen] = useState(false);
  const [barcodeModalValue, setBarcodeModalValue] = useState("");
  const [barcodeModalLabel, setBarcodeModalLabel] = useState("");
  const [barcodeModalTitle, setBarcodeModalTitle] = useState("");

  const openBarcodeModal = (value, label, type) => {
    setBarcodeModalValue(value);
    setBarcodeModalLabel(label);
    setBarcodeModalTitle(
      type === "batch" ? "Batch Barcode Stickers" : "Serial Barcode Stickers",
    );
    setBarcodeModalOpen(true);
  };

  const closeBarcodeModal = () => {
    setBarcodeModalOpen(false);
  };

  const loadGrnDetails = async (id) => {
    if (expandedData[id]) return;
    await refreshGrnDetails(id);
  };

  const refreshGrnDetails = async (id) => {
    setLoadingExpand((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await grnService.getOne(id);
      setExpandedData((prev) => ({ ...prev, [id]: res }));
    } catch (err) {
      console.error("Failed to load GRN details", err);
    } finally {
      setLoadingExpand((prev) => ({ ...prev, [id]: false }));
    }
  };

  const loadGrnChunks = async (parentGrnId) => {
    if (expandedChunks[parentGrnId] || loadingChunks[parentGrnId]) return;

    setLoadingChunks((prev) => ({ ...prev, [parentGrnId]: true }));
    try {
      const res = await grnService.listChunks(parentGrnId, { per_page: 200 });
      setExpandedChunks((prev) => ({
        ...prev,
        [parentGrnId]: Array.isArray(res?.items) ? res.items : [],
      }));
    } catch (err) {
      console.error("Failed to load GRN chunks", err);
    } finally {
      setLoadingChunks((prev) => ({ ...prev, [parentGrnId]: false }));
    }
  };

  const refreshGrnChunks = async (parentGrnId) => {
    if (!parentGrnId) return;

    setLoadingChunks((prev) => ({ ...prev, [parentGrnId]: true }));
    try {
      const res = await grnService.listChunks(parentGrnId, { per_page: 200 });
      setExpandedChunks((prev) => ({
        ...prev,
        [parentGrnId]: Array.isArray(res?.items) ? res.items : [],
      }));
    } catch (err) {
      console.error("Failed to refresh GRN chunks", err);
    } finally {
      setLoadingChunks((prev) => ({ ...prev, [parentGrnId]: false }));
    }
  };

  const GrnExpandedRow = ({ data }) => {
    const full = expandedData[data.id];
    const loading = loadingExpand[data.id];
    const detailsUrl = `/grn-details/${data.id}`;

    const record = full?.data || full || data || {};
    const items =
      Array.isArray(record?.items) && record.items.length > 0
        ? record.items
        : Array.isArray(record?.chunks)
          ? record.chunks.flatMap((chunk) => chunk.items || [])
          : [];

    const eagerChunks = Array.isArray(record?.chunks) ? record.chunks : [];
    const lazyChunks = expandedChunks[data.id] || [];
    const chunks = eagerChunks.length > 0 ? eagerChunks : lazyChunks;
    const chunksLoading = loadingChunks[data.id];
    const chunkByGrnId = Object.fromEntries(chunks.map((c) => [c.id, c]));

    return (
      <div className="border-b border-t border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-700">
          <div>
            <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              GRN Items (Aggregated)
            </div>
            <div className="text-xs text-slate-500">
              {record?.grnNo || data?.grnNo || "Loading..."} • {items.length}{" "}
              item{items.length === 1 ? "" : "s"} • {chunks.length} chunk
              {chunks.length === 1 ? "" : "s"}
            </div>
          </div>
          <div className="flex items-center gap-3">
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

        <div className="overflow-x-auto p-4">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <Th>S/N</Th>
                <Th className="max-w-none text-left">Status</Th>
                <Th className="max-w-none text-left">Product</Th>
                <Th>Ordered Qty</Th>
                <Th className="text-right">Challan Qty</Th>
                <Th>Received Qty</Th>
                <Th>Accepted Qty</Th>
                <Th className="text-right">Rejected Qty</Th>
                <Th className="text-right">Pending Qty</Th>
                {canReadPrice && (
                  <>
                    <Th className="text-right">Unit Price</Th>
                    <Th className="text-right">Total Amount</Th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <Td
                    colSpan={canReadPrice ? 11 : 9}
                    className="py-4 text-center text-slate-400"
                  >
                    Loading GRN items...
                  </Td>
                </tr>
              )}
              {!loading && items.length === 0 && (
                <tr>
                  <Td
                    colSpan={canReadPrice ? 11 : 9}
                    className="py-4 text-center text-slate-400"
                  >
                    No aggregated GRN items found — drill into chunks below.
                  </Td>
                </tr>
              )}
              {!loading &&
                items.map((item, index) => (
                  <tr
                    key={
                      item.id ||
                      item.grnItemId ||
                      item.poItemId ||
                      item.productId ||
                      `${item.product?.productName || "grn-item"}-${index}`
                    }
                    className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                  >
                    <Td className="font-semibold">{index + 1}</Td>
                    <Td className="font-medium">
                      <ScmStatusBadge
                        status={item.status}
                        label={qcResultStatusLabel(
                          chunkByGrnId[item.grnId]?.qcResult ??
                            chunkByGrnId[item.grnId]?.qcChunkLog?.inspection?.result,
                        ) || undefined}
                      />
                    </Td>
                    <Td className="font-medium">
                      {item.productName || item.product?.productName}
                    </Td>
                    <Td>{item.orderedQty}</Td>
                    <Td className="text-right">
                      {getItemChallanQty(item, chunkByGrnId)?.toLocaleString() ??
                        "0"}
                    </Td>
                    <Td>{item.receivedQty || "0"}</Td>
                    <Td>{item.acceptedQty ?? "0"}</Td>
                    <Td className="text-right">{item.rejectedQty || "0"}</Td>
                    <Td className="text-right">{getItemPendingQty(item) || "0"}</Td>

                    {canReadPrice && (
                      <>
                        <Td className="text-right">{item.unitPrice || "-"}</Td>
                        <Td className="text-right font-semibold">
                          {item.totalAmount || "-"}
                        </Td>
                      </>
                    )}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-200 px-4 py-3 dark:border-slate-700">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Chunks
              </div>
              <div className="text-xs text-slate-500">
                Per-QC-chunk child GRNs auto-created from{" "}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px] dark:bg-slate-800">
                  qc_chunk_logs
                </code>
                .
              </div>
            </div>
            {chunks.length === 0 && !chunksLoading ? (
              <button
                type="button"
                onClick={() => loadGrnChunks(data.id)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              >
                Load chunks
              </button>
            ) : null}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <Th>S/N</Th>
                  <Th>Chunk #</Th>
                  <Th>GRN No</Th>
                  <Th>Challan</Th>
                  <Th>Batch No</Th>
                  <Th>Serial No</Th>
                  <Th>Barcode</Th>
                  <Th>Recorded At / Expiry</Th>
                  <Th className="text-right">Pkg Qty / Wt</Th>
                  <Th className="max-w-none text-left">Deductions</Th>
                  <Th className="text-right">Received (Challan)</Th>
                  <Th className="text-right">Accepted</Th>
                  <Th className="text-right">Rejected</Th>
                  <Th className="text-right">Unload Bill</Th>
                  <Th>Status</Th>
                  <Th>Actions</Th>
                </tr>
              </thead>
              <tbody>
                {chunksLoading && (
                  <tr>
                    <Td
                      colSpan={16}
                      className="py-3 text-center text-slate-400"
                    >
                      Loading chunks...
                    </Td>
                  </tr>
                )}
                {!chunksLoading && chunks.length === 0 && (
                  <tr>
                    <Td
                      colSpan={16}
                      className="py-3 text-center text-slate-400"
                    >
                      No chunks recorded yet.
                    </Td>
                  </tr>
                )}
                {!chunksLoading &&
                  chunks.map((chunk, idx) => {
                    const chunkBatchNo =
                      chunk.qcChunkLog?.batchNo ||
                      chunk.items?.[0]?.batchNo ||
                      "";
                    const chunkSerialNo =
                      chunk.qcChunkLog?.serialNo ||
                      chunk.items?.[0]?.serialNo ||
                      "";
                    const hasBatch = Boolean(chunkBatchNo);
                    const hasSerial = Boolean(chunkSerialNo);

                    return (
                      <tr
                        key={chunk.id}
                        className="hover:bg-slate-100 dark:hover:bg-slate-800/50"
                      >
                        <Td className="font-semibold">{idx + 1}</Td>
                        <Td className="font-semibold">
                          #{chunk.chunkSequence ?? "—"}
                        </Td>
                        <Td className="font-mono text-xs">
                          <div>{chunk.grnNo || `GRN-${chunk.id}`}</div>
                          {(() => {
                            const qcNo =
                              chunk.qcChunkLog?.qcInspectionNo ||
                              (/^QC-/i.test(chunk.qcReference || "")
                                ? chunk.qcReference
                                : null);
                            return qcNo ? (
                              <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                                {qcNo}
                              </div>
                            ) : null;
                          })()}
                        </Td>
                        <Td className="font-mono text-xs">
                          {chunk.qcChunkLog?.challanNo ||
                            chunk.qcReference ||
                            "—"}
                        </Td>
                        <Td className="font-mono text-xs">
                          {chunkBatchNo || "—"}
                        </Td>
                        <Td
                          className="max-w-[150px] truncate font-mono text-xs"
                          title={chunkSerialNo}
                        >
                          {chunkSerialNo ? (
                            <span className="inline-flex items-center gap-1">
                              <Icon
                                icon="heroicons:tag"
                                className="h-3 w-3 text-slate-400"
                              />
                              {chunkSerialNo.length > 20
                                ? `${chunkSerialNo.slice(0, 20)}...`
                                : chunkSerialNo}
                            </span>
                          ) : (
                            "—"
                          )}
                        </Td>
                        <Td>
                          {hasBatch || hasSerial ? (
                            <div className="flex items-center gap-1">
                              {hasBatch && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openBarcodeModal(
                                      chunkBatchNo,
                                      `Batch No: ${chunkBatchNo}`,
                                      "batch",
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-2 py-1 text-[11px] font-semibold text-violet-700 transition hover:bg-violet-600 hover:text-white dark:bg-violet-500/15 dark:text-violet-400 dark:hover:bg-violet-600 dark:hover:text-white"
                                  title="Generate batch barcode stickers"
                                >
                                  <Icon
                                    icon="heroicons:qr-code"
                                    className="h-3.5 w-3.5"
                                  />
                                  Batch
                                </button>
                              )}
                              {hasSerial && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openBarcodeModal(
                                      chunkSerialNo,
                                      `Serial No: ${chunkSerialNo}`,
                                      "serial",
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-md bg-cyan-100 px-2 py-1 text-[11px] font-semibold text-cyan-700 transition hover:bg-cyan-600 hover:text-white dark:bg-cyan-500/15 dark:text-cyan-400 dark:hover:bg-cyan-600 dark:hover:text-white"
                                  title="Generate serial barcode stickers"
                                >
                                  <Icon
                                    icon="heroicons:qr-code"
                                    className="h-3.5 w-3.5"
                                  />
                                  Serial
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-[11px] italic text-slate-400 dark:text-slate-500">
                              no records are available for barcode
                            </span>
                          )}
                        </Td>
                        <Td className="whitespace-nowrap text-xs">
                          <div>
                            {formatDateTime(
                              chunk.qcChunkLog?.recordedAt || chunk.grnDate,
                            )}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                            Exp:{" "}
                            {chunk.qcChunkLog?.expiryDate ||
                              chunk.items?.[0]?.expiryDate ||
                              "—"}
                          </div>
                        </Td>
                        {(() => {
                          const qcDetails =
                            chunk.qcChunkLog?.parameterResults || [];
                          const { packagesQty, packagesWeight } =
                            summarizePackaging(qcDetails);
                          const deductionEntries =
                            collectDeductionEntries(qcDetails);
                          const unitName = chunk.items?.[0]?.uomName || "kg";
                          const hasPkgQty =
                            packagesQty !== null && packagesQty !== "";
                          const hasPkgWt =
                            packagesWeight !== null && packagesWeight !== "";

                          return (
                            <>
                              <Td className="whitespace-nowrap text-right text-xs">
                                {hasPkgQty || hasPkgWt
                                  ? [
                                      hasPkgQty ? `${packagesQty} pcs` : "—",
                                      hasPkgWt
                                        ? `${packagesWeight} ${unitName}`
                                        : "—",
                                    ].join(" / ")
                                  : "—"}
                              </Td>
                              <Td className="max-w-none text-left">
                                {deductionEntries.length === 0 ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  <div className="space-y-0.5 text-xs">
                                    {deductionEntries.map((d, i) => (
                                      <div
                                        key={i}
                                        className="whitespace-nowrap"
                                      >
                                        <span className="font-semibold text-amber-700 dark:text-amber-300">
                                          {d.label}
                                        </span>
                                        {": "}
                                        <span className="text-slate-700 dark:text-slate-300">
                                          {d.type === "percentage"
                                            ? `${d.pct}%`
                                            : `${d.flat} ${unitName}`}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </Td>
                            </>
                          );
                        })()}
                        <Td className="text-right">
                          <div>
                            {(
                              chunk.items?.reduce(
                                (sum, item) =>
                                  sum + Number(item.receivedQty || 0),
                                0,
                              ) || 0
                            ).toFixed(4)}
                          </div>
                          {getChunkChallanQty(chunk) !== null && (
                            <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400">
                              Challan: {getChunkChallanQty(chunk).toLocaleString()}
                            </div>
                          )}
                        </Td>
                        <Td className="text-right text-emerald-600">
                          {(
                            chunk.items?.reduce(
                              (sum, item) =>
                                sum + Number(item.acceptedQty || 0),
                              0,
                            ) || 0
                          ).toFixed(4)}
                        </Td>
                        <Td className="text-right text-rose-600">
                          {(
                            chunk.items?.reduce(
                              (sum, item) =>
                                sum + Number(item.rejectedQty || 0),
                              0,
                            ) || 0
                          ).toFixed(4)}
                        </Td>
                        <Td className="text-right font-medium">
                          {chunk.unloadBill !== null &&
                          chunk.unloadBill !== undefined
                            ? Number(chunk.unloadBill).toLocaleString(
                                undefined,
                                {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                },
                              )
                            : "—"}
                          {chunk.unloadBy && (
                            <span className="ml-1 text-[10px] text-slate-400 capitalize">
                              ({chunk.unloadBy})
                            </span>
                          )}
                        </Td>
                        <Td>
                          <div
                            onClick={(e) => {
                              if (!canUpdate) return;
                              e.stopPropagation();
                              pendingStatusGrnIdRef.current = data.id;
                              setSelectedForStatus({
                                action: "status",
                                data: chunk,
                              });
                            }}
                            className={canUpdate ? "cursor-pointer" : ""}
                            title={
                              canUpdate
                                ? "Click to complete/cancel this chunk"
                                : undefined
                            }
                          >
                            <ScmStatusBadge status={chunk.status} />
                          </div>
                        </Td>
                        <Td>
                          {canUpdate &&
                          ["draft", "received"].includes(chunk.status) ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openChunkEdit(data.id, chunk);
                              }}
                              className="rounded-md bg-orange-100 p-2 text-orange-600 shadow-sm transition-all hover:bg-orange-600 hover:text-white"
                              title="Correct chunk"
                            >
                              <Icon icon="heroicons:pencil-square" width={16} />
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </Td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  const columns = [
    {
      name: "S/N",
      cell: (_row, index) => <span>{index + 1}</span>,
      width: "60px",
    },
    {
      name: "Status",
      width: "160px",
      ignoreRowClick: true,
      cell: (row) => {
        const pendingChunks = (row.chunks || []).filter((chunk) =>
          ["draft", "received"].includes(chunk.status),
        ).length;

        return (
          <div
            onClick={(e) => {
              if (!canUpdate) return;
              e.stopPropagation();
              pendingStatusGrnIdRef.current = row.id;
              setSelectedForStatus({ action: "status", data: row });
            }}
            className={`flex flex-col items-start gap-1 ${
              canUpdate ? "cursor-pointer" : ""
            }`}
            title={canUpdate ? "Click to change status" : undefined}
          >
           
            <div className="text-[11px] scale-90 origin-left">
              <GrnStatusBadge status={row.status} />
            </div>
            {pendingChunks > 0 && (
              <span
                className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                title={`${pendingChunks} chunk${
                  pendingChunks > 1 ? "s" : ""
                } still need${pendingChunks > 1 ? "" : "s"} to be completed`}
              >
                <Icon icon="heroicons:exclamation-triangle" width={10} />
                {pendingChunks} pending
              </span>
            )}
          </div>
        );
      },
    },
    {
      name: "GRN Code",
      selector: (r) => r.grnNo || r.code || "",
      width: "180px",
      cell: (r) => {
        const receivedDate = r.receivedDate
          ? String(r.receivedDate).split("T")[0]
          : "—";

        return (
          <div className="min-w-0 py-1 leading-5">
            <button
              type="button"
              className="block max-w-full truncate font-semibold text-emerald-700 hover:text-emerald-900 hover:underline disabled:cursor-wait disabled:opacity-60"
              disabled={Boolean(previewFetchLoading[r.id])}
              onClick={async (event) => {
                event.stopPropagation();
                if (!canPrint) return;

                setPreviewFetchLoading((prev) => ({ ...prev, [r.id]: true }));
                try {
                  const full = await grnService.getOne(r.id).catch(() => null);
                  printView.openSinglePreview(full?.data || full || r);
                } finally {
                  setPreviewFetchLoading((prev) => ({
                    ...prev,
                    [r.id]: false,
                  }));
                }
              }}
              title={r.grnNo || r.code || ""}
            >
              {r.grnNo || r.code || "—"}
            </button>

            <div
              className="truncate text-[11px] text-slate-500 dark:text-slate-400"
              title={r.grnRef || ""}
            >
              <span className="font-medium">QC Ref:</span> {r.grnRef || "—"}
            </div>

            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-medium">Date:</span> {receivedDate}
            </div>
          </div>
        );
      },
      sortable: true,
    },
    {
      name: "Vendor / PO",
      selector: (r) => r.vendorName || "",
      grow: 1.2,
      minWidth: "180px",
      cell: (r) => (
        <div className="min-w-0 py-1 leading-5">
          <div
            className="truncate font-bold text-amber-800 dark:text-amber-100"
            title={r.vendorName || ""}
          >
            {r.vendorName || "—"}
          </div>
          <div
            className="truncate text-[11px] text-slate-500 dark:text-slate-400"
            title={r.poRef || ""}
          >
            <span className="font-medium">PO:</span> {r.poRef || "—"}
          </div>
        </div>
      ),
      sortable: true,
    },
    {
      name: "Sector",
      selector: (r) => r.sectorName,
      sortable: true,
      hide: "md",
      cell: (r) => <ScmSectorBadge name={r.sectorName} />,
    },
    // Combined column for Index metrics
    {
      name: "Chunks, Rcvd Qty, Acc Qty, Items",
      grow: 1.5,
      minWidth: "220px",
      wrap: true,
      cell: (r) => {
        const chunks = Number(r.chunksCount ?? 0);
        const rcvd = Number(r.totalReceivedQty || 0).toLocaleString();
        const acc = Number(r.totalAcceptedQty || 0).toLocaleString();
        const allItems = Array.isArray(r.chunks)
          ? r.chunks.flatMap((chunk) =>
              Array.isArray(chunk.items) ? chunk.items : [],
            )
          : Array.isArray(r.items)
            ? r.items
            : [];
        const items = r.totalItems ?? allItems.length;

        return (
          <div className="py-1 text-left text-xs leading-4">
            {allItems.length > 0 && (
              <div className="mb-1 space-y-0.5 text-left">
                {allItems.map((item, idx) => {
                  const name =
                    item.productName || item.product?.productName || "—";
                  const qty =
                    item.receivedQty ?? item.orderedQty ?? item.acceptedQty ?? "N/A";
                  return (
                    <div
                      key={
                        item.id ||
                        item.grnItemId ||
                        item.productId ||
                        `${name}-${idx}`
                      }
                      className="text-left font-medium text-orange-800 dark:text-orange-200"
                      style={{ wordBreak: "break-word", whiteSpace: "normal" }}
                    >
                      {name}{" "}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        ({qty})
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
            <div>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Chunks:
              </span>{" "}
              {chunks} |{" "}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                Items:
              </span>{" "}
              {items}
            </div>
            <div className="text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">
                Rcvd: {rcvd}
              </span>{" "}
              |{" "}
              <span className="font-medium text-emerald-700 dark:text-emerald-400">
                Acc: {acc}
              </span>
            </div>
          </div>
        );
      },
    },
    {
      name: "Unload Bill",
      cell: (r) => {
        const chunkTotal = Array.isArray(r.chunks)
          ? r.chunks.reduce(
              (sum, chunk) => sum + Number(chunk.unloadBill || 0),
              0,
            )
          : null;

        const finalBill = chunkTotal ?? r.unloadBill;

        return (
          <span className="tabular-nums font-semibold">
            {finalBill !== null && finalBill !== undefined && !isNaN(finalBill)
              ? Number(finalBill).toLocaleString(undefined, {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })
              : "—"}
          </span>
        );
      },
      width: "110px",
      sortable: true,
      hide: "md",
    },
    {
      id: "attribution",
      name: "Attribution",
      sortable: false,
      grow: 1,
      minWidth: "150px",
      cell: (r) => (
        <ScmAttributionCell
          createdBy={r.creator || r.createdBy}
          updatedBy={r.updater || r.updatedBy}
          submittedBy={r.receivedByUser || r.receivedBy || r.submitter}
          approvedBy={r.verifiedByUser || r.verifiedBy || r.approver}
        />
      ),
    },
    {
      name: "Actions",
      cell: (r) => (
        <div className="flex gap-1">
          <button
            onClick={() =>
              prefetchNavigate(`/grn-details/${r.id}`, {
                source: "action-button",
              })
            }
            className="rounded-md bg-blue-100 p-2 font-semibold text-blue-600 shadow-sm transition-all hover:bg-blue-600 hover:text-white"
            title="View"
          >
            <Icon icon="heroicons:eye" width={16} />
          </button>
          {canUpdate && (
            <button
              onClick={() => navigate(`/grn-update/${r.id}`)}
              className="rounded-md bg-orange-100 p-2 font-semibold text-orange-600 shadow-sm transition-all hover:bg-orange-600 hover:text-white"
              title="Update"
            >
              <Icon icon="heroicons:pencil-square" width={16} />
            </button>
          )}
          {grnService.canGenerateSupplierInvoice(r) && (
            <button
              onClick={() =>
                prefetchNavigate(`/supplier-invoice-create?grnId=${r.id}`, {
                  source: "action-button",
                })
              }
              className="rounded-md bg-emerald-100 p-2 font-semibold text-emerald-600 shadow-sm transition-all hover:bg-emerald-600 hover:text-white"
              title="Generate Supplier Invoice"
            >
              <Icon icon="heroicons:banknotes" width={16} />
            </button>
          )}
        </div>
      ),
      width: "140px",
      ignoreRowClick: true,
    },
  ];

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="GRN access required"
        message="This account does not have GRN read permission, so the live receiving workspace is hidden."
      />
    );
  }

  return (
    <div className="min-w-0 w-full">
      <ScmPageHeader
        title="Goods Received Notes (GRN)"
        subtitle="Track QC-first GRN completion flow (stock posting + invoice handoff)"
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
            variant="success"
            onClick={printView.toggleSummaryView}
          />
        )}
        {canCreate && (
          <ScmActionButton
            icon="heroicons:plus"
            label="Create GRN"
            variant="info"
            onClick={() => navigate("/grn-create")}
          />
        )}
      </ScmPageHeader>

      <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="All server-matched receipt rows for the current page and current filters."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Visible receipts
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {filtered.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {totalRows} total rows across the server result.
          </p>
        </div>
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Total received quantity from the visible GRN rows on the current page."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Received qty
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {visibleReceivedQty.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Page-level movement overview.
          </p>
        </div>
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Receipts waiting for stock posting finalization."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Ready for posting
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {pendingQcCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Includes receipts waiting for posting finalization.
          </p>
        </div>
        <div
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          title="Receipts fully completed on this page."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-slate-500 dark:text-slate-400">
            Completed
          </p>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {completedCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Posted and closed receipts.
          </p>
        </div>
        <div
          className="rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-4 shadow-sm dark:border-emerald-500/30 dark:bg-emerald-500/10"
          title="Quick view of how many search or date filters are active."
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-emerald-700 dark:text-emerald-200">
            Active filters
          </p>
          <p className="mt-2 text-2xl font-semibold text-emerald-900 dark:text-emerald-50">
            {activeFilterCount}
          </p>
          <p className="mt-1 text-xs text-emerald-700/80 dark:text-emerald-200/80">
            Reset when you want the full receiving queue back.
          </p>
        </div>
      </section>

      {printView.showPrintView ? (
        <DocumentPdfViewerPanel
          documentType="grn_summary_report"
          rows={resolvePrintRows(printView, filtered)}
          printRecord={printView.generatedPrintRecord}
          loading={resolvePrintLoading(printView)}
          fetchProgress={printView.printFetchProgress}
          orientation={printView.printOrientation}
          onGenerateBarcode={() =>
            printView.generateSummaryBarcode(
              printView.printRows.length ? printView.printRows : filtered,
              {
                orientation: printView.printOrientation,
              },
            )
          }
        />
      ) : (
        <>
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
              {error}
            </div>
          )}

          <ScmFilterBar
            title={
              <span className="grid grid-cols-5 gap-4">
                Receipt filters
                <InfoTooltip content="Search, status, and date range stay aligned with the server list" />
              </span>
            }
            onReset={() => {
              setSearch("");
              setStatusFilter("");
              setVendorId("");
              setStartDate("");
              setEndDate("");
              hierarchy.reset();
              setPage(1);
            }}
            onSearch={() => {
              hierarchy.apply();
              setPage(1);
            }}
          >
            <div className="min-w-0">
              <label
                htmlFor="grnSearch"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Search
              </label>
              <input
                id="grnSearch"
                value={search}
                onChange={(e) => {
                  setPage(1);
                  setSearch(e.target.value);
                }}
                placeholder="Search by code or vendor..."
                className="h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="grnSector"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Sector
              </label>
              <SearchableSelect
                value={sectorId}
                onChange={(e) => {
                  setPage(1);
                  setSectorId(e.target.value || "");
                }}
                options={sectorOptions}
                placeholder={allSectorsPlaceholderLabel(user)}
                isClearable={true}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <label htmlFor="status" className="mb-0">
                  Status
                </label>
                <InfoTooltip
                  content={
                    <>
                      <div className="mb-2 font-semibold">Status Guide</div>
                      <div className="max-h-72 overflow-y-auto">
                        <ul className="space-y-1 text-xs leading-5">
                          <li>
                            <strong>Draft</strong> – Record is created but not
                            yet processed.
                          </li>
                          <li>
                            <strong>Received (Legacy)</strong> – Items have been
                            received using an older workflow/state.
                          </li>
                          <li>
                            <strong>Pending QC</strong> – Waiting for quality
                            control inspection to start.
                          </li>
                          <li>
                            <strong>QC In Progress</strong> – Quality control
                            inspection is currently ongoing.
                          </li>
                          <li>
                            <strong>QC Completed</strong> – Quality control
                            inspection has been completed.
                          </li>
                          <li>
                            <strong>Completed</strong> – Entire receiving and QC
                            process is fully completed.
                          </li>
                          <li>
                            <strong>Cancelled</strong> – Process has been
                            cancelled and no further action will be taken.
                          </li>
                        </ul>
                      </div>
                    </>
                  }
                />
              </div>
              <SearchableSelect
                inputId="grnStatusFilter"
                value={statusFilter}
                onChange={(event) => {
                  setPage(1);
                  setStatusFilter(event.target.value);
                }}
                options={statusOptions}
                placeholder="All status"
                isClearable={true}
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="grnVendorFilter"
                className="block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100"
              >
                Vendor
              </label>
              <SearchableSelect
                inputId="grnVendorFilter"
                value={vendorId}
                onChange={(event) => {
                  setPage(1);
                  setVendorId(event.target.value);
                }}
                options={[
                  { value: "", label: "All vendors" },
                  ...vendorOptions,
                ]}
                placeholder="All vendors"
                isClearable={true}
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
                setPage(1);
                setStartDate(value);
              }}
              onEndDateChange={(value) => {
                setPage(1);
                setEndDate(value);
              }}
              startDateLabel="Received From"
              endDateLabel="Received To"
              startDateId="grn-start-date"
              endDateId="grn-end-date"
            />
          </ScmFilterBar>
          <ScmDataTable
            tableKey="grn-index-v2"
            title="Goods receipt list"
            description="The current page reflects the live QC-first receiving queue with invoice handoff actions."
            columns={columns}
            data={filtered}
            loading={loading}
            onSync={() => loadRecords({ showLoading: false })}
            syncing={tableSyncing}
            syncLabel="Refresh goods receipt list"
            onRowClicked={(r) => {
              window.open(
                `/grn-details/${r.id}`,
                "_blank",
                "noopener,noreferrer",
              );
            }}
            paginationServer
            paginationDefaultPage={page}
            paginationTotalRows={totalRows}
            onChangePage={(p) => setPage(p)}
            onChangeRowsPerPage={(newPerPage, newPage) => {
              setPerPage(newPerPage);
              setPage(newPage);
            }}
            paginationPerPage={perPage}
            expandableRows
            expandableRowsComponent={GrnExpandedRow}
            onRowExpandToggled={(expanded, row) => {
              if (expanded) {
                loadGrnDetails(row.id);
                loadGrnChunks(row.id);
              }
            }}
          />
        </>
      )}

      <DocumentSinglePreviewModal
        open={printView.singlePreviewOpen}
        onClose={printView.closeSinglePreview}
        documentType="grn_summary_report"
        sourceRecord={printView.singlePreviewRecord}
        printRecord={printView.singlePreviewRecord}
        loading={printView.singlePreviewLoading}
        fetchProgress={printView.printFetchProgress}
      />

      <BarcodeStickerModal
        open={barcodeModalOpen}
        onClose={closeBarcodeModal}
        barcodeValue={barcodeModalValue}
        barcodeLabel={barcodeModalLabel}
        title={barcodeModalTitle}
      />

      <ActionUpdateForm
        selected={selectedForStatus}
        setSelected={setSelectedForStatus}
        service={grnService}
        actionMap={GRN_ACTION_MAP}
        statusOptions={GRN_STATUS_OPTIONS}
        rules={GRN_TRANSITION_RULES}
        steps={GRN_WORKFLOW_STEPS}
        workflowKind="grn"
        onSuccess={() => {
          loadRecords({ showLoading: true });

          // The row's status badge refreshes via loadRecords above, but an
          // already-expanded drill-down panel caches its own item/chunk
          // data and won't pick up the change on its own — refresh it too.
          const grnId = pendingStatusGrnIdRef.current;
          if (grnId) {
            if (expandedData[grnId]) refreshGrnDetails(grnId);
            if (expandedChunks[grnId]) refreshGrnChunks(grnId);
          }
        }}
        title="Update GRN Status"
      />

      <GrnChunkEditModal
        open={chunkEditOpen}
        onClose={() => {
          setChunkEditOpen(false);
          setChunkEditContext(null);
        }}
        chunk={chunkEditContext?.chunk}
        onSaved={() => {
          const parentGrnId = chunkEditContext?.parentGrnId;
          if (parentGrnId) {
            refreshGrnDetails(parentGrnId);
            refreshGrnChunks(parentGrnId);
          }
          loadRecords({ showLoading: false });
        }}
      />
    </div>
  );
}